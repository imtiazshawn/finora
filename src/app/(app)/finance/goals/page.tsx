import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { SavingsGoalsManager } from "@/components/finance/savings-goals-manager";
import { requireUser } from "@/server/auth/session";
import { todayIn } from "@/lib/dates";
import { listAccounts } from "@/server/services/accounts";
import { getSavingsGoalPlan } from "@/server/services/finance-queries";

export const metadata: Metadata = { title: "Savings goals" };

export default async function SavingsGoalsPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);
  const [accounts, goals] = await Promise.all([
    listAccounts(user.id),
    getSavingsGoalPlan(user.id, today),
  ]);
  return (
    <div>
      <PageHeader title="Savings goals" subtitle="Progress is read from the real balance of the account you choose—no simulated contributions." />
      <SavingsGoalsManager
        goals={goals}
        accounts={accounts.map(({ id, name }) => ({ id, name }))}
        today={today}
        currency={user.currency}
      />
    </div>
  );
}
