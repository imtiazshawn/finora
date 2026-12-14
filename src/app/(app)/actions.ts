"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { AppError } from "@/server/services/errors";
import * as accounts from "@/server/services/accounts";
import * as txs from "@/server/services/transactions";
import { batchSchema } from "@/lib/validators";
import { languageSchema } from "@/lib/validators";
import { prisma } from "@/server/db/prisma";

export type ActionResult<T = undefined> = ({ ok: true } & (T extends undefined ? object : { data: T })) | { ok: false; error: string; duplicate?: boolean };

async function run<T>(fn: (userId: string) => Promise<T>): Promise<ActionResult<T>> {
  const user = await requireUser();
  try {
    const data = await fn(user.id);
    revalidatePath("/", "layout");
    return { ok: true, data } as ActionResult<T>;
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, duplicate: e.code === "DUPLICATE" };
    console.error("[action]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function createAccountAction(input: unknown) {
  return run((u) => accounts.createAccount(u, input));
}
export async function updateAccountAction(id: string, input: unknown) {
  return run((u) => accounts.updateAccount(u, id, input));
}
export async function archiveAccountAction(id: string, archived: boolean) {
  return run((u) => accounts.setAccountArchived(u, id, archived));
}
export async function deleteAccountAction(id: string) {
  return run((u) => accounts.deleteAccount(u, id));
}

/** Saves a reviewed batch (AI-extracted or manual). The key makes retries/double-taps safe. */
export async function saveTransactionsAction(input: unknown): Promise<ActionResult<{ ids: string[] }>> {
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request" };
  return run((u) => txs.createTransactions(u, parsed.data.transactions, parsed.data.idempotencyKey));
}
export async function updateTransactionAction(id: string, input: unknown) {
  return run((u) => txs.updateTransaction(u, id, input));
}
export async function deleteTransactionAction(id: string) {
  return run((u) => txs.deleteTransaction(u, id));
}

export async function updateLanguageAction(language: unknown) {
  const parsed = languageSchema.safeParse(language);
  if (!parsed.success) return { ok: false as const, error: "Choose English or Bangla." };
  const user = await requireUser();
  try {
    await prisma.user.update({ where: { id: user.id }, data: { language: parsed.data } });
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (error) {
    console.error("[updateLanguageAction]", error);
    return { ok: false as const, error: "Could not save your language preference. Try again." };
  }
}

export async function loadTransactionsAction(filters: txs.TransactionFilters, cursor: string | null) {
  const user = await requireUser();
  const { items, nextCursor } = await txs.listTransactions(user.id, { ...filters, cursor: cursor ?? undefined });
  return { items: items.map(txs.serializeTransaction), nextCursor };
}
