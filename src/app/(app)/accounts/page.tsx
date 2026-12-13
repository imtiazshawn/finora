import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { AccountsView } from "@/components/accounts/accounts-view";
import { requireUser } from "@/server/auth/session";
import { listAccounts, totalBalance } from "@/server/services/accounts";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const user = await requireUser();
  const accounts = await listAccounts(user.id, { includeArchived: true });
  const total = totalBalance(accounts.filter((a) => !a.archived));
  return (
    <>
      <PageHeader title="Accounts" subtitle="Every balance, always in sync with your transactions." />
      <AccountsView accounts={accounts} total={total} currency={user.currency} />
    </>
  );
}
