import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { toDbDate } from "@/lib/dates";
import {
  debtPaymentSchema,
  debtSchema,
  monthlyBudgetSchema,
  recurringExpenseSchema,
  savingsGoalSchema,
} from "@/lib/validators";
import { prisma } from "@/server/db/prisma";
import { AppError } from "./errors";

const D = (value: string | number) => new Prisma.Decimal(value);

async function assertActiveAccount(userId: string, accountId: string) {
  const account = await prisma.account.findFirst({ where: { userId, id: accountId, archived: false }, select: { id: true } });
  if (!account) throw new AppError("Choose one of your active accounts");
}

export async function saveMonthlyBudgets(userId: string, raw: unknown) {
  const parsed = monthlyBudgetSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(parsed.error.issues[0]?.message ?? "Invalid budget");
  const { month, entries } = parsed.data;
  const categoryIds = [...new Set(entries.map((entry) => entry.categoryId))];

  return prisma.$transaction(async (tx) => {
    const categories = await tx.category.findMany({
      where: { userId, kind: "EXPENSE", id: { in: categoryIds } },
      select: { id: true },
    });
    if (categories.length !== categoryIds.length) throw new AppError("A budget category was not found");
    await tx.monthlyBudget.deleteMany({ where: { userId, month, categoryId: { notIn: categoryIds } } });
    for (const entry of entries) {
      await tx.monthlyBudget.upsert({
        where: { userId_month_categoryId: { userId, month, categoryId: entry.categoryId } },
        create: { userId, month, categoryId: entry.categoryId, amount: D(entry.amount) },
        update: { amount: D(entry.amount) },
      });
    }
    return { month };
  });
}

export async function createSavingsGoal(userId: string, raw: unknown, today: string) {
  const parsed = savingsGoalSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(parsed.error.issues[0]?.message ?? "Invalid savings goal");
  const goal = parsed.data;
  if (goal.deadline <= today) throw new AppError("Choose a deadline in the future");
  await assertActiveAccount(userId, goal.accountId);
  return prisma.savingsGoal.create({
    data: { userId, accountId: goal.accountId, name: goal.name, targetAmount: D(goal.targetAmount), deadline: toDbDate(goal.deadline) },
    select: { id: true },
  });
}

export async function deleteSavingsGoal(userId: string, id: string) {
  const result = await prisma.savingsGoal.deleteMany({ where: { userId, id } });
  if (!result.count) throw new AppError("Savings goal not found", "NOT_FOUND");
}

export async function createDebt(userId: string, raw: unknown, today: string) {
  const parsed = debtSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(parsed.error.issues[0]?.message ?? "Invalid debt");
  const debt = parsed.data;
  if (debt.startDate > today) throw new AppError("Start date can't be in the future");
  await assertActiveAccount(userId, debt.accountId);
  return prisma.debt.create({
    data: {
      userId,
      accountId: debt.accountId,
      name: debt.name,
      lender: debt.lender,
      originalAmount: D(debt.originalAmount),
      outstandingAmount: D(debt.outstandingAmount),
      monthlyPayment: debt.monthlyPayment ? D(debt.monthlyPayment) : null,
      dueDay: debt.dueDay ?? null,
      startDate: toDbDate(debt.startDate),
    },
    select: { id: true },
  });
}

export async function setDebtActive(userId: string, id: string, active: boolean) {
  const result = await prisma.debt.updateMany({
    where: { userId, id, ...(active ? { outstandingAmount: { gt: 0 } } : {}) },
    data: { active },
  });
  if (!result.count) {
    const exists = await prisma.debt.findFirst({ where: { userId, id }, select: { id: true } });
    if (!exists) throw new AppError("Debt not found", "NOT_FOUND");
    if (active) throw new AppError("A fully repaid debt can't be resumed", "CONFLICT");
  }
}

export async function deleteDebt(userId: string, id: string) {
  const debt = await prisma.debt.findFirst({ where: { userId, id }, select: { id: true, outstandingAmount: true, payments: { select: { id: true }, take: 1 } } });
  if (!debt) throw new AppError("Debt not found", "NOT_FOUND");
  if (debt.payments.length) throw new AppError("A debt with payment history can't be deleted. Mark it inactive instead.", "CONFLICT");
  if (!debt.outstandingAmount.isZero()) throw new AppError("Record the debt as repaid before deleting it.", "CONFLICT");
  await prisma.debt.delete({ where: { id } });
}

export async function recordDebtPayment(userId: string, raw: unknown, today: string) {
  const parsed = debtPaymentSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(parsed.error.issues[0]?.message ?? "Invalid debt payment");
  const payment = parsed.data;
  if (payment.paidAt > today) throw new AppError("A payment date can't be in the future");

  return prisma.$transaction(async (tx) => {
    const debt = await tx.debt.findFirst({ where: { id: payment.debtId, userId, active: true } });
    if (!debt) throw new AppError("Active debt not found", "NOT_FOUND");
    const account = await tx.account.findFirst({ where: { id: payment.accountId, userId, archived: false }, select: { id: true } });
    if (!account) throw new AppError("Choose one of your active accounts");
    const amount = D(payment.amount);
    if (amount.greaterThan(debt.outstandingAmount)) throw new AppError("Payment can't exceed the outstanding balance");

    const transaction = await tx.transaction.create({
      data: {
        userId,
        type: "EXPENSE",
        amount,
        description: `Debt repayment: ${debt.name}`.slice(0, 200),
        accountId: payment.accountId,
        date: toDbDate(payment.paidAt),
      },
      select: { id: true },
    });
    await tx.account.update({ where: { id: payment.accountId }, data: { balance: { decrement: amount } } });
    const updated = await tx.debt.updateMany({
      where: { id: debt.id, userId, active: true, outstandingAmount: { gte: amount } },
      data: {
        outstandingAmount: { decrement: amount },
        ...(amount.equals(debt.outstandingAmount) ? { active: false } : {}),
      },
    });
    if (!updated.count) throw new AppError("This debt balance changed. Refresh and try again.", "CONFLICT");
    await tx.debtPayment.create({
      data: {
        userId,
        debtId: debt.id,
        accountId: payment.accountId,
        transactionId: transaction.id,
        amount,
        paidAt: toDbDate(payment.paidAt),
      },
    });
    return { id: transaction.id };
  });
}

export async function createRecurringExpense(userId: string, raw: unknown, today: string) {
  const parsed = recurringExpenseSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(parsed.error.issues[0]?.message ?? "Invalid recurring expense");
  const expense = parsed.data;
  if (expense.nextDate < today) throw new AppError("Choose today or a future date for the next payment");
  await assertActiveAccount(userId, expense.accountId);
  if (expense.categoryId) {
    const category = await prisma.category.findFirst({ where: { userId, id: expense.categoryId, kind: "EXPENSE" }, select: { id: true } });
    if (!category) throw new AppError("Choose one of your expense categories");
  }
  return prisma.recurringExpense.create({
    data: {
      userId,
      accountId: expense.accountId,
      categoryId: expense.categoryId ?? null,
      name: expense.name,
      amount: D(expense.amount),
      frequency: expense.frequency,
      nextDate: toDbDate(expense.nextDate),
    },
    select: { id: true },
  });
}

export async function setRecurringExpenseActive(userId: string, id: string, active: boolean) {
  const result = await prisma.recurringExpense.updateMany({ where: { userId, id }, data: { active } });
  if (!result.count) throw new AppError("Recurring expense not found", "NOT_FOUND");
}

export async function deleteRecurringExpense(userId: string, id: string) {
  const result = await prisma.recurringExpense.deleteMany({ where: { userId, id } });
  if (!result.count) throw new AppError("Recurring expense not found", "NOT_FOUND");
}
