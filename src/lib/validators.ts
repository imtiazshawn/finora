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
