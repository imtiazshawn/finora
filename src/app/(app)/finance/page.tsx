import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bot, ChartNoAxesCombined, CircleDollarSign, CreditCard, Lightbulb, Repeat2, Target, WalletCards } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/misc";
import { requireUser } from "@/server/auth/session";
import { translate } from "@/lib/i18n";

export const metadata: Metadata = { title: "Financial tools" };

const tools = [
  { href: "/finance/assistant", title: "AI assistant", description: "Ask about your accounts, spending, goals, and cash flow.", icon: Bot, accent: "bg-primary/10 text-primary" },
  { href: "/finance/insights", title: "Financial insights", description: "See unusual expenses, trends, and budget alerts.", icon: Lightbulb, accent: "bg-warning/10 text-warning" },
  { href: "/finance/budgets", title: "Monthly budgets", description: "Set category limits using your real spending history.", icon: WalletCards, accent: "bg-success-soft text-success" },
  { href: "/finance/predictions", title: "Cash flow", description: "Estimate month-end and account balances from your history.", icon: ChartNoAxesCombined, accent: "bg-primary/10 text-primary" },
  { href: "/finance/goals", title: "Savings goals", description: "Track account-backed goals and monthly saving pace.", icon: Target, accent: "bg-success-soft text-success" },
  { href: "/finance/simulator", title: "What-if simulator", description: "Explore the impact of a purchase, EMI, or income change.", icon: CircleDollarSign, accent: "bg-warning/10 text-warning" },
  { href: "/finance/debts", title: "Debts & EMI", description: "Track outstanding balances and record repayments.", icon: CreditCard, accent: "bg-danger-soft text-danger" },
  { href: "/finance/recurring", title: "Recurring expenses", description: "Review detected patterns and manage confirmed payments.", icon: Repeat2, accent: "bg-muted text-muted-foreground" },
];

export default async function FinanceHomePage() {
  const user = await requireUser();
  const language = user.language === "bn" ? "bn" : "en";
  const t = (text: string) => translate(text, language);
  return (
    <div>
      <PageHeader title="Financial toolkit" subtitle="Planning tools grounded in your own accounts and transaction history." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tools.map(({ href, title, description, icon: Icon, accent }) => (
          <Link key={href} href={href} className="group">
            <Card className="flex h-full items-start gap-4 p-4 transition-colors hover:border-primary/40 hover:bg-muted/40">
              <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${accent}`}><Icon className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                  {t(title)}<ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{t(description)}</span>
              </span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
