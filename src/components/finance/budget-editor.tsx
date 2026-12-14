"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Save } from "lucide-react";
import { saveMonthlyBudgetsAction } from "@/app/(app)/finance/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Input } from "@/components/ui/input";
import { formatMoney, parseMoneyInput } from "@/lib/money";
import { useLocale } from "@/components/locale-provider";

type CategoryBudget = {
  id: string;
  name: string;
  color: string;
  amount: string;
  suggestedAmount: string;
  historicalAverage: string;
  spent: string;
  progress: { remaining: string; usedPercent: number; overBudget: boolean } | null;
};

export function BudgetEditor({
  month,
  currency,
  averageMonthlyIncome,
  hasHistory,
  categories,
}: {
  month: string;
  currency: string;
  averageMonthlyIncome: string;
  hasHistory: boolean;
  categories: CategoryBudget[];
}) {
  const { t, language } = useLocale();
  const router = useRouter();
  const [values, setValues] = useState(() => Object.fromEntries(categories.map((category) => [category.id, category.amount])));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const entries = categories.flatMap((category) => {
        const amount = parseMoneyInput(values[category.id] ?? "");
        return amount && amount !== "0.00" ? [{ categoryId: category.id, amount }] : [];
      });
      if (entries.length === 0) {
        setError(t("Enter at least one positive category budget."));
        return;
      }
      const result = await saveMonthlyBudgetsAction({ month, entries });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("Average monthly income · last 3 full months")}</p>
          <p className="mt-1 text-lg font-semibold">{formatMoney(averageMonthlyIncome, currency)}</p>
        </div>
        <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
          {hasHistory
            ? t("Suggestions use category spending history and are scaled down if historical expenses exceed recorded income. Review every amount before saving.")
            : t("There isn't enough history for personalized suggestions yet. You can still enter your own limits.")}
        </p>
      </Card>

      <Card className="overflow-hidden">
        <div className="divide-y divide-border">
          {categories.map((category) => {
            const progress = category.progress;
            return (
              <div key={category.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-center">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{category.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("Spent")} {formatMoney(category.spent, currency)}
                    {category.historicalAverage !== "0.00" && <> · {t("Avg")} {formatMoney(category.historicalAverage, currency)}</>}
                  </p>
                  {progress && (
                    <div className="mt-2">
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={language === "bn" ? `${category.name} বাজেটের ব্যবহার` : `${category.name} budget used`} aria-valuenow={Math.min(100, Math.max(0, progress.usedPercent))} aria-valuemin={0} aria-valuemax={100}>
                        <div className={`h-full rounded-full ${progress.overBudget ? "bg-danger" : "bg-primary"}`} style={{ width: `${Math.min(100, Math.max(0, progress.usedPercent))}%` }} />
                      </div>
                      <p className={`mt-1 text-xs ${progress.overBudget ? "text-danger" : "text-muted-foreground"}`}>
                        {progress.overBudget
                          ? language === "bn" ? `${formatMoney(progress.remaining.replace("-", ""), currency)} বাজেটের বেশি`
                            : `${t("Over by")} ${formatMoney(progress.remaining.replace("-", ""), currency)}`
                          : language === "bn" ? `${formatMoney(progress.remaining, currency)} বাকি`
                            : `${formatMoney(progress.remaining, currency)} ${t("remaining")}`}
                      </p>
                    </div>
                  )}
                  {!category.amount && category.suggestedAmount !== "0.00" && (
                    <button type="button" className="mt-1 text-xs font-medium text-primary hover:underline" onClick={() => { setReviewed(false); setValues((current) => ({ ...current, [category.id]: category.suggestedAmount })); }}>
                      {t("Use suggested")} {formatMoney(category.suggestedAmount, currency)}
                    </button>
                  )}
                </div>
                <label className="text-xs font-medium text-muted-foreground">
                  {t("Monthly limit")}
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={values[category.id] ?? ""}
                    onChange={(event) => { setReviewed(false); setValues((current) => ({ ...current, [category.id]: event.target.value })); }}
                    placeholder={category.suggestedAmount || "0.00"}
                    className="mt-1 num"
                    aria-label={`${category.name} monthly budget`}
                  />
                </label>
              </div>
            );
          })}
          {categories.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{t("Add an expense category before creating budgets.")}</p>}
        </div>
      </Card>

      {error && <p className="rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">{error}</p>}
      {saved && <p className="flex items-center gap-2 text-sm text-success" role="status"><Check className="size-4" /> {language === "bn" ? `${month} মাসের বাজেট সংরক্ষিত হয়েছে।` : `Budget saved for ${month}.`}</p>}
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} className="mt-0.5 accent-primary" />
          {language === "bn" ? `আমি এই সীমাগুলো পর্যালোচনা করেছি এবং ${month} মাসের জন্য সংরক্ষণে সম্মতি দিচ্ছি।` : `I reviewed these limits and confirm saving them for ${month}.`}
        </label>
        <Button onClick={save} loading={pending} disabled={!categories.length || !reviewed}><Save className="size-4" /> {t("Save monthly budgets")}</Button>
      </div>
    </div>
  );
}
