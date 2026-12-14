"use client";

import { useState, useTransition, type FormEvent } from "react";
import { ArrowDownRight, ArrowUpRight, Calculator } from "lucide-react";
import { simulateFinanceScenarioAction } from "@/app/(app)/finance/actions";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { Input, Label, Select } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";
import { useLocale } from "@/components/locale-provider";

type Scenario = "purchase" | "monthly-expense" | "salary-change" | "emi";
type Result = {
  baselineBalance: string;
  scenarioImpact: string;
  projectedBalance: string;
  forecast: { confidence: "good" | "limited" | "none"; historyMonths: number };
};

const descriptions: Record<Scenario, string> = {
  purchase: "One-time purchase deducted from the estimated month-end balance.",
  "monthly-expense": "Recurring expense applied each month for the selected duration.",
  "salary-change": "Monthly income change applied for the selected duration.",
  emi: "Monthly installment applied for each month in the selected duration.",
};

export function FinanceSimulator({ currency }: { currency: string }) {
  const { t, language } = useLocale();
  const [kind, setKind] = useState<Scenario>("purchase");
  const [amount, setAmount] = useState("");
  const [months, setMonths] = useState("1");
  const [direction, setDirection] = useState<"increase" | "decrease">("increase");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const response = await simulateFinanceScenarioAction({
        kind,
        amount,
        months: Number(months),
        ...(kind === "salary-change" ? { direction } : {}),
      });
      if (!response.ok) {
        setError(response.error);
        setResult(null);
        return;
      }
      setResult(response.data);
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
      <Card className="p-4 sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold"><Calculator className="size-4 text-primary" /> {t("Scenario inputs")}</h2>
        <form onSubmit={run} className="space-y-4">
          <div>
            <Label htmlFor="scenario-kind">{t("What would you like to test?")}</Label>
            <Select id="scenario-kind" value={kind} onChange={(event) => { setKind(event.target.value as Scenario); setResult(null); }}>
              <option value="purchase">{t("One-time purchase")}</option>
              <option value="monthly-expense">{t("Additional monthly expense")}</option>
              <option value="salary-change">{t("Salary change")}</option>
              <option value="emi">{t("New EMI")}</option>
            </Select>
          </div>
          {kind === "salary-change" && (
            <div>
              <Label htmlFor="salary-direction">{t("Change")}</Label>
              <Select id="salary-direction" value={direction} onChange={(event) => setDirection(event.target.value as "increase" | "decrease")}>
                <option value="increase">{t("Income increase")}</option>
                <option value="decrease">{t("Income decrease")}</option>
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="scenario-amount">{t(kind === "purchase" ? "Purchase amount" : kind === "salary-change" ? "Monthly income change" : "Monthly amount")}</Label>
            <Input id="scenario-amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </div>
          {kind !== "purchase" && (
            <div>
              <Label htmlFor="scenario-months">{t("Duration in months")}</Label>
              <Input id="scenario-months" type="number" min="1" max="360" step="1" value={months} onChange={(event) => setMonths(event.target.value)} required />
            </div>
          )}
          <p className="rounded-xl bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">{t(descriptions[kind])}</p>
          <Button type="submit" className="w-full" loading={pending}><Calculator className="size-4" /> {t("Calculate scenario")}</Button>
        </form>
        {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
      </Card>

      <Card className="p-4 sm:p-5">
        <h2 className="mb-4 text-sm font-semibold">{t("Estimated impact")}</h2>
        {!result ? (
          <EmptyState icon={<Calculator className="size-5" />} title={t("Run a scenario")} body={t("Your result will compare the existing history-based estimate with the scenario. It won't change your accounts or save any records.")} />
        ) : (
          <div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-muted p-3"><p className="text-xs text-muted-foreground">{t("Baseline")}</p><p className="num mt-1 text-lg font-semibold">{formatMoney(result.baselineBalance, currency)}</p></div>
              <div className="rounded-2xl bg-muted p-3"><p className="text-xs text-muted-foreground">{t("Scenario impact")}</p><p className={`num mt-1 flex items-center gap-1 text-lg font-semibold ${result.scenarioImpact.startsWith("-") ? "text-danger" : "text-success"}`}>{result.scenarioImpact.startsWith("-") ? <ArrowDownRight className="size-4" /> : <ArrowUpRight className="size-4" />}{formatMoney(result.scenarioImpact, currency)}</p></div>
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3"><p className="text-xs text-muted-foreground">{t("After scenario")}</p><p className="num mt-1 text-lg font-semibold">{formatMoney(result.projectedBalance, currency)}</p></div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              {language === "bn"
                ? `এই পরিস্থিতির হিসাব ${result.forecast.historyMonths} মাসের নথিভুক্ত কার্যকলাপের পূর্বাভাসের ওপর ভিত্তি করে। নির্বাচিত পরিবর্তনটি আপনি যেমন দিয়েছেন তেমনই ঘটবে ধরে নেওয়া হয়েছে; সুদ, মূল্যস্ফীতি, কর বা অনথিভুক্ত লেনদেন অন্তর্ভুক্ত নয়।`
                : `This scenario uses the forecast based on ${result.forecast.historyMonths} completed month(s) of recorded activity. It assumes the selected change occurs as entered and does not include interest, inflation, taxes, or unrecorded transactions.`}
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}
