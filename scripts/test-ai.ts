/* eslint-disable @typescript-eslint/no-explicit-any */
/* Tests the AI parsing pipeline with a mocked Groq endpoint. Run: pnpm test:ai */
import assert from "node:assert/strict";
import Module from "node:module";
const origLoad = (Module as any)._load;
(Module as any)._load = function (req: string, ...rest: any[]) {
  if (req === "server-only") return {};
  return origLoad.call(this, req, ...rest);
};
process.env.GROQ_API_KEY = "test-key";

let nextReply: unknown = {};
let lastBody: any;
let status = 200;
globalThis.fetch = (async (_url: any, init: any) => {
  lastBody = JSON.parse(init.body);
  return new Response(JSON.stringify({ choices: [{ message: { content: typeof nextReply === "string" ? nextReply : JSON.stringify(nextReply) } }] }), { status });
}) as typeof fetch;

const cat = (id: string, name: string, kind: "EXPENSE" | "INCOME" = "EXPENSE") => ({ id, name, kind });
const categories = [cat("c-travel", "Travel"), cat("c-food", "Food & Groceries"), cat("c-other", "Other"), cat("c-sal", "Salary", "INCOME"), cat("c-oi", "Other Income", "INCOME")];
const acc = (id: string, name: string, type: string) => ({ id, name, type });

async function main() {
  const { parseTransactionsFromText } = await import("../src/server/ai/parse-transactions");
  const { matchAccount } = await import("../src/server/ai/account-matcher");
  const accounts = [acc("a-cash", "Cash", "CASH"), acc("a-bkash", "bKash", "MOBILE_WALLET"), acc("a-nagad", "Nagad", "MOBILE_WALLET"), acc("a-bank", "City Bank", "BANK")];
  const run = (text: string, accs = accounts) => parseTransactionsFromText({ text, timezone: "Asia/Dhaka", accounts: accs, categories });

  // 1. The spec example.
  nextReply = { transactions: [
    { type: "expense", amount: 30, description: "গাড়ি ভাড়া", category: "Travel", account_mentioned: "ক্যাশ", account: "Cash", date: null, source_text: "৩০ টাকা ক্যাশ দিয়ে গাড়ি ভাড়া" },
    { type: "expense", amount: "279", description: "মুরগি", category: "Food & Groceries", account_mentioned: "বিকাশ", account: "bKash", date: null },
    { type: "expense", amount: 30, description: "গাড়ি ভাড়া", category: "Travel", account_mentioned: "ক্যাশ", account: "Cash", date: null },
  ] };
  let d = await run("আজকে ৩০ টাকা ক্যাশ দিয়ে গাড়ি ভাড়া দিয়েছি, বিকাশ দিয়ে ২৭৯ টাকার মুরগি কিনেছি, ফেরার সময় আবার ৩০ টাকা ক্যাশ দিয়ে গাড়ি ভাড়া দিয়েছি।");
  assert.deepEqual(d.map((x) => [x.amount, x.accountId, x.categoryId, x.type]), [["30.00", "a-cash", "c-travel", "EXPENSE"], ["279.00", "a-bkash", "c-food", "EXPENSE"], ["30.00", "a-cash", "c-travel", "EXPENSE"]]);
  assert.ok(d.every((x) => x.issues.length === 0));
  // Bengali digits are normalised before the model sees them.
  assert.match(lastBody.messages[1].content, /30 টাকা ক্যাশ/);
  assert.match(lastBody.messages[1].content, /279 টাকার/);
  assert.equal(lastBody.response_format.type, "json_object");
  assert.equal(lastBody.temperature, 0);

  // 2. "নগদ" is ambiguous between Cash and Nagad -> never guessed.
  nextReply = { transactions: [{ type: "expense", amount: 50, description: "রিকশা", category: "Travel", account_mentioned: "নগদ", account: "Nagad" }] };
  d = await run("নগদ দিয়ে ৫০ টাকা রিকশা");
  assert.equal(d[0].accountId, null);
  assert.equal(d[0].accountCandidates.length, 2);
  assert.match(d[0].issues[0], /Cash or Nagad|Nagad or Cash/);
  // ...but only one candidate (no Nagad account) resolves to Cash.
  d = await run("নগদ দিয়ে ৫০ টাকা রিকশা", [accounts[0], accounts[1]]);
  assert.equal(d[0].accountId, "a-cash");
  // Latin "nagad" is unambiguous.
  nextReply = { transactions: [{ type: "expense", amount: 50, description: "x", category: "Travel", account_mentioned: "nagad" }] };
  d = await run("50 tk nagad");
  assert.equal(d[0].accountId, "a-nagad");

  // 3. No account mentioned -> null, even if the model guessed one.
  nextReply = { transactions: [{ type: "expense", amount: 100, description: "চা", category: "Food & Groceries", account_mentioned: null, account: "Cash" }] };
  d = await run("১০০ টাকার চা খেয়েছি");
  assert.equal(d[0].accountId, null);
  assert.match(d[0].issues[0], /not mentioned/);

  // 4. Missing / invalid amounts never become numbers.
  nextReply = { transactions: [
    { type: "expense", amount: null, description: "a", account_mentioned: "cash" },
    { type: "expense", amount: -5, description: "b", account_mentioned: "cash" },
    { type: "expense", amount: "abc", description: "c", account_mentioned: "cash" },
    { type: "expense", amount: "১,২৫০.৫", description: "d", account_mentioned: "cash" },
  ] };
  d = await run("test");
  assert.deepEqual(d.map((x) => x.amount), ["", "", "", "1250.50"]);
  assert.ok(d.slice(0, 3).every((x) => x.issues.some((i) => /Amount missing/.test(i))));

  // 5. Unknown category -> Other; wrong-kind category rejected; bad/future dates -> today.
  nextReply = { transactions: [
    { type: "expense", amount: 10, category: "Made Up", account_mentioned: "cash", date: "2099-01-01" },
    { type: "income", amount: 10, category: "Travel", account_mentioned: "cash", date: "garbage" },
    { type: "expense", amount: 10, category: "travel", account_mentioned: "cash", date: "2026-12-01" },
  ] };
  d = await run("test");
  assert.equal(d[0].categoryId, "c-other");
  assert.equal(d[1].categoryId, "c-oi");
  assert.equal(d[2].categoryId, "c-travel");
  assert.equal(d[2].date, "2026-12-01");
  assert.match(d[0].date, /^\d{4}-\d{2}-\d{2}$/);
  assert.notEqual(d[0].date, "2099-01-01");

  // 6. Transfers.
  nextReply = { transactions: [
    { type: "transfer", amount: 1000, description: "Transfer to bKash", account_mentioned: "bank", to_account_mentioned: "bKash" },
    { type: "expense", amount: 850, description: "Parcel", category: "Other", account_mentioned: "bKash" },
  ] };
  const configuredGroqModel = process.env.GROQ_MODEL;
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  d = await run("I first transfer from my bank 1000 to bKash, then spend 850 on a parcel with bKash.");
  if (configuredGroqModel === undefined) delete process.env.GROQ_MODEL;
  else process.env.GROQ_MODEL = configuredGroqModel;
  assert.deepEqual(d.map((transaction) => [transaction.type, transaction.amount, transaction.accountId, transaction.toAccountId]), [
    ["TRANSFER", "1000.00", "a-bank", "a-bkash"],
    ["EXPENSE", "850.00", "a-bkash", null],
  ]);
  assert.equal(lastBody.reasoning_format, "hidden");
  assert.match(lastBody.messages[0].content, /A transfer is not itself an expense or income/);

  nextReply = { transactions: [
    { type: "transfer", amount: 500, account_mentioned: "ক্যাশ", to_account_mentioned: "বিকাশ" },
    { type: "transfer", amount: 500, account_mentioned: "bkash", to_account_mentioned: "bKash" },
  ] };
  d = await run("test");
  assert.deepEqual([d[0].type, d[0].accountId, d[0].toAccountId, d[0].categoryId], ["TRANSFER", "a-cash", "a-bkash", null]);
  assert.equal(d[1].toAccountId, null);
  assert.ok(d[1].issues.some((i) => /same/.test(i)));

  // 7. Matcher edge cases.
  const banks = [acc("b1", "City Bank", "BANK"), acc("b2", "Brac Bank", "BANK"), acc("cr", "Cash Reserve", "CASH"), accounts[0]];
  assert.equal(matchAccount("ব্যাংক", banks).status, "ambiguous");
  assert.equal(matchAccount("city bank", banks).status, "match");
  assert.equal(matchAccount("cash", banks).status, "match"); // exact "Cash" beats "Cash Reserve"
  assert.equal(matchAccount("রকেট", accounts).status, "none");
  assert.equal(matchAccount("", accounts).status, "none");
  assert.equal(matchAccount("বিকাশে", accounts).status, "match");
  assert.equal(matchAccount("bikash", accounts).status, "match");
  assert.equal(matchAccount("ক্যাশ", accounts).status, "match");

  // 8. Failure modes surface friendly errors.
  nextReply = { nope: true };
  await assert.rejects(() => run("some text"), /couldn't understand/);
  nextReply = { transactions: [] };
  await assert.rejects(() => run("hello there"), /couldn't find any transactions/);
  nextReply = "not json {";
  await assert.rejects(() => run("some text"), /unreadable/);
  status = 429; nextReply = {};
  await assert.rejects(() => run("some text"), /busy/);
  status = 200;
  await assert.rejects(() => run("x".repeat(2000)), /too long|bit long/);
  await assert.rejects(() => run("some text", []), /Add at least one account/);
  delete process.env.GROQ_API_KEY;
  await assert.rejects(() => run("hello"), /not configured/);

  console.log("✔ AI pipeline tests passed");
}
main().catch((e) => { console.error("✘", e); process.exit(1); });
