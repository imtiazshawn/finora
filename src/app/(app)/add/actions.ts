"use server";

import { requireUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { listAccounts } from "@/server/services/accounts";
import { listCategories } from "@/server/services/categories";
import { AppError } from "@/server/services/errors";
import { parseTransactionsFromText, type DraftTransaction } from "@/server/ai/parse-transactions";
import { generateInsights, type Insight } from "@/server/ai/insights";

export type ParseResult = { ok: true; drafts: DraftTransaction[] } | { ok: false; error: string };
export type InsightsResult = { ok: true; insights: Insight[] } | { ok: false; error: string };

export async function parseExpensesAction(text: string): Promise<ParseResult> {
  const user = await requireUser();
  if (!rateLimit(`ai-parse:${user.id}`, 20, 60_000)) return { ok: false, error: "You're going a bit fast. Wait a few seconds and try again." };
  try {
    const [accounts, categories] = await Promise.all([listAccounts(user.id), listCategories(user.id)]);
    const drafts = await parseTransactionsFromText({
      text: String(text ?? ""),
      timezone: user.timezone,
      accounts: accounts.map((a) => ({ id: a.id, name: a.name, type: a.type })),
      categories,
    });
    return { ok: true, drafts };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error("[parseExpensesAction]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function generateInsightsAction(): Promise<InsightsResult> {
  const user = await requireUser();
  if (!rateLimit(`ai-insights:${user.id}`, 6, 60_000)) return { ok: false, error: "Please wait a moment before asking again." };
  try {
    return { ok: true, insights: await generateInsights(user.id, user.timezone, user.language === "bn" ? "bn" : "en") };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error("[generateInsightsAction]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
