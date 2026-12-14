import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Info, Lightbulb, TrendingUp, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { InsightsCard } from "@/components/dashboard/insights-card";
import { requireUser } from "@/server/auth/session";
import { todayIn } from "@/lib/dates";
import { getProactiveFinancialInsights } from "@/server/services/finance-queries";
import { translate } from "@/lib/i18n";

export const metadata: Metadata = { title: "Financial insights" };

const toneStyle = {
  positive: { icon: TrendingUp, className: "bg-success-soft text-success" },
  warning: { icon: TriangleAlert, className: "bg-danger-soft text-danger" },
  neutral: { icon: Info, className: "bg-muted text-muted-foreground" },
} as const;

export default async function FinancialInsightsPage() {
  const user = await requireUser();
  const language = user.language === "bn" ? "bn" : "en";
  const tr = (value: string) => translate(value, language);
  const { insights, enoughData } = await getProactiveFinancialInsights(user.id, todayIn(user.timezone), language);
  return (
    <div>
      <PageHeader title="Financial insights" subtitle="Patterns are detected automatically from your recorded transactions and current budgets." />
      {insights.length === 0 ? (
        <Card className="mb-4">
          <EmptyState
            icon={<Lightbulb className="size-5" />}
            title={tr(enoughData ? "Nothing needs your attention" : "More history makes this useful")}
            body={tr(enoughData ? "No notable budget overruns or spending shifts were detected right now." : "Record more income and expenses to unlock meaningful trends. No example data is shown.")}
            action={<Button asChild variant="secondary"><Link href="/add">{tr("Add a transaction")} <ArrowRight className="size-4" /></Link></Button>}
          />
        </Card>
      ) : (
        <ul className="mb-4 grid gap-3 md:grid-cols-2">
          {insights.map((insight) => {
            const style = toneStyle[insight.tone];
            const Icon = style.icon;
            return (
              <li key={insight.id}>
                <Card className="flex h-full gap-3 p-4">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${style.className}`}><Icon className="size-4" /></span>
                  <div><p className="text-sm font-semibold">{insight.title}</p><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{insight.body}</p></div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <Card className="p-4 sm:p-5">
        <InsightsCard />
      </Card>
    </div>
  );
}
