import "server-only";
import { prisma } from "@/server/db/prisma";

export const DEFAULT_EXPENSE_CATEGORIES: { name: string; color: string }[] = [
  { name: "Food & Groceries", color: "#f97316" },
  { name: "Dining Out", color: "#ef4444" },
  { name: "Travel", color: "#0ea5e9" },
  { name: "Bills & Utilities", color: "#eab308" },
  { name: "Rent & Housing", color: "#8b5cf6" },
  { name: "Shopping", color: "#ec4899" },
  { name: "Health", color: "#10b981" },
  { name: "Education", color: "#6366f1" },
  { name: "Entertainment", color: "#14b8a6" },
  { name: "Mobile & Internet", color: "#3b82f6" },
  { name: "Family & Gifts", color: "#f43f5e" },
  { name: "Other", color: "#94a3b8" },
];

export const DEFAULT_INCOME_CATEGORIES: { name: string; color: string }[] = [
  { name: "Salary", color: "#10b981" },
  { name: "Business", color: "#0ea5e9" },
  { name: "Gift", color: "#f43f5e" },
  { name: "Other Income", color: "#94a3b8" },
];

export async function seedDefaultCategories(userId: string) {
  await prisma.category.createMany({
    data: [
      ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c, userId, kind: "EXPENSE" as const })),
      ...DEFAULT_INCOME_CATEGORIES.map((c) => ({ ...c, userId, kind: "INCOME" as const })),
    ],
    skipDuplicates: true,
  });
}

export async function listCategories(userId: string) {
  return prisma.category.findMany({
    where: { userId },
    orderBy: [{ kind: "asc" }, { name: "asc" }],
    select: { id: true, name: true, kind: true, color: true },
  });
}
export type CategoryDTO = Awaited<ReturnType<typeof listCategories>>[number];
