import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bot, Mic, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { IncomeVsExpense, SpendingTrend } from "@/components/charts/charts";
import { PeriodPanel } from "@/components/dashboard/period-panel";
import { TransactionList } from "@/components/transactions/transaction-list";
import { requireUser } from "@/server/auth/session";
import { listAccounts, totalBalance } from "@/server/services/accounts";
import { listCategories } from "@/server/services/categories";
import { getDashboardAnalytics } from "@/server/services/analytics";
import { getProactiveFinancialInsights } from "@/server/services/finance-queries";
import { listTransactions, serializeTransaction } from "@/server/services/transactions";
import { formatDay, todayIn } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { translate } from "@/lib/i18n";
import type { Language } from "@/lib/i18n";

export const metadata: Metadata = { title: "Home" };

function AssistantShortcut({ language }: { language: Language }) {
  const tr = (value: string) => translate(value, language);
  return (
    <Link href="/finance/assistant" className="group mb-5 block">
      <Card className="flex items-center gap-3 border-primary/15 p-4 transition-colors hover:border-primary/40 hover:bg-muted/30 sm:gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Bot className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{tr("Ask your AI financial assistant")}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{tr("Get answers using your accounts and spending history.")}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
          <span className="hidden sm:inline">{tr("Start chat")}</span>
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Card>
    </Link>
  );
}

export default async function DashboardPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);
  const [accounts, categories, analytics, recent, financialInsights] = await Promise.all([
    listAccounts(user.id),
    listCategories(user.id),
    getDashboardAnalytics(user.id, today),
    listTransactions(user.id, { take: 6 }),
    getProactiveFinancialInsights(user.id, today, user.language === "bn" ? "bn" : "en"),
  ]);
  const total = totalBalance(accounts);
  const first = user.name.split(" ")[0];
  const language: Language = user.language === "bn" ? "bn" : "en";
  const tr = (value: string) => translate(value, language);

  if (accounts.length === 0) {
    return (
      <>
        <PageHeader title={`Welcome, ${first}`} subtitle={tr("Two minutes to get set up.")} />
        <Card>
          <EmptyState
            icon={<Wallet className="size-5" />}
            title={tr("Start with an account")}
            body={tr("Add where your money lives — Cash, bKash, a bank. Then you can just speak your expenses.")}
            action={<Button asChild size="lg"><Link href="/accounts">{tr("Add your first account")}</Link></Button>}
          />
        </Card>
        <AssistantShortcut language={language} />
      </>
    );
  }

  return (
    <>
      <PageHeader title={`Hi, ${first}`} subtitle={formatDay(today, { weekday: "long", day: "numeric", month: "long" })} />

      <Card className="mb-5 overflow-hidden animate-rise">
        <div className="relative bg-ink p-6 text-ink-foreground">
          <div className="absolute -right-10 -top-16 size-56 rounded-full bg-primary/40 blur-3xl" aria-hidden />
          <p className="relative text-xs font-medium uppercase tracking-wider opacity-60">{tr("Total balance")}</p>
          <p className="num relative mt-2 text-[2.6rem] font-semibold leading-none tracking-tight md:text-5xl">{formatMoney(total, user.currency)}</p>
          <ul className="relative -mx-1 mt-6 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {accounts.map((a) => (
              <li key={a.id} className="shrink-0 rounded-xl bg-white/10 px-3.5 py-2 backdrop-blur">
                <p className="text-[11px] opacity-60">{a.name}</p>
                <p className="num text-sm font-semibold">{formatMoney(a.balance, user.currency)}</p>
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <AssistantShortcut language={language} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 animate-rise"><PeriodPanel week={analytics.week} month={analytics.month} currency={user.currency} /></Card>
        <Card className="p-5 animate-rise"><SpendingTrend series={analytics.series} currency={user.currency} /></Card>
        <Card className="p-5 animate-rise"><IncomeVsExpense points={analytics.series.month} currency={user.currency} /></Card>
        <Card className="p-5 animate-rise">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold tracking-tight">{tr("Financial insights")}</h3>
            <Link href="/finance/insights" className="text-xs font-medium text-primary hover:underline">{tr("View all")}</Link>
          </div>
          {financialInsights.insights.length ? (
            <ul className="space-y-3">
              {financialInsights.insights.slice(0, 2).map((insight) => (
                <li key={insight.id} className="rounded-xl border border-border p-3">
                  <p className="text-sm font-medium">{insight.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{insight.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {tr(financialInsights.enoughData ? "No notable spending patterns detected right now." : "Record more income and expenses to unlock meaningful insights.")}
            </p>
          )}
        </Card>
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight">{tr("Recent activity")}</h2>
          <Link href="/transactions" className="text-sm text-muted-foreground hover:text-foreground">{tr("View all")}</Link>
        </div>
        {recent.items.length === 0 ? (
          <Card>
            <EmptyState icon={<Mic className="size-5" />} title={tr("No transactions yet")} body={tr("Tap the mic and say something like “৫০ টাকা রিকশা ভাড়া ক্যাশ দিয়ে”।")} action={<Button asChild><Link href="/add">{tr("Add your first")}</Link></Button>} />
          </Card>
        ) : (
          <TransactionList
            initial={recent.items.map(serializeTransaction)}
            nextCursor={null}
            accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
            categories={categories}
            currency={user.currency}
            today={today}
          />
        )}
      </section>
    </>
  );
}
