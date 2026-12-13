import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { FinanceProjectionChart } from "@/components/finance/finance-projection-chart";
import { requireUser } from "@/server/auth/session";
import { todayIn } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getCashFlowForecast } from "@/server/services/finance-queries";

export const metadata: Metadata = { title: "Cash flow prediction" };

export default async function CashFlowPredictionPage() {
  const user = await requireUser();
  const forecast = await getCashFlowForecast(user.id, todayIn(user.timezone));
  const confidence = {
    good: "Based on transaction history in all three previous full months.",
    limited: "Based on limited history. Treat this as a rough estimate.",
    none: "There isn't enough history for a reliable estimate yet.",
  }[forecast.confidence];

  return (
    <div>
      <PageHeader title="Cash flow forecast" subtitle="A transparent estimate from your recent transaction history and confirmed recurring schedules." />
      <Card className="mb-4 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><TrendingUp className="size-5" /></span>
          <div>
            <p className="text-sm font-semibold">Estimate confidence: {forecast.confidence}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{confidence} The estimate is not a guarantee and does not include unrecorded income or expenses.</p>
          </div>
        </div>
      </Card>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Current active-account balance</p><p className="num mt-1 text-xl font-semibold">{formatMoney(forecast.currentBalance, user.currency)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Estimated month-end balance</p><p className="num mt-1 text-xl font-semibold">{formatMoney(forecast.projectedMonthEndBalance, user.currency)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Expected remaining income</p><p className="num mt-1 text-xl font-semibold text-success">{formatMoney(forecast.projectedIncomeRemaining, user.currency)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Expected remaining expenses</p><p className="num mt-1 text-xl font-semibold text-danger">{formatMoney(forecast.projectedExpensesRemaining, user.currency)}</p></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-semibold">Balance trajectory</h2>
          <FinanceProjectionChart
            currency={user.currency}
            values={[
              { label: "Current", balance: forecast.currentBalance },
              { label: "Month end", balance: forecast.projectedMonthEndBalance },
            ]}
          />
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div><h2 className="text-sm font-semibold">Confirmed upcoming expenses</h2><p className="mt-1 text-xs text-muted-foreground">Due after today this month</p></div>
            <CalendarClock className="size-5 text-muted-foreground" />
          </div>
          {forecast.scheduled.length === 0 ? (
            <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">No confirmed recurring expenses are due later this month.</p>
          ) : (
            <ul className="divide-y divide-border">
              {forecast.scheduled.map((expense) => (
                <li key={expense.id} className="flex justify-between gap-3 py-3 text-sm">
                  <span className="min-w-0"><span className="block truncate font-medium">{expense.name}</span><span className="text-xs text-muted-foreground">{expense.date} · {expense.accountName}</span></span>
                  <span className="num shrink-0 font-semibold">{formatMoney(expense.amount, user.currency)}</span>
                </li>
              ))}
            </ul>
          )}
          <Button asChild variant="ghost" size="sm" className="mt-2"><Link href="/finance/recurring">Manage schedules <ArrowRight className="size-4" /></Link></Button>
        </Card>
      </div>

      <Card className="mt-4 p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-semibold">By account</h2>
        <div className="divide-y divide-border">
          {forecast.accountForecasts.map((account) => (
            <div key={account.id} className="grid grid-cols-2 gap-3 py-3 sm:grid-cols-[1fr_1fr_1fr]">
              <p className="col-span-2 truncate text-sm font-medium sm:col-span-1">{account.name}</p>
              <p className="text-xs text-muted-foreground">Now <strong className="num ml-1 text-sm text-foreground">{formatMoney(account.currentBalance, user.currency)}</strong></p>
              <p className="text-xs text-muted-foreground">Month end <strong className="num ml-1 text-sm text-foreground">{formatMoney(account.projectedMonthEndBalance, user.currency)}</strong></p>
            </div>
          ))}
          {forecast.accountForecasts.length === 0 && <p className="py-3 text-sm text-muted-foreground">Add an account to see per-account estimates.</p>}
        </div>
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Method: average monthly income and non-recurring expenses from the previous three complete months, prorated to the remaining days. Confirmed recurring items are projected separately to avoid double counting where their descriptions match historical transactions.
      </p>
    </div>
  );
}
