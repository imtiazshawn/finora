import type { Metadata } from "next";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AddExpense } from "@/components/voice/add-expense";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { requireUser } from "@/server/auth/session";
import { listAccounts } from "@/server/services/accounts";
import { listCategories } from "@/server/services/categories";
import { todayIn } from "@/lib/dates";
import { translate } from "@/lib/i18n";

export const metadata: Metadata = { title: "Add" };

export default async function AddPage() {
  const user = await requireUser();
  const t = (text: string) => translate(text, user.language === "bn" ? "bn" : "en");
  const [accounts, categories] = await Promise.all([listAccounts(user.id), listCategories(user.id)]);

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t("Add")} subtitle={t("Describe it naturally — you confirm before anything is saved.")} />
      {accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Wallet className="size-5" />}
            title={t("Create an account first")}
            body={t("Transactions are saved against an account like Cash or bKash, so I need at least one to match what you say.")}
            action={<Button asChild><Link href="/accounts">{t("Add an account")}</Link></Button>}
          />
        </Card>
      ) : (
        <AddExpense
          accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
          categories={categories}
          today={todayIn(user.timezone)}
        />
      )}
    </div>
  );
}
