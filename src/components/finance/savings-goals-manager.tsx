"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Target, Trash2 } from "lucide-react";
import { createSavingsGoalAction, deleteSavingsGoalAction } from "@/app/(app)/finance/actions";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { Input, Label, Select } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";
import { addDays } from "@/lib/dates";
import { useLocale } from "@/components/locale-provider";

type Account = { id: string; name: string };
type Goal = {
  id: string;
  name: string;
  targetAmount: string;
  currentAmount: string;
  remainingAmount: string;
  progressPercent: number;
  requiredMonthly: string;
  deadline: string;
  account: Account;
};

export function SavingsGoalsManager({ goals, accounts, today, currency }: { goals: Goal[]; accounts: Account[]; today: string; currency: string }) {
  const router = useRouter();
  const { t, language } = useLocale();
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [deadline, setDeadline] = useState("");
  const [review, setReview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const selectedAccount = accounts.find((account) => account.id === accountId);

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setReview(true);
  }

  function create() {
    startTransition(async () => {
      const result = await createSavingsGoalAction({ name, targetAmount, accountId, deadline });
      if (!result.ok) {
        setError(result.error);
        setReview(false);
        return;
      }
      setName("");
      setTargetAmount("");
      setDeadline("");
      setReview(false);
      router.refresh();
    });
  }

  function remove(id: string) {
    if (confirmDelete !== id) {
      setConfirmDelete(id);
      return;
    }
    startTransition(async () => {
      const result = await deleteSavingsGoalAction(id);
      if (!result.ok) setError(result.error);
      else {
        setConfirmDelete(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      {goals.length === 0 ? (
        <Card><EmptyState icon={<Target className="size-5" />} title={t("Start a savings goal")} body={t("Choose an account to track and your progress will follow its real balance.")} /></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {goals.map((goal) => (
            <Card key={goal.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{goal.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{goal.account.name} · {t("Due")} {goal.deadline}</p>
                </div>
                <button type="button" onClick={() => remove(goal.id)} className="rounded-lg p-2 text-muted-foreground hover:bg-danger-soft hover:text-danger" aria-label={confirmDelete === goal.id ? (language === "bn" ? `${goal.name} সরানো নিশ্চিত করুন` : `Confirm removing ${goal.name}`) : (language === "bn" ? `${goal.name} সরান` : `Remove ${goal.name}`)}>
                  {confirmDelete === goal.id ? <Check className="size-4" /> : <Trash2 className="size-4" />}
                </button>
              </div>
              <div className="mt-5 flex items-baseline justify-between gap-2">
                <p className="num text-xl font-semibold">{formatMoney(goal.currentAmount, currency)}</p>
                <p className="text-sm text-muted-foreground">{t("of")} {formatMoney(goal.targetAmount, currency)}</p>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${goal.name} progress`} aria-valuenow={goal.progressPercent} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-success transition-[width]" style={{ width: `${goal.progressPercent}%` }} />
              </div>
              <div className="mt-3 flex justify-between gap-3 text-xs text-muted-foreground">
                <span>{language === "bn" ? `${goal.progressPercent}% সম্পন্ন` : `${goal.progressPercent}% complete`}</span>
                <span>{language === "bn" ? `আরও ${formatMoney(goal.remainingAmount, currency)} বাকি` : `${formatMoney(goal.remainingAmount, currency)} to go`}</span>
              </div>
              <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-xs">
                {language === "bn"
                  ? <>সময়মতো লক্ষ্যে পৌঁছাতে মাসে প্রায় <strong>{formatMoney(goal.requiredMonthly, currency)}</strong> সঞ্চয় করুন।</>
                  : <>Save about <strong>{formatMoney(goal.requiredMonthly, currency)} / month</strong> to reach this goal on time.</>}
              </p>
              {confirmDelete === goal.id && <p className="mt-2 text-xs text-danger">{t("Press the remove button again to confirm.")}</p>}
            </Card>
          ))}
        </div>
      )}

      <Card className="p-4 sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold"><Plus className="size-4 text-primary" /> {t("New savings goal")}</h2>
        <form onSubmit={prepare} className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label htmlFor="goal-name">{t("Goal name")}</Label><Input id="goal-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder={t("Emergency fund, new laptop…")} required disabled={review} /></div>
          <div><Label htmlFor="goal-target">{t("Target amount")}</Label><Input id="goal-target" type="number" min="0.01" step="0.01" value={targetAmount} onChange={(event) => setTargetAmount(event.target.value)} required disabled={review} /></div>
          <div><Label htmlFor="goal-account">{t("Track balance in")}</Label><Select id="goal-account" value={accountId} onChange={(event) => setAccountId(event.target.value)} required disabled={!accounts.length || review}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</Select></div>
          <div><Label htmlFor="goal-deadline">{t("Deadline")}</Label><Input id="goal-deadline" type="date" min={addDays(today, 1)} value={deadline} onChange={(event) => setDeadline(event.target.value)} required disabled={review} /></div>
          {!review ? (
            <div className="flex items-end sm:justify-end"><Button type="submit" disabled={!accounts.length}><Target className="size-4" /> {t("Review goal")}</Button></div>
          ) : (
            <div className="flex items-end gap-2 sm:justify-end">
              <Button type="button" variant="secondary" onClick={() => setReview(false)}>{t("Edit")}</Button>
              <Button type="button" onClick={create} loading={pending}>{t("Confirm & create")}</Button>
            </div>
          )}
        </form>
        {review && <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">{language === "bn" ? <>এই লক্ষ্যটি <strong className="text-foreground">{selectedAccount?.name}</strong> অ্যাকাউন্টের বর্তমান ব্যালেন্স অনুসরণ করবে। এতে টাকা স্থানান্তর বা লেনদেন তৈরি হবে না।</> : <>This goal will track the current balance of <strong className="text-foreground">{selectedAccount?.name}</strong>. It will not move money or create a transaction.</>}</p>}
        {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
      </Card>
    </div>
  );
}
