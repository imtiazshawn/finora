import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";

export const MAX_AMOUNT = 100_000_000_000; // well inside Decimal(14,2)

/** Positive money. Accepts "1,250", "১২৫০", "12.5"; outputs canonical "12.50". */
export const positiveMoney = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const parsed = parseMoneyInput(v);
    if (parsed === null) {
      ctx.addIssue({ code: "custom", message: "Enter a valid amount" });
      return z.NEVER;
    }
    const n = Number(parsed);
    if (n <= 0) {
      ctx.addIssue({ code: "custom", message: "Amount must be greater than zero" });
      return z.NEVER;
    }
    if (n > MAX_AMOUNT) {
      ctx.addIssue({ code: "custom", message: "Amount is too large" });
      return z.NEVER;
    }
    return parsed;
  });

export const nonNegativeMoney = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const parsed = parseMoneyInput(v === "" ? "0" : v);
    if (parsed === null || Number(parsed) > MAX_AMOUNT) {
      ctx.addIssue({ code: "custom", message: "Enter a valid amount" });
      return z.NEVER;
    }
    return parsed;
  });

export const isoDate = z.iso.date();
export const languageSchema = z.enum(["en", "bn"]);

export const accountTypeSchema = z.enum(["CASH", "BANK", "MOBILE_WALLET", "CARD", "OTHER"]);
export const transactionTypeSchema = z.enum(["EXPENSE", "INCOME", "TRANSFER"]);

export const accountInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(40, "Max 40 characters"),
  type: accountTypeSchema,
  openingBalance: nonNegativeMoney.default("0.00"),
});
export type AccountInput = z.infer<typeof accountInputSchema>;

export const transactionInputSchema = z
  .object({
    type: transactionTypeSchema,
    amount: positiveMoney,
    description: z.string().trim().max(200).default(""),
    categoryId: z.string().min(1).nullable().optional(),
    accountId: z.string().min(1, "Choose an account"),
    toAccountId: z.string().min(1).nullable().optional(),
    date: isoDate,
  })
  .superRefine((v, ctx) => {
    if (v.type === "TRANSFER") {
      if (!v.toAccountId) ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Choose a destination account" });
      else if (v.toAccountId === v.accountId)
        ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Accounts must be different" });
    }
  })
  .transform((v) => ({
    ...v,
    categoryId: v.type === "TRANSFER" ? null : (v.categoryId ?? null),
    toAccountId: v.type === "TRANSFER" ? (v.toAccountId ?? null) : null,
  }));
export type TransactionInput = z.infer<typeof transactionInputSchema>;

export const batchSchema = z.object({
  idempotencyKey: z.string().min(8).max(100),
  transactions: z.array(z.unknown()).min(1, "Nothing to save").max(50, "Too many transactions at once"),
});

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  email: z.email("Enter a valid email").transform((e) => e.toLowerCase()),
  password: z.string().min(8, "At least 8 characters").max(100),
});

export const loginSchema = z.object({
  email: z.email("Enter a valid email").transform((e) => e.toLowerCase()),
  password: z.string().min(1, "Password is required"),
});

const budgetMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a valid month");
const compareMoney = (left: string, right: string) => {
  const [leftWhole, leftFraction = "00"] = left.split(".");
  const [rightWhole, rightFraction = "00"] = right.split(".");
  const a = leftWhole.replace(/^0+(?=\d)/, "");
  const b = rightWhole.replace(/^0+(?=\d)/, "");
  if (a.length !== b.length) return a.length - b.length;
  const wholeComparison = a.localeCompare(b);
  return wholeComparison || leftFraction.padEnd(2, "0").localeCompare(rightFraction.padEnd(2, "0"));
};

export const monthlyBudgetSchema = z.object({
  month: budgetMonth,
  entries: z.array(z.object({ categoryId: z.string().min(1), amount: positiveMoney })).min(1).max(50),
}).superRefine(({ entries }, ctx) => {
  const ids = new Set<string>();
  entries.forEach((entry, index) => {
    if (ids.has(entry.categoryId)) ctx.addIssue({ code: "custom", path: ["entries", index, "categoryId"], message: "Duplicate category" });
    ids.add(entry.categoryId);
  });
});

export const savingsGoalSchema = z.object({
  name: z.string().trim().min(1).max(80),
  targetAmount: positiveMoney,
  accountId: z.string().min(1),
  deadline: isoDate,
});

export const debtSchema = z.object({
  name: z.string().trim().min(1).max(80),
  lender: z.string().trim().min(1).max(80),
  accountId: z.string().min(1),
  originalAmount: positiveMoney,
  outstandingAmount: positiveMoney,
  monthlyPayment: z.union([positiveMoney, z.literal("")]).optional().transform((v) => v || null),
  dueDay: z.number().int().min(1).max(28).nullable().optional(),
  startDate: isoDate,
}).superRefine(({ originalAmount, outstandingAmount }, ctx) => {
  if (compareMoney(outstandingAmount, originalAmount) > 0) {
    ctx.addIssue({ code: "custom", path: ["outstandingAmount"], message: "Outstanding amount cannot exceed the original amount" });
  }
});

export const debtPaymentSchema = z.object({
  debtId: z.string().min(1),
  accountId: z.string().min(1),
  amount: positiveMoney,
  paidAt: isoDate,
});

export const recurringExpenseSchema = z.object({
  name: z.string().trim().min(1).max(100),
  amount: positiveMoney,
  frequency: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]),
  nextDate: isoDate,
  accountId: z.string().min(1),
  categoryId: z.string().min(1).nullable().optional(),
});

export const financeChatSchema = z.object({
  question: z.string().trim().min(2).max(1000),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(1000),
  })).max(8).default([]),
  responseLanguage: languageSchema.optional(),
});

export const financeSimulationSchema = z.object({
  kind: z.enum(["purchase", "monthly-expense", "salary-change", "emi"]),
  amount: positiveMoney,
  direction: z.enum(["increase", "decrease"]).optional(),
  months: z.number().int().min(1).max(360).default(1),
});
