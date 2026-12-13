/* eslint-disable @typescript-eslint/no-explicit-any */
/* Integration test for ledger correctness against a real Postgres. Run: pnpm test:ledger */
import "dotenv/config";
import assert from "node:assert/strict";
// server-only throws outside Next; neutralise it for this script.
import Module from "node:module";
const origLoad = (Module as any)._load;
(Module as any)._load = function (req: string, ...rest: any[]) {
  if (req === "server-only") return {};
  return origLoad.call(this, req, ...rest);
};

async function main() {
  const { prisma } = await import("../src/server/db/prisma");
  const acc = await import("../src/server/services/accounts");
  const trx = await import("../src/server/services/transactions");
  const cat = await import("../src/server/services/categories");

  const email = `test-${Date.now()}@example.com`;
  const user = await prisma.user.create({ data: { email, name: "T", passwordHash: "x" } });
  await cat.seedDefaultCategories(user.id);
  const other = await prisma.user.create({ data: { email: "o" + email, name: "O", passwordHash: "x" } });
  await cat.seedDefaultCategories(other.id);

  try {
    const cash = await acc.createAccount(user.id, { name: "Cash", type: "CASH", openingBalance: "1000" });
    const bkash = await acc.createAccount(user.id, { name: "bKash", type: "MOBILE_WALLET", openingBalance: "500.50" });
    const foreign = await acc.createAccount(other.id, { name: "Cash", type: "CASH", openingBalance: "0" });
    const travel = (await prisma.category.findFirst({ where: { userId: user.id, name: "Travel" } }))!;
    const food = (await prisma.category.findFirst({ where: { userId: user.id, name: "Food & Groceries" } }))!;
    const salary = (await prisma.category.findFirst({ where: { userId: user.id, name: "Salary" } }))!;
    const bal = async (id: string) => (await prisma.account.findUniqueOrThrow({ where: { id } })).balance.toFixed(2);
    const day = "2026-12-13";

    // Spec example: 30 cash travel, 279 bKash food, 30 cash travel — saved atomically as a batch.
    const batch = await trx.createTransactions(
      user.id,
      [
        { type: "EXPENSE", amount: "30", description: "গাড়ি ভাড়া", categoryId: travel.id, accountId: cash.id, date: day },
        { type: "EXPENSE", amount: "279", description: "মুরগি", categoryId: food.id, accountId: bkash.id, date: day },
        { type: "EXPENSE", amount: "30", description: "গাড়ি ভাড়া", categoryId: travel.id, accountId: cash.id, date: day },
      ],
      "key-batch-0001",
    );
    assert.equal(batch.ids.length, 3);
    assert.equal(await bal(cash.id), "940.00");
    assert.equal(await bal(bkash.id), "221.50");

    // Duplicate submission is rejected and changes nothing.
    await assert.rejects(() => trx.createTransactions(user.id, [{ type: "EXPENSE", amount: "30", accountId: cash.id, date: day }], "key-batch-0001"), /already saved/);
    assert.equal(await bal(cash.id), "940.00");

    // Concurrent duplicate submissions: exactly one wins.
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => trx.createTransactions(user.id, [{ type: "EXPENSE", amount: "10", accountId: cash.id, date: day }], "key-concurrent-1")),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(await bal(cash.id), "930.00");

    // Income increases; transfer keeps the total constant.
    const inc = await trx.createTransactions(user.id, [{ type: "INCOME", amount: "5000", categoryId: salary.id, accountId: bkash.id, date: day }]);
    assert.equal(await bal(bkash.id), "5221.50");
    const total = async () => (await acc.listAccounts(user.id)).reduce((s, a) => s + Number(a.balance), 0);
    const before = await total();
    const tr = await trx.createTransactions(user.id, [{ type: "TRANSFER", amount: "200", accountId: bkash.id, toAccountId: cash.id, date: day }]);
    assert.equal(await total(), before);
    assert.equal(await bal(cash.id), "1130.00");
    assert.equal(await bal(bkash.id), "5021.50");

    // Edit: change amount and account on an expense; balances must follow exactly.
    await trx.updateTransaction(user.id, batch.ids[0], { type: "EXPENSE", amount: "45.25", categoryId: travel.id, accountId: bkash.id, date: day });
    assert.equal(await bal(cash.id), "1160.00"); // 30 refunded
    assert.equal(await bal(bkash.id), "4976.25"); // 45.25 charged
    // Edit: expense -> income type change
    await trx.updateTransaction(user.id, batch.ids[0], { type: "INCOME", amount: "45.25", categoryId: salary.id, accountId: bkash.id, date: day });
    assert.equal(await bal(bkash.id), "5066.75");
    // Edit transfer direction
    await trx.updateTransaction(user.id, tr.ids[0], { type: "TRANSFER", amount: "100", accountId: cash.id, toAccountId: bkash.id, date: day });
    // 30 expense removed (+30) and 45.25 income added (+45.25); the transfer re-point changes nothing.
    assert.equal(await total(), before + 75.25);

    // Delete restores balances.
    await trx.deleteTransaction(user.id, inc.ids[0]);
    await trx.deleteTransaction(user.id, tr.ids[0]);

    // Integrity: stored balances == opening + ledger.
    assert.deepEqual(await acc.reconcileBalances(user.id), []);

    // Isolation: other user's data is unreachable.
    await assert.rejects(() => trx.createTransactions(user.id, [{ type: "EXPENSE", amount: "1", accountId: foreign.id, date: day }]), /not found/i);
    await assert.rejects(() => trx.deleteTransaction(other.id, batch.ids[1]), /not found/i);
    await assert.rejects(() => trx.updateTransaction(other.id, batch.ids[1], { type: "EXPENSE", amount: "1", accountId: foreign.id, date: day }), /not found/i);

    // Validation: bad amounts, transfer to same account, wrong category kind, Bengali digits.
    await assert.rejects(() => trx.createTransactions(user.id, [{ type: "EXPENSE", amount: "0", accountId: cash.id, date: day }]));
    await assert.rejects(() => trx.createTransactions(user.id, [{ type: "TRANSFER", amount: "5", accountId: cash.id, toAccountId: cash.id, date: day }]));
    await assert.rejects(() => trx.createTransactions(user.id, [{ type: "EXPENSE", amount: "5", categoryId: salary.id, accountId: cash.id, date: day }]), /category/i);
    const bn = await trx.createTransactions(user.id, [{ type: "EXPENSE", amount: "১,২৫০.৫", accountId: cash.id, date: day }]);
    const row = await prisma.transaction.findUniqueOrThrow({ where: { id: bn.ids[0] } });
    assert.equal(row.amount.toFixed(2), "1250.50");
    assert.deepEqual(await acc.reconcileBalances(user.id), []);

    // Atomicity: a failing row rolls back the whole batch.
    const snap = await bal(cash.id);
    await assert.rejects(() => trx.createTransactions(user.id, [
      { type: "EXPENSE", amount: "10", accountId: cash.id, date: day },
      { type: "EXPENSE", amount: "10", accountId: "nonexistent", date: day },
    ]));
    assert.equal(await bal(cash.id), snap);

    // Account deletion guard.
    await assert.rejects(() => acc.deleteAccount(user.id, cash.id), /transactions/);
    // Opening balance edit shifts balance, stays reconciled.
    await acc.updateAccount(user.id, bkash.id, { name: "bKash", type: "MOBILE_WALLET", openingBalance: "600.50" });
    assert.deepEqual(await acc.reconcileBalances(user.id), []);

    console.log("✔ ledger tests passed");
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [user.id, other.id] } } });
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error("✘", e); process.exit(1); });
