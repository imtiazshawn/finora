"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { AppError } from "@/server/services/errors";
import { todayIn } from "@/lib/dates";
import { translate } from "@/lib/i18n";
import {
  debtPaymentSchema,
  financeChatSchema,
  financeSimulationSchema,
  recurringExpenseSchema,
  savingsGoalSchema,
  debtSchema,
  monthlyBudgetSchema,
} from "@/lib/validators";
import {
  createDebt,
  createRecurringExpense,
  createSavingsGoal,
  deleteDebt,
  deleteRecurringExpense,
  deleteSavingsGoal,
  recordDebtPayment,
  saveMonthlyBudgets,
  setDebtActive,
  setRecurringExpenseActive,
} from "@/server/services/finance-planning";
import { getCashFlowForecast } from "@/server/services/finance-queries";
import { simulateCashFlow } from "@/server/services/finance-calculations";
import { askFinancialAssistant } from "@/server/ai/finance-assistant";

export type FinanceActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string };

async function run<T>(fn: (userId: string, today: string) => Promise<T>): Promise<FinanceActionResult<T>> {
  const user = await requireUser();
  try {
    const data = await fn(user.id, todayIn(user.timezone));
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    return { ok: true, data } as FinanceActionResult<T>;
  } catch (error) {
    if (error instanceof AppError) return { ok: false, error: error.message };
    console.error("[finance action]", error);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function saveMonthlyBudgetsAction(input: unknown) {
  const parsed = monthlyBudgetSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid budget" };
  return run((userId) => saveMonthlyBudgets(userId, parsed.data));
}

export async function createSavingsGoalAction(input: unknown) {
  const parsed = savingsGoalSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid savings goal" };
  return run((userId, today) => createSavingsGoal(userId, parsed.data, today));
}

export async function deleteSavingsGoalAction(id: string) {
  return run(async (userId) => deleteSavingsGoal(userId, id));
}

export async function createDebtAction(input: unknown) {
  const parsed = debtSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid debt" };
  return run((userId, today) => createDebt(userId, parsed.data, today));
}

export async function setDebtActiveAction(id: string, active: boolean) {
  return run(async (userId) => setDebtActive(userId, id, active));
}

export async function deleteDebtAction(id: string) {
  return run(async (userId) => deleteDebt(userId, id));
}

export async function recordDebtPaymentAction(input: unknown) {
  const parsed = debtPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid payment" };
  return run((userId, today) => recordDebtPayment(userId, parsed.data, today));
}

export async function createRecurringExpenseAction(input: unknown) {
  const parsed = recurringExpenseSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid recurring expense" };
  return run((userId, today) => createRecurringExpense(userId, parsed.data, today));
}

export async function setRecurringExpenseActiveAction(id: string, active: boolean) {
  return run(async (userId) => setRecurringExpenseActive(userId, id, active));
}

export async function deleteRecurringExpenseAction(id: string) {
  return run(async (userId) => deleteRecurringExpense(userId, id));
}

export async function simulateFinanceScenarioAction(input: unknown) {
  const parsed = financeSimulationSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid scenario" };
  return run(async (userId, today) => {
    const forecast = await getCashFlowForecast(userId, today);
    return {
      ...simulateCashFlow({
        forecastBalance: forecast.projectedMonthEndBalance,
        averageMonthlyNet: forecast.averageMonthlyNet,
        ...parsed.data,
      }),
      forecast,
    };
  });
}

export async function askFinanceAssistantAction(input: unknown) {
  const user = await requireUser();
  if (!rateLimit(`finance-chat:${user.id}`, 12, 60_000)) {
    return { ok: false as const, error: user.language === "bn" ? "আবার প্রশ্ন করার আগে একটু অপেক্ষা করুন।" : "Please wait a moment before asking again." };
  }
  const parsed = financeChatSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: user.language === "bn" ? "একটি প্রশ্ন লিখুন" : parsed.error.issues[0]?.message ?? "Enter a question" };
  const responseLanguage = parsed.data.responseLanguage ?? (user.language === "bn" ? "bn" : "en");
  try {
    const result = await askFinancialAssistant({
      userId: user.id,
      today: todayIn(user.timezone),
      question: parsed.data.question,
      history: parsed.data.history,
      language: responseLanguage,
    });
    return { ok: true as const, ...result };
  } catch (error) {
    if (error instanceof AppError) return { ok: false as const, error: translate(error.message, responseLanguage) };
    console.error("[askFinanceAssistantAction]", error);
    return { ok: false as const, error: responseLanguage === "bn" ? "সহকারী উত্তর দিতে পারেনি। আবার চেষ্টা করুন।" : "The assistant couldn't respond. Please try again." };
  }
}
