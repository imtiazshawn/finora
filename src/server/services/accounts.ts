import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db/prisma";
import { accountInputSchema } from "@/lib/validators";
import { AppError } from "./errors";

const D = (v: string | number | Prisma.Decimal) => new Prisma.Decimal(v);

export async function listAccounts(userId: string, opts: { includeArchived?: boolean } = {}) {
  const rows = await prisma.account.findMany({
    where: { userId, ...(opts.includeArchived ? {} : { archived: false }) },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    balance: a.balance.toFixed(2),
    openingBalance: a.openingBalance.toFixed(2),
    archived: a.archived,
  }));
}
export type AccountDTO = Awaited<ReturnType<typeof listAccounts>>[number];

export function totalBalance(accounts: { balance: string }[]) {
  return accounts.reduce((s, a) => s.plus(a.balance), D(0)).toFixed(2);
}

export async function createAccount(userId: string, raw: unknown) {
  const res = accountInputSchema.safeParse(raw);
  if (!res.success) throw new AppError(res.error.issues[0]?.message ?? "Invalid account");
  const { name, type, openingBalance } = res.data;
  try {
    return await prisma.account.create({
      data: { userId, name, type, openingBalance: D(openingBalance), balance: D(openingBalance) },
      select: { id: true },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new AppError(`You already have an account named "${name}"`);
    throw e;
  }
}

export async function updateAccount(userId: string, id: string, raw: unknown) {
  const res = accountInputSchema.safeParse(raw);
  if (!res.success) throw new AppError(res.error.issues[0]?.message ?? "Invalid account");
  const { name, type, openingBalance } = res.data;
  try {
    return await prisma.$transaction(async (tx) => {
      const acc = await tx.account.findFirst({ where: { id, userId } });
      if (!acc) throw new AppError("Account not found", "NOT_FOUND");
      // Changing the opening balance shifts the current balance by the same amount.
      const diff = D(openingBalance).minus(acc.openingBalance);
      await tx.account.update({
        where: { id },
        data: { name, type, openingBalance: D(openingBalance), ...(diff.isZero() ? {} : { balance: { increment: diff } }) },
      });
      return { id };
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new AppError(`You already have an account named "${name}"`);
    throw e;
  }
}

export async function setAccountArchived(userId: string, id: string, archived: boolean) {
  const r = await prisma.account.updateMany({ where: { id, userId }, data: { archived } });
  if (r.count === 0) throw new AppError("Account not found", "NOT_FOUND");
}

/** Delete only accounts with no history; otherwise the user should archive. */
export async function deleteAccount(userId: string, id: string) {
  const acc = await prisma.account.findFirst({ where: { id, userId }, select: { id: true } });
  if (!acc) throw new AppError("Account not found", "NOT_FOUND");
  const used = await prisma.transaction.count({ where: { userId, OR: [{ accountId: id }, { toAccountId: id }] } });
  if (used > 0) throw new AppError("This account has transactions. Archive it instead to keep your history.", "CONFLICT");
  const [goals, debts, recurring] = await Promise.all([
    prisma.savingsGoal.count({ where: { userId, accountId: id } }),
    prisma.debt.count({ where: { userId, accountId: id } }),
    prisma.recurringExpense.count({ where: { userId, accountId: id } }),
  ]);
  if (goals + debts + recurring > 0) throw new AppError("This account is linked to a financial plan. Remove or move that plan before deleting the account.", "CONFLICT");
  await prisma.account.delete({ where: { id } });
}

/**
 * Integrity check: recompute every balance from opening balance + ledger and
 * compare with the stored value. Returns accounts that drifted (should be empty).
 */
export async function reconcileBalances(userId: string) {
  const rows = await prisma.$queryRaw<{ id: string; name: string; stored: Prisma.Decimal; expected: Prisma.Decimal }[]>`
    SELECT a."id", a."name", a."balance" AS stored,
      a."openingBalance"
      + COALESCE((SELECT SUM(t."amount") FROM "Transaction" t WHERE t."accountId" = a."id" AND t."type" = 'INCOME'), 0)
      - COALESCE((SELECT SUM(t."amount") FROM "Transaction" t WHERE t."accountId" = a."id" AND t."type" IN ('EXPENSE','TRANSFER')), 0)
      + COALESCE((SELECT SUM(t."amount") FROM "Transaction" t WHERE t."toAccountId" = a."id" AND t."type" = 'TRANSFER'), 0) AS expected
    FROM "Account" a WHERE a."userId" = ${userId}`;
  return rows.filter((r) => !D(r.stored).equals(D(r.expected))).map((r) => ({ id: r.id, name: r.name, stored: D(r.stored).toFixed(2), expected: D(r.expected).toFixed(2) }));
}
