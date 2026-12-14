import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BudgetEditor } from "@/components/finance/budget-editor";
import { requireUser } from "@/server/auth/session";
import { todayIn } from "@/lib/dates";
import { getMonthlyBudgetPlan } from "@/server/services/finance-queries";
import { translate } from "@/lib/i18n";

export const metadata: Metadata = { title: "Monthly budgets" };

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const user = await requireUser();
  const language = user.language === "bn" ? "bn" : "en";
  const tr = (value: string) => translate(value, language);
  const today = todayIn(user.timezone);
  const query = await searchParams;
  const requestedMonth = Array.isArray(query.month) ? query.month[0] : query.month;
  const month = requestedMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth) ? requestedMonth : today.slice(0, 7);
  const plan = await getMonthlyBudgetPlan(user.id, today, month);
  const title = new Intl.DateTimeFormat(language === "bn" ? "bn-BD" : "en", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${month}-01T00:00:00Z`));
  const subtitle = language === "bn"
    ? `${title} মাসের জন্য খাতভিত্তিক সীমা নির্ধারণ করুন। আপনার সাম্প্রতিক ইতিহাসের ভিত্তিতে পরামর্শ দেওয়া হয়েছে।`
    : `Set category limits for ${title}. Suggestions are based on your own recent history.`;
  const budgetMonthLabel = tr("Budget month");
  const viewMonthLabel = tr("View month");

  return (
    <div>
      <PageHeader title="Monthly budgets" subtitle={subtitle} />
      <form method="get" className="mb-4 flex items-end gap-2">
        <label className="max-w-48 flex-1 text-xs font-medium text-muted-foreground">
          {budgetMonthLabel}
          <Input type="month" name="month" defaultValue={month} className="mt-1" />
        </label>
        <Button type="submit" variant="secondary"><CalendarDays className="size-4" /> {viewMonthLabel}</Button>
      </form>
      <BudgetEditor
        key={month}
        month={month}
        currency={user.currency}
        averageMonthlyIncome={plan.averageMonthlyIncome}
        hasHistory={plan.hasHistory}
        categories={plan.categories}
      />
    </div>
  );
}
