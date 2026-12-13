import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { FinanceSimulator } from "@/components/finance/finance-simulator";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "What-if simulator" };

export default async function FinancialSimulatorPage() {
  const user = await requireUser();
  return (
    <div>
      <PageHeader title="What-if simulator" subtitle="Explore a purchase, new expense, salary change, or EMI against your real cash-flow estimate." />
      <FinanceSimulator currency={user.currency} />
    </div>
  );
}
