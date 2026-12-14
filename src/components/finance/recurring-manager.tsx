"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Pause, Play, Repeat2, Trash2 } from "lucide-react";
import {
  createRecurringExpenseAction,
  deleteRecurringExpenseAction,
  setRecurringExpenseActiveAction,
} from "@/app/(app)/finance/actions";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { useLocale } from "@/components/locale-provider";

type Candidate = {
  key: string;
  name: string;
  amount: string;
  frequency: "WEEKLY" | "MONTHLY" | "YEARLY";
  nextDate: string;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  categoryName: string | null;
  occurrences: number;
  alreadyManaged: boolean;
};
type Recurring = {
  id: string;
  name: string;
  amount: string;
  frequency: "WEEKLY" | "MONTHLY" | "YEARLY";
  nextDate: string;
  active: boolean;
  account: { id: string; name: string };
  category: { id: string; name: string; color: string } | null;
};

const frequencyLabel = (frequency: Candidate["frequency"]) => ({
  WEEKLY: "weekly",
  MONTHLY: "monthly",
  YEARLY: "yearly",
}[frequency]);

export function RecurringManager({
  candidates,
  expenses,
  currency,
}: {
  candidates: Candidate[];
  expenses: Recurring[];
  currency: string;
}) {
  const router = useRouter();
  const { t, language } = useLocale();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm(candidate: Candidate) {
    setError(null);
    setPendingId(candidate.key);
    startTransition(async () => {
      const result = await createRecurringExpenseAction({
        name: candidate.name,
        amount: candidate.amount,
        frequency: candidate.frequency,
        nextDate: candidate.nextDate,
        accountId: candidate.accountId,
        categoryId: candidate.categoryId,
      });
      setPendingId(null);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  function toggle(expense: Recurring) {
    if (confirmId !== expense.id) {
      setConfirmId(expense.id);
      return;
    }
    setPendingId(expense.id);
    startTransition(async () => {
      const result = await setRecurringExpenseActiveAction(expense.id, !expense.active);
      setPendingId(null);
      if (!result.ok) setError(result.error);
      else {
        setConfirmId(null);
        router.refresh();
      }
    });
  }

  function remove(expense: Recurring) {
    const key = `delete:${expense.id}`;
    if (confirmId !== key) {
      setConfirmId(key);
      return;
    }
    setPendingId(expense.id);
    startTransition(async () => {
      const result = await deleteRecurringExpenseAction(expense.id);
      setPendingId(null);
      if (!result.ok) setError(result.error);
      else {
        setConfirmId(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      {candidates.length > 0 && (
        <section>
          <div className="mb-3">
            <h2 className="text-sm font-semibold">{t("Detected from your transactions")}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{t("Patterns need at least three similar payments with regular timing. Nothing is scheduled until you confirm it.")}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {candidates.map((candidate) => (
              <Card key={candidate.key} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{candidate.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {candidate.accountName}{candidate.categoryName ? ` · ${candidate.categoryName}` : ""}
                    </p>
                  </div>
                  <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{t(frequencyLabel(candidate.frequency))}</span>
                </div>
                <p className="num mt-4 text-xl font-semibold">{formatMoney(candidate.amount, currency)} <span className="text-sm font-normal text-muted-foreground">/ {t(frequencyLabel(candidate.frequency))}</span></p>
                <p className="mt-1 text-xs text-muted-foreground">{language === "bn" ? `${candidate.occurrences}টি অনুরূপ পেমেন্ট · পরবর্তী সম্ভাব্য ${candidate.nextDate}` : `${candidate.occurrences} similar payments · next expected ${candidate.nextDate}`}</p>
                {candidate.alreadyManaged ? (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-success"><Check className="size-3.5" /> {t("Already in your schedule")}</p>
                ) : (
                  <Button size="sm" className="mt-3" onClick={() => confirm(candidate)} loading={pending && pendingId === candidate.key}>
                    <Check className="size-4" /> {t("Confirm recurring expense")}
                  </Button>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-3">
          <h2 className="text-sm font-semibold">{t("Your recurring expenses")}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t("Schedules are reminders and forecast inputs; they do not automatically create transactions or move money.")}</p>
        </div>
        {expenses.length === 0 ? (
          <Card><EmptyState icon={<Repeat2 className="size-5" />} title={t("No schedules confirmed")} body={t("Confirm a detected pattern above. Schedules you add remain under your control.")} /></Card>
        ) : (
          <Card className="divide-y divide-border">
            {expenses.map((expense) => (
              <div key={expense.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className={`truncate text-sm font-medium ${!expense.active && "text-muted-foreground"}`}>{expense.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{expense.account.name}{expense.category ? ` · ${expense.category.name}` : ""} · {t("Next")} {expense.nextDate} · {t(frequencyLabel(expense.frequency))}</p>
                </div>
                <div className="flex items-center gap-2">
                  <p className="num mr-1 text-sm font-semibold">{formatMoney(expense.amount, currency)}</p>
                  <Button size="sm" variant="secondary" onClick={() => toggle(expense)} loading={pending && pendingId === expense.id}>
                    {expense.active ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                    {t(confirmId === expense.id ? "Confirm" : expense.active ? "Pause" : "Resume")}
                  </Button>
                  <button type="button" onClick={() => remove(expense)} className="rounded-lg p-2 text-muted-foreground hover:bg-danger-soft hover:text-danger" aria-label={confirmId === `delete:${expense.id}` ? (language === "bn" ? `${expense.name} সরানো নিশ্চিত করুন` : `Confirm removing ${expense.name}`) : (language === "bn" ? `${expense.name} সরান` : `Remove ${expense.name}`)}>
                    {confirmId === `delete:${expense.id}` ? <Check className="size-4" /> : <Trash2 className="size-4" />}
                  </button>
                </div>
                {confirmId === `delete:${expense.id}` && <p className="w-full text-right text-xs text-muted-foreground">{t("Press remove again to confirm.")}</p>}
              </div>
            ))}
          </Card>
        )}
      </section>
      {error && <p className="rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
