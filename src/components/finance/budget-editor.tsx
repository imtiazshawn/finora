"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Save } from "lucide-react";
import { saveMonthlyBudgetsAction } from "@/app/(app)/finance/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Input } from "@/components/ui/input";
import { formatMoney, parseMoneyInput } from "@/lib/money";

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
        setError("Enter at least one positive category budget.");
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
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Average monthly income · last 3 full months</p>
          <p className="mt-1 text-lg font-semibold">{formatMoney(averageMonthlyIncome, currency)}</p>
        </div>
        <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
          {hasHistory
            ? "Suggestions use category spending history and are scaled down if historical expenses exceed recorded income. Review every amount before saving."
            : "There isn't enough history for personalized suggestions yet. You can still enter your own limits."}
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
                    Spent {formatMoney(category.spent, currency)}
                    {category.historicalAverage !== "0.00" && <> · Avg {formatMoney(category.historicalAverage, currency)}</>}
                  </p>
                  {progress && (
                    <div className="mt-2">
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${category.name} budget used`} aria-valuenow={Math.min(100, Math.max(0, progress.usedPercent))} aria-valuemin={0} aria-valuemax={100}>
                        <div className={`h-full rounded-full ${progress.overBudget ? "bg-danger" : "bg-primary"}`} style={{ width: `${Math.min(100, Math.max(0, progress.usedPercent))}%` }} />
                      </div>
                      <p className={`mt-1 text-xs ${progress.overBudget ? "text-danger" : "text-muted-foreground"}`}>
                        {progress.overBudget ? `Over by ${formatMoney(progress.remaining.replace("-", ""), currency)}` : `${formatMoney(progress.remaining, currency)} remaining`}
                      </p>
                    </div>
                  )}
                  {!category.amount && category.suggestedAmount !== "0.00" && (
                    <button type="button" className="mt-1 text-xs font-medium text-primary hover:underline" onClick={() => { setReviewed(false); setValues((current) => ({ ...current, [category.id]: category.suggestedAmount })); }}>
                      Use suggested {formatMoney(category.suggestedAmount, currency)}
                    </button>
                  )}
                </div>
                <label className="text-xs font-medium text-muted-foreground">
                  Monthly limit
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
          {categories.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Add an expense category before creating budgets.</p>}
        </div>
      </Card>

      {error && <p className="rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">{error}</p>}
      {saved && <p className="flex items-center gap-2 text-sm text-success" role="status"><Check className="size-4" /> Budget saved for {month}.</p>}
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} className="mt-0.5 accent-primary" />
          I reviewed these limits and confirm saving them for {month}.
        </label>
        <Button onClick={save} loading={pending} disabled={!categories.length || !reviewed}><Save className="size-4" /> Save monthly budgets</Button>
      </div>
    </div>
  );
}
