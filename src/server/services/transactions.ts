import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db/prisma";
import { toDbDate } from "@/lib/dates";
import { transactionInputSchema, type TransactionInput } from "@/lib/validators";
import { AppError } from "./errors";

type Tx = Prisma.TransactionClient;
const D = (v: string | number | Prisma.Decimal) => new Prisma.Decimal(v);

type Effect = { type: "EXPENSE" | "INCOME" | "TRANSFER"; amount: Prisma.Decimal; accountId: string; toAccountId: string | null };

/** Net change each account balance should see for a ledger entry. Pure — no I/O. */
export function effectDeltas(e: Effect, direction: 1 | -1 = 1): Map<string, Prisma.Decimal> {
  const m = new Map<string, Prisma.Decimal>();
  const add = (id: string, v: Prisma.Decimal) => m.set(id, (m.get(id) ?? D(0)).plus(v));
  const a = e.amount.times(direction);
  if (e.type === "EXPENSE") add(e.accountId, a.negated());
  else if (e.type === "INCOME") add(e.accountId, a);
  else {
    add(e.accountId, a.negated());
    add(e.toAccountId!, a);
  }
  return m;
}

export function mergeDeltas(...maps: Map<string, Prisma.Decimal>[]) {
  const out = new Map<string, Prisma.Decimal>();
  for (const m of maps) for (const [id, v] of m) out.set(id, (out.get(id) ?? D(0)).plus(v));
  return out;
}

/** Apply net deltas with one atomic increment per account, in a stable order (avoids deadlocks). */
async function applyDeltas(tx: Tx, deltas: Map<string, Prisma.Decimal>) {
  const ids = [...deltas.keys()].sort();
  for (const id of ids) {
    const delta = deltas.get(id)!;
    if (delta.isZero()) continue;
    await tx.account.update({ where: { id }, data: { balance: { increment: delta } } });
  }
}

/** Every referenced account/category must belong to the user; accounts must be active. */
async function assertOwnership(tx: Tx, userId: string, inputs: TransactionInput[], opts: { allowArchivedIds?: Set<string> } = {}) {
  const accountIds = new Set<string>();
  const categoryIds = new Set<string>();
  for (const i of inputs) {
    accountIds.add(i.accountId);
    if (i.toAccountId) accountIds.add(i.toAccountId);
    if (i.categoryId) categoryIds.add(i.categoryId);
  }
  const accounts = await tx.account.findMany({ where: { userId, id: { in: [...accountIds] } }, select: { id: true, archived: true, name: true } });
  if (accounts.length !== accountIds.size) throw new AppError("One of the selected accounts was not found", "NOT_FOUND");
  for (const a of accounts) {
    if (a.archived && !opts.allowArchivedIds?.has(a.id)) throw new AppError(`"${a.name}" is archived and can't be used`);
  }
  if (categoryIds.size) {
    const cats = await tx.category.findMany({ where: { userId, id: { in: [...categoryIds] } }, select: { id: true, kind: true } });
    if (cats.length !== categoryIds.size) throw new AppError("Selected category was not found", "NOT_FOUND");
    const kindById = new Map(cats.map((c) => [c.id, c.kind]));
    for (const i of inputs) {
      if (i.categoryId && kindById.get(i.categoryId) !== i.type)
        throw new AppError("Category doesn't match the transaction type");
    }
  }
}

function toRow(userId: string, i: TransactionInput) {
  return {
    userId,
    type: i.type,
    amount: D(i.amount),
    description: i.description,
    categoryId: i.categoryId,
    accountId: i.accountId,
    toAccountId: i.toAccountId,
    date: toDbDate(i.date),
  };
}

/**
 * Create transactions atomically. With an idempotency key, a replay of the same
 * confirmed batch is rejected instead of double-charging balances.
 */
export async function createTransactions(userId: string, rawInputs: unknown[], idempotencyKey?: string) {
  const parsed = rawInputs.map((r, idx) => {
    const res = transactionInputSchema.safeParse(r);
    if (!res.success) throw new AppError(`Row ${idx + 1}: ${res.error.issues[0]?.message ?? "invalid"}`);
    return res.data;
  });
  if (parsed.length === 0) throw new AppError("Nothing to save");

  return prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        try {
          await tx.submissionKey.create({ data: { userId, key: idempotencyKey } });
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
            throw new AppError("These transactions were already saved", "DUPLICATE");
          throw e;
        }
      }
      await assertOwnership(tx, userId, parsed);

      const deltas: Map<string, Prisma.Decimal>[] = [];
      const created: string[] = [];
      for (const i of parsed) {
        const row = await tx.transaction.create({ data: toRow(userId, i), select: { id: true } });
        created.push(row.id);
        deltas.push(effectDeltas({ type: i.type, amount: D(i.amount), accountId: i.accountId, toAccountId: i.toAccountId }));
      }
      await applyDeltas(tx, mergeDeltas(...deltas));
      return { ids: created };
  });
}

export async function updateTransaction(userId: string, id: string, raw: unknown) {
  const res = transactionInputSchema.safeParse(raw);
  if (!res.success) throw new AppError(res.error.issues[0]?.message ?? "Invalid transaction");
  const input = res.data;

  return prisma.$transaction(async (tx) => {
    const old = await tx.transaction.findFirst({ where: { id, userId } });
    if (!old) throw new AppError("Transaction not found", "NOT_FOUND");
    const debtPayment = await tx.debtPayment.findUnique({ where: { transactionId: id }, select: { id: true } });
    if (debtPayment) throw new AppError("Edit this repayment from the Debt & EMI planner", "CONFLICT");

    // The old rows' accounts may be archived since; allow keeping them unchanged.
    const keep = new Set([old.accountId, ...(old.toAccountId ? [old.toAccountId] : [])]);
    await assertOwnership(tx, userId, [input], { allowArchivedIds: keep });

    const revert = effectDeltas({ type: old.type, amount: old.amount, accountId: old.accountId, toAccountId: old.toAccountId }, -1);
    const apply = effectDeltas({ type: input.type, amount: D(input.amount), accountId: input.accountId, toAccountId: input.toAccountId });
    await tx.transaction.update({ where: { id }, data: toRow(userId, input) });
    await applyDeltas(tx, mergeDeltas(revert, apply));
    return { id };
  });
}

export async function deleteTransaction(userId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const old = await tx.transaction.findFirst({ where: { id, userId } });
    if (!old) throw new AppError("Transaction not found", "NOT_FOUND");
    const debtPayment = await tx.debtPayment.findUnique({ where: { transactionId: id }, select: { id: true } });
    if (debtPayment) throw new AppError("Manage this repayment from the Debt & EMI planner", "CONFLICT");
    await tx.transaction.delete({ where: { id } });
    await applyDeltas(tx, effectDeltas({ type: old.type, amount: old.amount, accountId: old.accountId, toAccountId: old.toAccountId }, -1));
    return { id };
  });
}

export type TransactionFilters = {
  from?: string;
  to?: string;
  accountId?: string;
  categoryId?: string;
  type?: "EXPENSE" | "INCOME" | "TRANSFER";
  q?: string;
  take?: number;
  cursor?: string;
};

export async function listTransactions(userId: string, f: TransactionFilters = {}) {
  const take = Math.min(f.take ?? 30, 100);
  const where: Prisma.TransactionWhereInput = {
    userId,
    ...(f.type && { type: f.type }),
    ...(f.accountId && { OR: [{ accountId: f.accountId }, { toAccountId: f.accountId }] }),
    ...(f.categoryId && { categoryId: f.categoryId }),
    ...(f.q && { description: { contains: f.q, mode: "insensitive" } }),
    ...((f.from || f.to) && { date: { ...(f.from && { gte: toDbDate(f.from) }), ...(f.to && { lte: toDbDate(f.to) }) } }),
  };
  const rows = await prisma.transaction.findMany({
    where,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(f.cursor && { cursor: { id: f.cursor }, skip: 1 }),
    include: {
      category: { select: { id: true, name: true, color: true } },
      account: { select: { id: true, name: true } },
      toAccount: { select: { id: true, name: true } },
    },
  });
  const hasMore = rows.length > take;
  const items = rows.slice(0, take);
  return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
}

export type TransactionListItem = Awaited<ReturnType<typeof listTransactions>>["items"][number];

/** Plain, client-safe shape (no Decimal / Date objects). */
export function serializeTransaction(t: TransactionListItem) {
  return {
    id: t.id,
    type: t.type,
    amount: t.amount.toFixed(2),
    description: t.description,
    date: t.date.toISOString().slice(0, 10),
    category: t.category,
    account: t.account,
    toAccount: t.toAccount,
  };
}
export type SerializedTransaction = ReturnType<typeof serializeTransaction>;
