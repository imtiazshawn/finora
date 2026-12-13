import "server-only";
import { Prisma } from "@/generated/prisma/client";

const D = (value: string | number | Prisma.Decimal) => new Prisma.Decimal(value);
const ZERO = () => D(0);
const nonNegative = (value: Prisma.Decimal) => (value.isNegative() ? ZERO() : value);
const fixed = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);

export type MonthFlow = { income: string; expense: string };

export function averageFlows(history: MonthFlow[]) {
  const count = new Prisma.Decimal(Math.max(history.length, 1));
  const income = history.reduce((sum, month) => sum.plus(month.income), ZERO()).div(count);
  const expense = history.reduce((sum, month) => sum.plus(month.expense), ZERO()).div(count);
  return { income, expense, net: income.minus(expense) };
}

export function calculateMonthForecast(input: {
  currentBalance: string;
  history: MonthFlow[];
  daysRemaining: number;
  daysInMonth: number;
  observedMonths?: number;
  scheduledExpensesRemaining?: string;
}) {
  const averages = averageFlows(input.history);
  const fraction = new Prisma.Decimal(Math.max(input.daysRemaining, 0)).div(Math.max(input.daysInMonth, 1));
  const incomeRemaining = averages.income.times(fraction);
  const scheduledExpenses = D(input.scheduledExpensesRemaining ?? "0");
  const expensesRemaining = averages.expense.times(fraction).plus(scheduledExpenses);
  const currentBalance = D(input.currentBalance);

  return {
    currentBalance: fixed(currentBalance),
    averageMonthlyIncome: fixed(averages.income),
    averageMonthlyExpenses: fixed(averages.expense),
    projectedIncomeRemaining: fixed(incomeRemaining),
    projectedExpensesRemaining: fixed(expensesRemaining),
    scheduledExpensesRemaining: fixed(scheduledExpenses),
    projectedMonthEndBalance: fixed(currentBalance.plus(incomeRemaining).minus(expensesRemaining)),
    historyMonths: input.observedMonths ?? input.history.length,
    hasHistory: (input.observedMonths ?? input.history.length) > 0,
  };
}

export function calculateGoalProgress(targetAmount: string, currentAmount: string, monthsRemaining: number) {
  const target = D(targetAmount);
  const current = nonNegative(D(currentAmount));
  const remaining = nonNegative(target.minus(current));
  const months = Math.max(monthsRemaining, 1);
  return {
    currentAmount: fixed(current),
    remainingAmount: fixed(remaining),
    progressPercent: Math.min(100, Math.round(current.div(target).times(100).toNumber() * 10) / 10),
    requiredMonthly: fixed(remaining.div(months)),
  };
}

export function calculateBudgetProgress(limit: string, spent: string) {
  const budget = D(limit);
  const actual = D(spent);
  return {
    remaining: fixed(budget.minus(actual)),
    usedPercent: Math.round(actual.div(budget).times(100).toNumber() * 10) / 10,
    overBudget: actual.greaterThan(budget),
  };
}

export function calculateDebtProgress(originalAmount: string, outstandingAmount: string) {
  const original = D(originalAmount);
  const outstanding = D(outstandingAmount);
  const paid = nonNegative(original.minus(outstanding));
  return {
    paidAmount: fixed(paid),
    progressPercent: Math.min(100, Math.round(paid.div(original).times(100).toNumber() * 10) / 10),
  };
}

export function simulateCashFlow(input: {
  forecastBalance: string;
  averageMonthlyNet: string;
  kind: "purchase" | "monthly-expense" | "salary-change" | "emi";
  amount: string;
  direction?: "increase" | "decrease";
  months: number;
}) {
  const amount = D(input.amount);
  const months = new Prisma.Decimal(input.months);
  const additionalMonths = Math.max(input.months - 1, 0);
  const baseline = D(input.forecastBalance).plus(D(input.averageMonthlyNet).times(additionalMonths));
  let impact = ZERO();

  if (input.kind === "purchase") impact = amount.negated();
  else if (input.kind === "salary-change") impact = amount.times(months).times(input.direction === "decrease" ? -1 : 1);
  else impact = amount.times(months).negated();

  return {
    baselineBalance: fixed(baseline),
    scenarioImpact: fixed(impact),
    projectedBalance: fixed(baseline.plus(impact)),
  };
}
