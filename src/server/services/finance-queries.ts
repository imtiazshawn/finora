import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { addDays, fromDbDate, startOfMonth, toDbDate } from "@/lib/dates";
import { getPeriodStats } from "@/server/services/analytics";
import { listAccounts, totalBalance } from "@/server/services/accounts";
import { prisma } from "@/server/db/prisma";
import { bengaliDigits, translate, type Language } from "@/lib/i18n";
import {
  averageFlows,
  calculateBudgetProgress,
  calculateDebtProgress,
  calculateGoalProgress,
  calculateMonthForecast,
  type MonthFlow,
} from "./finance-calculations";

const D = (value: string | number | Prisma.Decimal) => new Prisma.Decimal(value);
const ZERO = () => D(0);
const fixed = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const monthKey = (iso: string) => iso.slice(0, 7);
const monthStartFor = (key: string) => `${key}-01`;
const offsetMonth = (key: string, offset: number) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7);
};
const monthEndFor = (key: string) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};
const daysInMonth = (key: string) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
};

function normalizedName(value: string) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function amountMedian(values: Prisma.Decimal[]) {
  const sorted = [...values].sort((a, b) => a.comparedTo(b));
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : sorted[middle - 1].plus(sorted[middle]).div(2);
}

function advanceDate(date: string, frequency: "WEEKLY" | "MONTHLY" | "YEARLY") {
  if (frequency === "WEEKLY") return addDays(date, 7);
  const d = toDbDate(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  if (frequency === "MONTHLY") d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return fromDbDate(d);
}

export async function getMonthlyBudgetPlan(userId: string, today: string, month = monthKey(today)) {
  const start = monthStartFor(month);
  const end = month === monthKey(today) ? today : monthEndFor(month);
  const historyStart = monthStartFor(offsetMonth(month, -3));
  const historyEnd = addDays(start, -1);
  const [categories, budgets, monthSpend, pastSpend, pastIncome] = await Promise.all([
    prisma.category.findMany({ where: { userId, kind: "EXPENSE" }, orderBy: { name: "asc" }, select: { id: true, name: true, color: true } }),
    prisma.monthlyBudget.findMany({ where: { userId, month }, select: { categoryId: true, amount: true } }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { userId, type: "EXPENSE", date: { gte: toDbDate(start), lte: toDbDate(end) } },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { userId, type: "EXPENSE", date: { gte: toDbDate(historyStart), lte: toDbDate(historyEnd) } },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { userId, type: "INCOME", date: { gte: toDbDate(historyStart), lte: toDbDate(historyEnd) } },
      _sum: { amount: true },
    }),
  ]);
  const spentByCategory = new Map(monthSpend.map((row) => [row.categoryId, row._sum.amount ?? ZERO()]));
  const rawAverageByCategory = new Map(pastSpend.map((row) => [row.categoryId, (row._sum.amount ?? ZERO()).div(3)]));
  const totalHistoricalExpenses = [...rawAverageByCategory.values()].reduce((sum, amount) => sum.plus(amount), ZERO());
  const averageMonthlyIncome = (pastIncome._sum.amount ?? ZERO()).div(3);
  const allocation = averageMonthlyIncome.greaterThan(0) && totalHistoricalExpenses.greaterThan(averageMonthlyIncome)
    ? averageMonthlyIncome.div(totalHistoricalExpenses)
    : D(1);
  const limitByCategory = new Map(budgets.map((row) => [row.categoryId, row.amount]));

  return {
    month,
    averageMonthlyIncome: fixed(averageMonthlyIncome),
    categories: categories.map((category) => {
      const historicalAverage = rawAverageByCategory.get(category.id) ?? ZERO();
      const suggestion = historicalAverage.times(allocation);
      const spent = spentByCategory.get(category.id) ?? ZERO();
      const limit = limitByCategory.get(category.id);
      const progress = limit ? calculateBudgetProgress(fixed(limit), fixed(spent)) : null;
      return {
        ...category,
        amount: limit?.toFixed(2) ?? (suggestion.isZero() ? "" : fixed(suggestion)),
        suggestedAmount: fixed(suggestion),
        historicalAverage: fixed(historicalAverage),
        spent: fixed(spent),
        progress,
      };
    }),
    hasHistory: pastSpend.length > 0 || (pastIncome._sum.amount?.greaterThan(0) ?? false),
  };
}

export async function getCashFlowForecast(userId: string, today: string) {
  const currentMonth = monthKey(today);
  const historyKeys = [-3, -2, -1].map((offset) => offsetMonth(currentMonth, offset));
  const historyStart = monthStartFor(historyKeys[0]);
  const historyEnd = addDays(monthStartFor(currentMonth), -1);
  const [accounts, transactions, debtPayments, debts, recurringRows] = await Promise.all([
    listAccounts(userId),
    prisma.transaction.findMany({
      where: { userId, date: { gte: toDbDate(historyStart), lte: toDbDate(historyEnd) } },
      select: { id: true, amount: true, type: true, accountId: true, toAccountId: true, date: true, description: true },
    }),
    prisma.debtPayment.findMany({
      where: { userId, paidAt: { gte: toDbDate(historyStart), lte: toDbDate(historyEnd) } },
      select: { transactionId: true },
    }),
    prisma.debt.findMany({
      where: { userId, active: true, outstandingAmount: { gt: 0 }, monthlyPayment: { not: null } },
      select: { id: true, name: true, accountId: true, monthlyPayment: true, outstandingAmount: true, dueDay: true, account: { select: { name: true } } },
    }),
    prisma.recurringExpense.findMany({
      where: { userId, active: true },
      select: { id: true, name: true, amount: true, frequency: true, nextDate: true, accountId: true, account: { select: { name: true } } },
    }),
  ]);

  const recurringKeys = new Set(recurringRows.map((row) => `${row.accountId}:${normalizedName(row.name)}`));
  const debtPaymentIds = new Set(debtPayments.map((payment) => payment.transactionId));
  const monthFlows = new Map(historyKeys.map((key) => [key, { income: ZERO(), expense: ZERO() }]));
  const accountFlows = new Map<string, Map<string, Prisma.Decimal>>(
    accounts.map((account) => [account.id, new Map(historyKeys.map((key) => [key, ZERO()]))]),
  );
  const observed = new Set<string>();

  for (const transaction of transactions) {
    const key = monthKey(fromDbDate(transaction.date));
    observed.add(key);
    const recurringMatch = transaction.type === "EXPENSE"
      && recurringKeys.has(`${transaction.accountId}:${normalizedName(transaction.description)}`);
    const scheduledMatch = recurringMatch || debtPaymentIds.has(transaction.id);
    const flow = monthFlows.get(key);
    if (!flow) continue;

    if (transaction.type === "INCOME") flow.income = flow.income.plus(transaction.amount);
    if (transaction.type === "EXPENSE" && !scheduledMatch) flow.expense = flow.expense.plus(transaction.amount);

    const source = accountFlows.get(transaction.accountId)?.get(key);
    if (source && !(transaction.type === "EXPENSE" && scheduledMatch)) {
      const change = transaction.type === "INCOME" ? transaction.amount : transaction.amount.negated();
      accountFlows.get(transaction.accountId)!.set(key, source.plus(change));
    }
    if (transaction.type === "TRANSFER" && transaction.toAccountId) {
      const destination = accountFlows.get(transaction.toAccountId)?.get(key);
      if (destination) accountFlows.get(transaction.toAccountId)!.set(key, destination.plus(transaction.amount));
    }
  }

  const monthEnd = monthEndFor(currentMonth);
  const scheduled: { id: string; name: string; accountId: string; accountName: string; amount: string; date: string; type: "recurring" | "emi" }[] = recurringRows.flatMap((row) => {
    let date = fromDbDate(row.nextDate);
    let guard = 0;
    while (date < today && guard < 400) {
      date = advanceDate(date, row.frequency);
      guard += 1;
    }
    const dates: string[] = [];
    while (date > today && date <= monthEnd && guard < 500) {
      dates.push(date);
      date = advanceDate(date, row.frequency);
      guard += 1;
    }
    return dates.map((dueDate) => ({
      id: `${row.id}:${dueDate}`,
      name: row.name,
      accountId: row.accountId,
      accountName: row.account.name,
      amount: row.amount.toFixed(2),
      date: dueDate,
      type: "recurring" as const,
    }));
  });
  const dayOfMonth = Number(today.slice(8));
  const emiScheduled = debts.flatMap((debt) => {
    if (!debt.dueDay || debt.dueDay <= dayOfMonth || !debt.monthlyPayment) return [];
    const amount = Prisma.Decimal.min(debt.monthlyPayment, debt.outstandingAmount);
    return [{
      id: `${debt.id}:${currentMonth}`,
      name: `${debt.name} EMI`,
      accountId: debt.accountId,
      accountName: debt.account.name,
      amount: amount.toFixed(2),
      date: `${currentMonth}-${String(debt.dueDay).padStart(2, "0")}`,
      type: "emi" as const,
    }];
  });
  scheduled.push(...emiScheduled);
  const scheduledByAccount = new Map<string, Prisma.Decimal>();
  const scheduledTotal = scheduled.reduce((sum, item) => {
    scheduledByAccount.set(item.accountId, (scheduledByAccount.get(item.accountId) ?? ZERO()).plus(item.amount));
    return sum.plus(item.amount);
  }, ZERO());

  const history: MonthFlow[] = historyKeys.map((key) => {
    const flow = monthFlows.get(key)!;
    return { income: fixed(flow.income), expense: fixed(flow.expense) };
  });
  const daysLeft = Math.max(0, daysInMonth(currentMonth) - Number(today.slice(8)));
  const forecast = calculateMonthForecast({
    currentBalance: totalBalance(accounts),
    history,
    daysRemaining: daysLeft,
    daysInMonth: daysInMonth(currentMonth),
    observedMonths: observed.size,
    scheduledExpensesRemaining: fixed(scheduledTotal),
  });
  const average = averageFlows(history);
  const recurringMonthly = recurringRows.reduce((sum, row) => {
    if (row.frequency === "WEEKLY") return sum.plus(row.amount.times(52).div(12));
    if (row.frequency === "YEARLY") return sum.plus(row.amount.div(12));
    return sum.plus(row.amount);
  }, ZERO());
  const emiMonthly = debts.reduce((sum, debt) => sum.plus(Prisma.Decimal.min(debt.monthlyPayment!, debt.outstandingAmount)), ZERO());
  const fraction = D(daysLeft).div(daysInMonth(currentMonth));
  const accountForecasts = accounts.map((account) => {
    const net = [...(accountFlows.get(account.id)?.values() ?? [])].reduce((sum, value) => sum.plus(value), ZERO()).div(3);
    const current = D(account.balance);
    const projected = current.plus(net.times(fraction)).minus(scheduledByAccount.get(account.id) ?? ZERO());
    return {
      id: account.id,
      name: account.name,
      currentBalance: account.balance,
      averageMonthlyNet: fixed(net),
      projectedMonthEndBalance: fixed(projected),
    };
  });
  const confidence: "good" | "limited" | "none" = observed.size >= 3 ? "good" : observed.size > 0 ? "limited" : "none";

  return {
    ...forecast,
    averageMonthlyNet: fixed(average.net.minus(recurringMonthly).minus(emiMonthly)),
    accountForecasts,
    scheduled,
    monthlyScheduledCommitments: fixed(recurringMonthly.plus(emiMonthly)),
    confidence,
  };
}

export async function getSavingsGoalPlan(userId: string, today: string) {
  const goals = await prisma.savingsGoal.findMany({
    where: { userId },
    include: { account: { select: { id: true, name: true, balance: true } } },
    orderBy: { deadline: "asc" },
  });
  return goals.map((goal) => {
    const days = Math.ceil((toDbDate(fromDbDate(goal.deadline)).getTime() - toDbDate(today).getTime()) / 86_400_000);
    const progress = calculateGoalProgress(goal.targetAmount.toFixed(2), goal.account.balance.toFixed(2), Math.ceil(Math.max(days, 1) / 30));
    return {
      id: goal.id,
      name: goal.name,
      targetAmount: goal.targetAmount.toFixed(2),
      deadline: fromDbDate(goal.deadline),
      account: { id: goal.account.id, name: goal.account.name },
      ...progress,
    };
  });
}

export async function getDebtPlan(userId: string, today: string) {
  const currentMonth = monthKey(today);
  const historyStart = monthStartFor(offsetMonth(currentMonth, -3));
  const historyEnd = addDays(monthStartFor(currentMonth), -1);
  const [debts, history, activeMonthly, allOutstanding, repayments] = await Promise.all([
    prisma.debt.findMany({
      where: { userId },
      include: { account: { select: { id: true, name: true } }, payments: { orderBy: { paidAt: "desc" }, take: 5 } },
      orderBy: [{ active: "desc" }, { dueDay: "asc" }, { name: "asc" }],
    }),
    prisma.transaction.groupBy({
      by: ["type"],
      where: { userId, type: { in: ["INCOME", "EXPENSE"] }, date: { gte: toDbDate(historyStart), lte: toDbDate(historyEnd) } },
      _sum: { amount: true },
    }),
    prisma.debt.aggregate({ where: { userId, active: true, outstandingAmount: { gt: 0 } }, _sum: { monthlyPayment: true } }),
    prisma.debt.aggregate({ where: { userId }, _sum: { outstandingAmount: true } }),
    prisma.debtPayment.aggregate({
      where: { userId, paidAt: { gte: toDbDate(historyStart), lte: toDbDate(historyEnd) } },
      _sum: { amount: true },
    }),
  ]);
  const months = new Prisma.Decimal(3);
  const averageIncome = (history.find((item) => item.type === "INCOME")?._sum.amount ?? ZERO()).div(months);
  const recordedExpenses = history.find((item) => item.type === "EXPENSE")?._sum.amount ?? ZERO();
  const averageExpenses = recordedExpenses.minus(repayments._sum.amount ?? ZERO()).div(months);
  const monthlyPayments = activeMonthly._sum.monthlyPayment ?? ZERO();
  const availableAfterCommitments = averageIncome.minus(averageExpenses).minus(monthlyPayments);
  const rows = debts.map((debt) => {
    const progress = calculateDebtProgress(debt.originalAmount.toFixed(2), debt.outstandingAmount.toFixed(2));
    let nextDue: string | null = null;
    if (debt.active && debt.dueDay) {
      const [year, month, day] = today.split("-").map(Number);
      const dueMonth = debt.dueDay >= day ? month - 1 : month;
      const dueDate = new Date(Date.UTC(year, dueMonth, Math.min(debt.dueDay, 28)));
      nextDue = dueDate.toISOString().slice(0, 10);
    }
    return {
      id: debt.id,
      name: debt.name,
      lender: debt.lender,
      originalAmount: debt.originalAmount.toFixed(2),
      outstandingAmount: debt.outstandingAmount.toFixed(2),
      monthlyPayment: debt.monthlyPayment?.toFixed(2) ?? null,
      dueDay: debt.dueDay,
      nextDue,
      active: debt.active,
      account: debt.account,
      ...progress,
      payments: debt.payments.map((payment) => ({ id: payment.id, amount: payment.amount.toFixed(2), paidAt: fromDbDate(payment.paidAt) })),
    };
  });
  return {
    debts: rows,
    totalOutstanding: fixed(allOutstanding._sum.outstandingAmount ?? ZERO()),
    monthlyCommitments: fixed(monthlyPayments),
    averageMonthlyIncome: fixed(averageIncome),
    averageMonthlyExpenses: fixed(averageExpenses),
    availableAfterCommitments: fixed(availableAfterCommitments),
    affordabilityKnown: averageIncome.greaterThan(0),
  };
}

export async function getRecurringExpensePlan(userId: string, today: string) {
  const expenses = await prisma.recurringExpense.findMany({
    where: { userId },
    include: {
      account: { select: { id: true, name: true } },
      category: { select: { id: true, name: true, color: true } },
    },
    orderBy: [{ active: "desc" }, { nextDate: "asc" }],
  });
  return expenses.map((item) => {
    let nextDate = fromDbDate(item.nextDate);
    let guard = 0;
    while (item.active && nextDate <= today && guard < 400) {
      nextDate = advanceDate(nextDate, item.frequency);
      guard += 1;
    }
    return {
      id: item.id,
      name: item.name,
      amount: item.amount.toFixed(2),
      frequency: item.frequency,
      nextDate,
      active: item.active,
      account: item.account,
      category: item.category,
    };
  });
}

export async function getRecurringExpenseCandidates(userId: string, today: string) {
  const from = addDays(today, -365);
  const transactions = await prisma.transaction.findMany({
    where: { userId, type: "EXPENSE", date: { gte: toDbDate(from), lte: toDbDate(today) }, description: { not: "" } },
    select: {
      id: true, amount: true, description: true, date: true, accountId: true,
      account: { select: { name: true } }, categoryId: true, category: { select: { name: true } },
    },
    orderBy: { date: "asc" },
  });
  const groups = new Map<string, typeof transactions>();
  for (const transaction of transactions) {
    const name = normalizedName(transaction.description);
    if (name.length < 2) continue;
    const key = `${transaction.accountId}:${transaction.categoryId ?? ""}:${name}`;
    groups.set(key, [...(groups.get(key) ?? []), transaction]);
  }
  const existing = await prisma.recurringExpense.findMany({
    where: { userId },
    select: { name: true, accountId: true, frequency: true },
  });
  const managed = new Set(existing.map((item) => `${item.accountId}:${normalizedName(item.name)}:${item.frequency}`));
  const candidates = [];

  for (const [key, rows] of groups) {
    if (rows.length < 3) continue;
    const intervals = rows.slice(1).map((row, i) => Math.round((row.date.getTime() - rows[i].date.getTime()) / 86_400_000));
    const sortedIntervals = [...intervals].sort((a, b) => a - b);
    const medianInterval = sortedIntervals[Math.floor(sortedIntervals.length / 2)];
    const options = [
      { frequency: "WEEKLY" as const, min: 5, max: 10, expected: 7 },
      { frequency: "MONTHLY" as const, min: 22, max: 38, expected: 30 },
      { frequency: "YEARLY" as const, min: 330, max: 400, expected: 365 },
    ];
    const match = options
      .filter((option) => medianInterval >= option.min && medianInterval <= option.max)
      .sort((a, b) => Math.abs(a.expected - medianInterval) - Math.abs(b.expected - medianInterval))[0];
    if (!match) continue;
    const matches = intervals.filter((interval) => interval >= match.min && interval <= match.max).length;
    if (matches < Math.ceil(intervals.length * 0.6)) continue;

    const average = rows.reduce((sum, row) => sum.plus(row.amount), ZERO()).div(rows.length);
    const minAmount = rows.reduce((min, row) => row.amount.lessThan(min) ? row.amount : min, rows[0].amount);
    const maxAmount = rows.reduce((max, row) => row.amount.greaterThan(max) ? row.amount : max, rows[0].amount);
    if (maxAmount.minus(minAmount).greaterThan(average.times("0.5"))) continue;

    const last = rows[rows.length - 1];
    let nextDate = fromDbDate(last.date);
    let guard = 0;
    while (nextDate <= today && guard < 400) {
      nextDate = advanceDate(nextDate, match.frequency);
      guard += 1;
    }
    const name = last.description.trim().slice(0, 100);
    candidates.push({
      key: createHash("sha256").update(key).digest("hex").slice(0, 24),
      name,
      amount: fixed(average),
      frequency: match.frequency,
      nextDate,
      accountId: last.accountId,
      accountName: last.account.name,
      categoryId: last.categoryId,
      categoryName: last.category?.name ?? null,
      occurrences: rows.length,
      alreadyManaged: managed.has(`${last.accountId}:${normalizedName(name)}:${match.frequency}`),
    });
  }

  return candidates.sort((a, b) => b.occurrences - a.occurrences).slice(0, 12);
}

export async function getProactiveFinancialInsights(userId: string, today: string, language: Language = "en") {
  const currentMonth = monthKey(today);
  const plan = await getMonthlyBudgetPlan(userId, today, currentMonth);
  const monthStart = startOfMonth(today);
  const previousMonth = offsetMonth(currentMonth, -1);
  const previousDay = Math.min(Number(today.slice(8)), daysInMonth(previousMonth));
  const previousComparableEnd = `${previousMonth}-${String(previousDay).padStart(2, "0")}`;
  const [current, previousStats, recent] = await Promise.all([
    getPeriodStats(userId, monthStart, today),
    getPeriodStats(userId, monthStartFor(previousMonth), previousComparableEnd),
    prisma.transaction.findMany({
      where: { userId, type: "EXPENSE", date: { gte: toDbDate(addDays(today, -180)), lte: toDbDate(today) } },
      select: { amount: true, description: true, date: true, categoryId: true, category: { select: { name: true } } },
      orderBy: { date: "desc" },
    }),
  ]);
  const insights: { id: string; title: string; body: string; tone: "positive" | "neutral" | "warning" }[] = [];

  for (const category of plan.categories) {
    if (category.progress?.overBudget) {
      insights.push({
        id: `budget-${category.id}`,
        title: language === "bn" ? `${category.name} বাজেট ছাড়িয়েছে` : `${category.name} is over budget`,
        body: language === "bn"
          ? `এই মাসে ৳${bengaliDigits(category.spent, language)} খরচ হয়েছে, যেখানে বাজেট ৳${bengaliDigits(category.amount, language)}।`
          : `You've spent ৳${category.spent} against a ৳${category.amount} budget this month.`,
        tone: "warning",
      });
    } else if (category.historicalAverage !== "0.00" && D(category.spent).greaterThan(D(category.historicalAverage).times("1.25"))) {
      insights.push({
        id: `increase-${category.id}`,
        title: language === "bn" ? `${category.name} খরচ বাড়ছে` : `${category.name} spending is rising`,
        body: language === "bn"
          ? `এই মাসের খরচ গত তিন মাসের গড় মাসিক ৳${bengaliDigits(category.historicalAverage, language)} খরচের চেয়ে বেশি।`
          : `Month-to-date spending is above your recent three-month monthly average of ৳${category.historicalAverage}.`,
        tone: "warning",
      });
    }
  }

  const priorByCategory = new Map<string, Prisma.Decimal[]>();
  const thisMonthRows = recent.filter((row) => fromDbDate(row.date) >= monthStart);
  const olderRows = recent.filter((row) => fromDbDate(row.date) < monthStart);
  for (const row of olderRows) {
    const key = row.categoryId ?? "uncategorized";
    priorByCategory.set(key, [...(priorByCategory.get(key) ?? []), row.amount]);
  }
  for (const row of thisMonthRows) {
    const key = row.categoryId ?? "uncategorized";
    const values = priorByCategory.get(key) ?? [];
    if (values.length >= 5 && row.amount.greaterThan(amountMedian(values).times(3))) {
      insights.push({
        id: `unusual-${row.date.toISOString().slice(0, 10)}-${row.amount.toFixed(2)}`,
        title: language === "bn" ? "অস্বাভাবিক বেশি খরচ" : "Unusually large expense",
        body: language === "bn"
          ? `“${row.description || row.category?.name || "খরচ"}” আপনার ${row.category?.name ?? "অন্যান্য"} খরচের তুলনায় অনেক বেশি।`
          : `“${row.description || row.category?.name || "Expense"}” is much larger than your usual ${row.category?.name ?? "uncategorized"} transactions.`,
        tone: "warning",
      });
    }
  }

  if (D(current.income).greaterThan(D(current.expense))) {
    insights.push({
      id: "positive-cash-flow",
      title: language === "bn" ? "নগদ প্রবাহ ইতিবাচক" : "Cash flow is positive",
      body: language === "bn"
        ? `এই মাসে এখন পর্যন্ত আয় খরচের চেয়ে ৳${bengaliDigits(D(current.income).minus(current.expense).toFixed(2), language)} বেশি। উদ্বৃত্তের কিছু অংশ সঞ্চয়ের লক্ষ্যে রাখতে পারেন।`
        : `Income is ahead of expenses by ৳${D(current.income).minus(current.expense).toFixed(2)} so far this month. Consider directing part of the surplus toward a savings goal.`,
      tone: "positive",
    });
  } else if (D(current.expense).greaterThan(D(previousStats.expense).times("1.2")) && !D(previousStats.expense).isZero()) {
    insights.push({
      id: "month-spend-increase",
      title: language === "bn" ? "গত মাসের তুলনায় খরচ বেশি" : "Spending is ahead of last month",
      body: language === "bn"
        ? "গত মাসের একই সময়ের তুলনায় এই মাসে খরচ বেশি। কোন খাতে পরিবর্তন হয়েছে তা পর্যালোচনা করুন।"
        : "Month-to-date expenses are higher than the same point last month. Review the category breakdown for changes.",
      tone: "warning",
    });
  }

  if (insights.length === 0 && recent.length === 0) {
    return { insights: [], enoughData: false };
  }
  return { insights: insights.slice(0, 8), enoughData: true };
}

export async function getFinancialAssistantFacts(userId: string, today: string, language: Language = "en") {
  const accounts = await listAccounts(userId);
  const thisMonth = await getPeriodStats(userId, startOfMonth(today), today);
  const monthKeys = [-5, -4, -3, -2, -1].map((offset) => offsetMonth(monthKey(today), offset));
  const periods = await Promise.all(monthKeys.map(async (month) => ({
    month,
    ...(await getPeriodStats(userId, monthStartFor(month), monthEndFor(month))),
  })));
  const [budgets, goals, debts, recurring] = await Promise.all([
    getMonthlyBudgetPlan(userId, today),
    getSavingsGoalPlan(userId, today),
    getDebtPlan(userId, today),
    getRecurringExpensePlan(userId, today),
  ]);
  const facts: { id: string; label: string; value: string }[] = [];
  const addFact = (label: string, value: string) => {
    const id = `f${facts.length + 1}`;
    facts.push({ id, label, value });
    return id;
  };

  addFact(translate("Current total balance across active accounts", language), `৳${bengaliDigits(totalBalance(accounts), language)}`);
  for (const account of accounts) addFact(`${account.name} ${translate("balance", language)}`, `৳${bengaliDigits(account.balance, language)}`);
  addFact(translate("Income so far this month", language), `৳${bengaliDigits(thisMonth.income, language)}`);
  addFact(translate("Expenses so far this month", language), `৳${bengaliDigits(thisMonth.expense, language)}`);
  addFact(translate("Net cash flow so far this month", language), `৳${bengaliDigits(thisMonth.net, language)}`);
  for (const category of thisMonth.categories.slice(0, 8)) {
    addFact(language === "bn" ? `${category.name} খাতে এই মাসের খরচ` : `This month spent on ${category.name}`, `৳${bengaliDigits(category.amount, language)}`);
  }
  for (const period of periods) {
    const periodLabel = language === "bn" ? bengaliDigits(period.month, language) : period.month;
    addFact(language === "bn" ? `${periodLabel} মাসের আয়` : `${period.month} income`, `৳${bengaliDigits(period.income, language)}`);
    addFact(language === "bn" ? `${periodLabel} মাসের খরচ` : `${period.month} expenses`, `৳${bengaliDigits(period.expense, language)}`);
    for (const category of period.categories.slice(0, 5)) {
      addFact(language === "bn" ? `${periodLabel} মাসে ${category.name} খাতে খরচ` : `${period.month} spent on ${category.name}`, `৳${bengaliDigits(category.amount, language)}`);
    }
  }
  for (const category of budgets.categories.filter((item) => item.amount)) {
    addFact(
      language === "bn" ? `${category.name} খাতের এই মাসের বাজেট` : `${category.name} budget this month`,
      language === "bn"
        ? `৳${bengaliDigits(category.amount, language)}; খরচ ৳${bengaliDigits(category.spent, language)}`
        : `৳${category.amount}; spent ৳${category.spent}`,
    );
  }
  for (const goal of goals) {
    addFact(
      language === "bn" ? `${goal.name} সঞ্চয় লক্ষ্যের অগ্রগতি` : `${goal.name} savings goal progress`,
      language === "bn"
        ? `লক্ষ্য ৳${bengaliDigits(goal.targetAmount, language)}-এর মধ্যে ৳${bengaliDigits(goal.currentAmount, language)}; শেষ তারিখ ${bengaliDigits(goal.deadline, language)}`
        : `৳${goal.currentAmount} of ৳${goal.targetAmount}; deadline ${goal.deadline}`,
    );
  }
  if (debts.totalOutstanding !== "0.00")   addFact(translate("Total outstanding debt", language), `৳${bengaliDigits(debts.totalOutstanding, language)}`);
  if (debts.monthlyCommitments !== "0.00")   addFact(translate("Scheduled monthly debt payments", language), `৳${bengaliDigits(debts.monthlyCommitments, language)}`);
  for (const item of recurring.filter((expense) => expense.active).slice(0, 8)) {
    addFact(
      language === "bn" ? `${item.name} নিয়মিত খরচ` : `${item.name} recurring expense`,
      language === "bn"
        ? `৳${bengaliDigits(item.amount, language)} ${translate(item.frequency.toLowerCase(), language)}; পরবর্তী ${bengaliDigits(item.nextDate, language)}`
        : `৳${item.amount} ${item.frequency.toLowerCase()}; next ${item.nextDate}`,
    );
  }
  return facts;
}

