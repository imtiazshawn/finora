import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { RecurringManager } from "@/components/finance/recurring-manager";
import { requireUser } from "@/server/auth/session";
import { todayIn } from "@/lib/dates";
import { getRecurringExpenseCandidates, getRecurringExpensePlan } from "@/server/services/finance-queries";

export const metadata: Metadata = { title: "Recurring expenses" };

export default async function RecurringExpensesPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);
  const [candidates, expenses] = await Promise.all([
    getRecurringExpenseCandidates(user.id, today),
    getRecurringExpensePlan(user.id, today),
  ]);
  return (
    <div>
      <PageHeader title="Recurring expenses" subtitle="Review regular payment patterns, then choose which schedules to confirm." />
      <RecurringManager candidates={candidates} expenses={expenses} currency={user.currency} />
    </div>
  );
}
