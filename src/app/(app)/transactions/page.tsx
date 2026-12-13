import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { TransactionFilters } from "@/components/transactions/filters";
import { TransactionList } from "@/components/transactions/transaction-list";
import { requireUser } from "@/server/auth/session";
import { listAccounts } from "@/server/services/accounts";
import { listCategories } from "@/server/services/categories";
import { listTransactions, serializeTransaction, type TransactionFilters as F } from "@/server/services/transactions";
import { todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Activity" };

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const filters: F = {
    q: sp.q?.slice(0, 80) || undefined,
    type: sp.type === "EXPENSE" || sp.type === "INCOME" || sp.type === "TRANSFER" ? sp.type : undefined,
    accountId: sp.account || undefined,
    categoryId: sp.category || undefined,
  };
  const [accounts, categories, page] = await Promise.all([
    listAccounts(user.id, { includeArchived: true }),
    listCategories(user.id),
    listTransactions(user.id, filters),
  ]);
  const filtered = Boolean(filters.q || filters.type || filters.accountId || filters.categoryId);
  return (
    <>
      <PageHeader title="Activity" subtitle="Tap any transaction to edit or delete it." />
      <TransactionFilters accounts={accounts} categories={categories} />
      <TransactionList
        initial={page.items.map(serializeTransaction)}
        nextCursor={page.nextCursor}
        filters={filters}
        accounts={accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name }))}
        categories={categories}
        currency={user.currency}
        today={todayIn(user.timezone)}
        emptyHint={!filtered}
      />
    </>
  );
}
