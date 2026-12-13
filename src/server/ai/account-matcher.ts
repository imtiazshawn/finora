/**
 * Deterministic account matching. The LLM only reports the words the user used
 * for an account; this module decides which real account (if any) that means.
 * Ambiguity is never resolved by guessing.
 */

export type MatchableAccount = { id: string; name: string; type: string };

export type AccountMatch =
  | { status: "match"; account: MatchableAccount }
  | { status: "ambiguous"; candidates: MatchableAccount[] }
  | { status: "none" };

const norm = (s: string) =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s\-_.,'"’`()]+/g, "")
    .replace(/[‌‍]/g, ""); // zero-width (joiners common in Bangla typing)

type Group = { id: string; keys: string[]; byType?: string };

const GROUPS: Group[] = [
  { id: "cash", keys: ["cash", "ক্যাশ", "ক্যাস", "কেশ"], byType: "CASH" },
  { id: "bkash", keys: ["bkash", "bikash", "বিকাশ", "বিকাস"] },
  { id: "nagad", keys: ["nagad"] },
  { id: "rocket", keys: ["rocket", "রকেট"] },
  { id: "upay", keys: ["upay", "উপায়"] },
  { id: "bank", keys: ["bank", "ব্যাংক", "ব্যাঙ্ক", "বাংক"], byType: "BANK" },
  { id: "card", keys: ["card", "কার্ড"], byType: "CARD" },
];

// Bangla "নগদ" literally means "cash" AND is the Nagad wallet's name.
const AMBIGUOUS_NAGAD_CASH = "নগদ";

function groupMatchesAccount(g: Group, a: MatchableAccount) {
  const n = norm(a.name);
  if (g.keys.some((k) => n.includes(norm(k)))) return true;
  // Bengali "নগদ" in an account name means the Nagad wallet.
  if (g.id === "nagad" && n.includes(norm(AMBIGUOUS_NAGAD_CASH))) return true;
  return g.byType ? a.type === g.byType : false;
}

function uniq(list: MatchableAccount[]) {
  return [...new Map(list.map((a) => [a.id, a])).values()];
}

function verdict(candidates: MatchableAccount[]): AccountMatch {
  const c = uniq(candidates);
  if (c.length === 1) return { status: "match", account: c[0] };
  if (c.length > 1) return { status: "ambiguous", candidates: c };
  return { status: "none" };
}

export function matchAccount(mention: string | null | undefined, accounts: MatchableAccount[]): AccountMatch {
  if (!mention || !mention.trim()) return { status: "none" };
  const m = norm(mention);
  if (!m) return { status: "none" };

  // 0. Exact name wins ("Cash" vs "Cash Reserve").
  const exact = accounts.filter((a) => norm(a.name) === m);
  if (exact.length === 1) return { status: "match", account: exact[0] };

  // 1. Well-known wallet / account-kind words.
  const hit = new Set<string>();
  for (const g of GROUPS) if (g.keys.some((k) => m.includes(norm(k)))) hit.add(g.id);
  if (m.includes(norm(AMBIGUOUS_NAGAD_CASH)) && !hit.has("nagad")) {
    hit.add("nagad");
    hit.add("cash");
  }
  if (hit.size > 0) {
    const candidates = accounts.filter((a) => GROUPS.some((g) => hit.has(g.id) && groupMatchesAccount(g, a)));
    return verdict(candidates);
  }

  // 2. Plain name overlap for custom names ("DBBL", "Brac Savings").
  const partial = accounts.filter((a) => {
    const n = norm(a.name);
    return n.length >= 3 && m.length >= 3 && (n.includes(m) || m.includes(n));
  });
  return verdict(partial);
}
