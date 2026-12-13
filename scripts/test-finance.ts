/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "node:assert/strict";
import Module from "node:module";

const originalLoad = (Module as any)._load;
(Module as any)._load = function (request: string, ...rest: any[]) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...rest);
};

async function main() {
  const calculations = await import("../src/server/services/finance-calculations");
  const { debtSchema, monthlyBudgetSchema } = await import("../src/lib/validators");

  const forecast = calculations.calculateMonthForecast({
    currentBalance: "1000.10",
    history: [
      { income: "100.10", expense: "50.05" },
      { income: "50.10", expense: "25.05" },
    ],
    daysRemaining: 15,
    daysInMonth: 30,
    observedMonths: 2,
    scheduledExpensesRemaining: "10.10",
  });
  assert.equal(forecast.averageMonthlyIncome, "75.10");
  assert.equal(forecast.averageMonthlyExpenses, "37.55");
  assert.equal(forecast.projectedIncomeRemaining, "37.55");
  assert.equal(forecast.projectedExpensesRemaining, "28.88");
  assert.equal(forecast.projectedMonthEndBalance, "1008.78");
  assert.equal(forecast.historyMonths, 2);

  const noHistory = calculations.calculateMonthForecast({
    currentBalance: "25.00",
    history: [],
    daysRemaining: 0,
    daysInMonth: 30,
  });
  assert.equal(noHistory.projectedMonthEndBalance, "25.00");
  assert.equal(noHistory.hasHistory, false);

  const goal = calculations.calculateGoalProgress("1000.00", "125.55", 3);
  assert.equal(goal.remainingAmount, "874.45");
  assert.equal(goal.requiredMonthly, "291.48");
  assert.equal(goal.progressPercent, 12.6);

  const budget = calculations.calculateBudgetProgress("100.00", "125.50");
  assert.equal(budget.remaining, "-25.50");
  assert.equal(budget.overBudget, true);

  const debt = calculations.calculateDebtProgress("1000.00", "650.00");
  assert.equal(debt.paidAmount, "350.00");
  assert.equal(debt.progressPercent, 35);

  assert.deepEqual(
    calculations.simulateCashFlow({
      forecastBalance: "100.10",
      averageMonthlyNet: "20.00",
      kind: "monthly-expense",
      amount: "5.25",
      months: 3,
    }),
    { baselineBalance: "140.10", scenarioImpact: "-15.75", projectedBalance: "124.35" },
  );
  assert.deepEqual(
    calculations.simulateCashFlow({
      forecastBalance: "100.10",
      averageMonthlyNet: "20.00",
      kind: "purchase",
      amount: "20.25",
      months: 1,
    }),
    { baselineBalance: "100.10", scenarioImpact: "-20.25", projectedBalance: "79.85" },
  );
  assert.deepEqual(
    calculations.simulateCashFlow({
      forecastBalance: "100.10",
      averageMonthlyNet: "20.00",
      kind: "salary-change",
      amount: "10.00",
      direction: "decrease",
      months: 3,
    }),
    { baselineBalance: "140.10", scenarioImpact: "-30.00", projectedBalance: "110.10" },
  );
  assert.deepEqual(
    calculations.simulateCashFlow({
      forecastBalance: "100.10",
      averageMonthlyNet: "20.00",
      kind: "emi",
      amount: "5.00",
      months: 3,
    }),
    { baselineBalance: "140.10", scenarioImpact: "-15.00", projectedBalance: "125.10" },
  );

  const debtInput = {
    name: "Loan",
    lender: "Bank",
    accountId: "account-1",
    originalAmount: "10000000000.00",
    outstandingAmount: "9999999999.99",
    monthlyPayment: "",
    startDate: "2026-01-01",
  };
  assert.equal(debtSchema.safeParse(debtInput).success, true);
  assert.equal(debtSchema.safeParse({ ...debtInput, outstandingAmount: "10000000000.01" }).success, false);
  assert.equal(monthlyBudgetSchema.safeParse({
    month: "2026-12",
    entries: [{ categoryId: "food", amount: "100.00" }, { categoryId: "food", amount: "50.00" }],
  }).success, false);
  assert.equal(monthlyBudgetSchema.safeParse({ month: "2026-12", entries: [{ categoryId: "food", amount: "100.00" }] }).success, true);

  console.log("✔ financial calculation and validation tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
