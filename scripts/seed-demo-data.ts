import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const email = "kazinazrulislam@gmail.com";
const DEMO_PREFIX = "[Finora Demo]";
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing. Set it in your local .env file.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const date = (value: string) => new Date(`${value}T00:00:00.000Z`);
const money = (value: number) => value.toFixed(2);

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    select: { id: true, email: true, currency: true },
  });

  if (!user) {
    throw new Error(`No Finora user found for ${email}. No data was inserted.`);
  }

  // Safe rerun: if this demo batch already exists, stop rather than duplicate it.
  const existingDemo = await prisma.transaction.count({
    where: { userId: user.id, description: { startsWith: DEMO_PREFIX } },
  });
  if (existingDemo > 0) {
    console.log(`Demo data already exists (${existingDemo} transactions). Nothing changed.`);
    return;
  }

  const result = await prisma.$transaction(async (tx) => {
    const accountSpecs = [
      { name: "Cash Wallet", type: "CASH" as const, openingBalance: "6500.00" },
      { name: "Bank Account", type: "BANK" as const, openingBalance: "18500.00" },
      { name: "bKash", type: "MOBILE_WALLET" as const, openingBalance: "3200.00" },
      { name: "Credit Card", type: "CARD" as const, openingBalance: "0.00" },
    ];

    const accounts: Record<string, string> = {};
    for (const spec of accountSpecs) {
      const account = await tx.account.upsert({
        where: { userId_name: { userId: user.id, name: spec.name } },
        create: {
          userId: user.id,
          name: spec.name,
          type: spec.type,
          openingBalance: spec.openingBalance,
          balance: spec.openingBalance,
        },
        update: {},
        select: { id: true },
      });
      accounts[spec.name] = account.id;
    }

    const categorySpecs = [
      ["Salary", "INCOME", "#16a34a"],
      ["Freelance", "INCOME", "#0d9488"],
      ["Food & Dining", "EXPENSE", "#f97316"],
      ["Groceries", "EXPENSE", "#84cc16"],
      ["Transport", "EXPENSE", "#3b82f6"],
      ["Shopping", "EXPENSE", "#a855f7"],
      ["Bills & Utilities", "EXPENSE", "#eab308"],
      ["Rent", "EXPENSE", "#64748b"],
      ["Health", "EXPENSE", "#ec4899"],
      ["Entertainment", "EXPENSE", "#06b6d4"],
      ["Personal Care", "EXPENSE", "#d946ef"],
      ["Family", "EXPENSE", "#f43f5e"],
    ] as const;

    const categories: Record<string, string> = {};
    for (const [name, kind, color] of categorySpecs) {
      const category = await tx.category.upsert({
        where: { userId_kind_name: { userId: user.id, kind, name } },
        create: { userId: user.id, name, kind, color },
        update: {},
        select: { id: true },
      });
      categories[name] = category.id;
    }

    type TxSeed = {
      type: "INCOME" | "EXPENSE";
      amount: number;
      description: string;
      category: string;
      account: string;
      day: string;
    };

    const rows: TxSeed[] = [];
    const months = [
      { month: "2026-08", salary: 40000, food: 5200, grocery: 4600, transport: 2100, shopping: 2800, bills: 2400, rent: 9000, misc: 1700 },
      { month: "2026-09", salary: 40000, food: 5700, grocery: 4300, transport: 2300, shopping: 1900, bills: 2600, rent: 9000, misc: 2200 },
      { month: "2026-10", salary: 40000, food: 4900, grocery: 5100, transport: 2000, shopping: 3400, bills: 2350, rent: 9000, misc: 1800 },
      { month: "2026-11", salary: 40000, food: 6100, grocery: 4700, transport: 2450, shopping: 2600, bills: 2700, rent: 9000, misc: 2500 },
      { month: "2026-12", salary: 40000, food: 2500, grocery: 2100, transport: 1100, shopping: 900, bills: 1250, rent: 9000, misc: 700 },
    ];

    const expenseItems = [
      { key: "food", category: "Food & Dining", account: "bKash", description: "Lunch, snacks and coffee" },
      { key: "grocery", category: "Groceries", account: "Cash Wallet", description: "Weekly grocery shopping" },
      { key: "transport", category: "Transport", account: "bKash", description: "Ride share and local transport" },
      { key: "shopping", category: "Shopping", account: "Bank Account", description: "Clothing and household items" },
      { key: "bills", category: "Bills & Utilities", account: "Bank Account", description: "Internet, mobile and utility bills" },
      { key: "rent", category: "Rent", account: "Bank Account", description: "Monthly house rent" },
      { key: "misc", category: "Personal Care", account: "Cash Wallet", description: "Personal care and daily essentials" },
    ] as const;

    for (const m of months) {
      rows.push({
        type: "INCOME",
        amount: m.salary,
        description: `${DEMO_PREFIX} Monthly salary`,
        category: "Salary",
        account: "Bank Account",
        day: `${m.month}-01`,
      });

      // Small secondary income on selected months for a realistic varied history.
      if (["2026-09", "2026-11"].includes(m.month)) {
        rows.push({
          type: "INCOME",
          amount: 3500,
          description: `${DEMO_PREFIX} Small freelance payment`,
          category: "Freelance",
          account: "Bank Account",
          day: `${m.month}-18`,
        });
      }

      for (const item of expenseItems) {
        const amount = m[item.key];
        const day = item.key === "rent" ? "05" : item.key === "bills" ? "12" : item.key === "food" ? "08" : item.key === "grocery" ? "10" : item.key === "transport" ? "15" : item.key === "shopping" ? "21" : "25";
        if (m.month === "2026-12" && Number(day) > 13) continue;
        rows.push({
          type: "EXPENSE",
          amount,
          description: `${DEMO_PREFIX} ${item.description}`,
          category: item.category,
          account: item.account,
          day: `${m.month}-${day}`,
        });
      }
    }

    // Add a few smaller day-to-day entries so the history isn't only monthly totals.
    const extraRows: TxSeed[] = [
      { type: "EXPENSE", amount: 180, description: "Tea and snacks", category: "Food & Dining", account: "Cash Wallet", day: "2026-08-14" },
      { type: "EXPENSE", amount: 320, description: "CNG fare", category: "Transport", account: "Cash Wallet", day: "2026-08-22" },
      { type: "EXPENSE", amount: 650, description: "Dinner with friends", category: "Food & Dining", account: "bKash", day: "2026-09-24" },
      { type: "EXPENSE", amount: 450, description: "Pharmacy and toiletries", category: "Health", account: "Cash Wallet", day: "2026-10-16" },
      { type: "EXPENSE", amount: 900, description: "Family contribution", category: "Family", account: "Bank Account", day: "2026-11-20" },
      { type: "EXPENSE", amount: 550, description: "Movie and refreshments", category: "Entertainment", account: "bKash", day: "2026-11-27" },
      { type: "EXPENSE", amount: 280, description: "Mobile recharge", category: "Bills & Utilities", account: "bKash", day: "2026-12-06" },
    ];
    rows.push(...extraRows.map((r) => ({ ...r, description: `${DEMO_PREFIX} ${r.description}` })));

    const deltas = new Map<string, number>();
    for (const row of rows) {
      const accountId = accounts[row.account];
      const categoryId = categories[row.category];
      await tx.transaction.create({
        data: {
          userId: user.id,
          type: row.type,
          amount: money(row.amount),
          description: row.description,
          categoryId,
          accountId,
          date: date(row.day),
        },
      });
      const signed = row.type === "INCOME" ? row.amount : -row.amount;
      deltas.set(accountId, (deltas.get(accountId) ?? 0) + signed);
    }

    for (const [accountId, delta] of deltas) {
      if (delta !== 0) {
        await tx.account.update({
          where: { id: accountId },
          data: { balance: { increment: money(delta) } },
        });
      }
    }

    const budgetSpecs = [
      ["Food & Dining", 6000],
      ["Groceries", 5000],
      ["Transport", 2500],
      ["Shopping", 3000],
      ["Bills & Utilities", 3000],
      ["Personal Care", 2000],
    ] as const;

    for (const month of ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]) {
      for (const [categoryName, amount] of budgetSpecs) {
        await tx.monthlyBudget.upsert({
          where: {
            userId_month_categoryId: {
              userId: user.id,
              month,
              categoryId: categories[categoryName],
            },
          },
          create: {
            userId: user.id,
            month,
            categoryId: categories[categoryName],
            amount: money(amount),
          },
          update: {},
        });
      }
    }

    const goal = await tx.savingsGoal.findFirst({
      where: { userId: user.id, name: "Emergency Fund (Demo)" },
      select: { id: true },
    });
    if (!goal) {
      await tx.savingsGoal.create({
        data: {
          userId: user.id,
          accountId: accounts["Bank Account"],
          name: "Emergency Fund (Demo)",
          targetAmount: "100000.00",
          deadline: date("2027-06-30"),
        },
      });
    }

    const recurringSpecs = [
      { name: "Monthly Rent (Demo)", amount: "9000.00", categoryId: categories["Rent"], accountId: accounts["Bank Account"], nextDate: "2027-01-05" },
      { name: "Internet & Mobile (Demo)", amount: "1800.00", categoryId: categories["Bills & Utilities"], accountId: accounts["Bank Account"], nextDate: "2026-12-20" },
    ];
    for (const item of recurringSpecs) {
      const found = await tx.recurringExpense.findFirst({
        where: { userId: user.id, name: item.name },
        select: { id: true },
      });
      if (!found) {
        await tx.recurringExpense.create({
          data: {
            userId: user.id,
            name: item.name,
            amount: item.amount,
            frequency: "MONTHLY",
            accountId: item.accountId,
            categoryId: item.categoryId,
            nextDate: date(item.nextDate),
          },
        });
      }
    }

    return { transactionCount: rows.length, accountCount: accountSpecs.length, categoryCount: categorySpecs.length };
  }, { maxWait: 10_000, timeout: 60_000 });

  console.log("Finora demo data inserted successfully.");
  console.log(`User: ${user.email}`);
  console.log(`Transactions: ${result.transactionCount}`);
  console.log(`Accounts: ${result.accountCount}`);
  console.log(`Categories: ${result.categoryCount}`);
  console.log("Date range: 2026-08-01 to 2026-12-13");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
