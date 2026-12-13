import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db/prisma";
import { addDays, fromDbDate, startOfMonth, startOfWeek, toDbDate } from "@/lib/dates";

type Row = { bucket: Date; type: "EXPENSE" | "INCOME"; total: Prisma.Decimal };

export type SeriesPoint = { key: string; label: string; expense: number; income: number };
export type CategorySlice = { id: string | null; name: string; color: string; amount: string; share: number };
export type PeriodStats = { income: string; expense: string; net: string; categories: CategorySlice[] };

const sum = (rows: { type: string; total: Prisma.Decimal }[], type: string) =>
  rows.filter((r) => r.type === type).reduce((s, r) => s.plus(r.total), new Prisma.Decimal(0));

export async function getPeriodStats(userId: string, from: string, to: string): Promise<PeriodStats> {
  const [totals, byCat] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["type"],
      where: { userId, type: { in: ["EXPENSE", "INCOME"] }, date: { gte: toDbDate(from), lte: toDbDate(to) } },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { userId, type: "EXPENSE", date: { gte: toDbDate(from), lte: toDbDate(to) } },
      _sum: { amount: true },
      orderBy: { _sum: { amount: "desc" } },
    }),
  ]);
  const income = sum(totals.map((t) => ({ type: t.type, total: t._sum.amount ?? new Prisma.Decimal(0) })), "INCOME");
  const expense = sum(totals.map((t) => ({ type: t.type, total: t._sum.amount ?? new Prisma.Decimal(0) })), "EXPENSE");

  const cats = await prisma.category.findMany({ where: { userId, id: { in: byCat.flatMap((c) => (c.categoryId ? [c.categoryId] : [])) } }, select: { id: true, name: true, color: true } });
  const catById = new Map(cats.map((c) => [c.id, c]));
  const categories: CategorySlice[] = byCat.map((c) => {
    const amt = c._sum.amount ?? new Prisma.Decimal(0);
    const meta = c.categoryId ? catById.get(c.categoryId) : undefined;
    return {
      id: c.categoryId,
      name: meta?.name ?? "Uncategorized",
      color: meta?.color ?? "#94a3b8",
      amount: amt.toFixed(2),
      share: expense.isZero() ? 0 : amt.div(expense).toNumber(),
    };
  });
  return { income: income.toFixed(2), expense: expense.toFixed(2), net: income.minus(expense).toFixed(2), categories };
}

/** Bucketed income/expense totals, zero-filled so charts have a continuous axis. */
export async function getSeries(userId: string, granularity: "day" | "week" | "month", count: number, today: string): Promise<SeriesPoint[]> {
  const keys: string[] = [];
  if (granularity === "day") for (let i = count - 1; i >= 0; i--) keys.push(addDays(today, -i));
  else if (granularity === "week") {
    const start = startOfWeek(today);
    for (let i = count - 1; i >= 0; i--) keys.push(addDays(start, -7 * i));
  } else {
    const [y, m] = today.split("-").map(Number);
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - 1 - i, 1));
      keys.push(d.toISOString().slice(0, 10));
    }
  }
  const from = toDbDate(keys[0]);
  const to = toDbDate(today);
  const trunc = granularity === "day" ? Prisma.sql`'day'` : granularity === "week" ? Prisma.sql`'week'` : Prisma.sql`'month'`;
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT date_trunc(${trunc}, "date")::date AS bucket, "type" AS type, SUM("amount") AS total
    FROM "Transaction"
    WHERE "userId" = ${userId} AND "type" IN ('EXPENSE', 'INCOME') AND "date" >= ${from} AND "date" <= ${to}
    GROUP BY 1, 2`;
  const map = new Map<string, { expense: number; income: number }>();
  for (const r of rows) {
    const k = fromDbDate(r.bucket);
    const cur = map.get(k) ?? { expense: 0, income: 0 };
    cur[r.type === "EXPENSE" ? "expense" : "income"] = new Prisma.Decimal(r.total).toNumber();
    map.set(k, cur);
  }
  const fmt = (k: string) => {
    const d = toDbDate(k);
    if (granularity === "month") return new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(d);
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
  };
  return keys.map((k) => ({ key: k, label: fmt(k), expense: map.get(k)?.expense ?? 0, income: map.get(k)?.income ?? 0 }));
}

export async function getDashboardAnalytics(userId: string, today: string) {
  const weekStart = startOfWeek(today);
  const monthStart = startOfMonth(today);
  const [week, month, daily, weekly, monthly] = await Promise.all([
    getPeriodStats(userId, weekStart, today),
    getPeriodStats(userId, monthStart, today),
    getSeries(userId, "day", 30, today),
    getSeries(userId, "week", 12, today),
    getSeries(userId, "month", 6, today),
  ]);
  return { week, month, series: { day: daily, week: weekly, month: monthly } };
}

/** Facts for the AI insights prompt. All numbers are computed here, not by the model. */
export async function getInsightFacts(userId: string, today: string) {
  const monthStart = startOfMonth(today);
  const [y, m] = today.split("-").map(Number);
  const prevStart = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  const prevSameDay = (() => {
    const lastOfPrev = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
    const day = Math.min(Number(today.slice(8)), lastOfPrev);
    return new Date(Date.UTC(y, m - 2, day)).toISOString().slice(0, 10);
  })();

  const [thisMonth, prevToDate, prevFull, biggest, count] = await Promise.all([
    getPeriodStats(userId, monthStart, today),
    getPeriodStats(userId, prevStart, prevSameDay),
    getPeriodStats(userId, prevStart, addDays(monthStart, -1)),
    prisma.transaction.findMany({
      where: { userId, type: "EXPENSE", date: { gte: toDbDate(monthStart), lte: toDbDate(today) } },
      orderBy: { amount: "desc" },
      take: 3,
      select: { amount: true, description: true, date: true, category: { select: { name: true } } },
    }),
    prisma.transaction.count({ where: { userId, type: "EXPENSE", date: { gte: toDbDate(prevStart), lte: toDbDate(today) } } }),
  ]);

  const dayOfMonth = Number(today.slice(8));
  const spent = new Prisma.Decimal(thisMonth.expense);
  const pct = (a: string | number | Prisma.Decimal, b: string | number | Prisma.Decimal) => (new Prisma.Decimal(b).isZero() ? null : Math.round(new Prisma.Decimal(a).minus(b).div(b).times(1000).toNumber()) / 10);

  return {
    enoughData: count >= 3,
    currency: "BDT",
    today,
    dayOfMonth,
    thisMonth: {
      spent: thisMonth.expense,
      income: thisMonth.income,
      averagePerDay: spent.div(dayOfMonth).toFixed(2),
      topCategories: thisMonth.categories.slice(0, 4).map((c) => ({ name: c.name, amount: c.amount, sharePercent: Math.round(c.share * 100) })),
      biggestExpenses: biggest.map((b) => ({ amount: b.amount.toFixed(2), description: b.description, category: b.category?.name ?? "Uncategorized", date: fromDbDate(b.date) })),
    },
    lastMonth: { spentSameDaysSoFar: prevToDate.expense, spentFullMonth: prevFull.expense, income: prevFull.income },
    changeVsLastMonthSameDaysPercent: pct(thisMonth.expense, prevToDate.expense),
  };
}
