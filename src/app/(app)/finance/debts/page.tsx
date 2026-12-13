import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { DebtManager } from "@/components/finance/debt-manager";
import { requireUser } from "@/server/auth/session";
import { todayIn } from "@/lib/dates";
import { listAccounts } from "@/server/services/accounts";
import { getDebtPlan } from "@/server/services/finance-queries";

export const metadata: Metadata = { title: "Debts and EMI" };

export default async function DebtsPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);
  const [accounts, plan] = await Promise.all([
    listAccounts(user.id),
    getDebtPlan(user.id, today),
  ]);
  return (
    <div>
      <PageHeader title="Debts &amp; EMI" subtitle="Track outstanding principal, installment dates, and repayments against your account ledger." />
      <DebtManager
        plan={plan}
        accounts={accounts.map(({ id, name }) => ({ id, name }))}
        today={today}
        currency={user.currency}
      />
    </div>
  );
}
