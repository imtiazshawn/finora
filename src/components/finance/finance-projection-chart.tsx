"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/lib/money";
import { useLocale } from "@/components/locale-provider";

const axis = { fontSize: 11, fill: "var(--muted-foreground)" } as const;

export function FinanceProjectionChart({
  values,
  currency,
}: {
  values: { label: string; balance: string }[];
  currency: string;
}) {
  const { t } = useLocale();
  const data = values.map((value) => ({ label: value.label, balance: Number(value.balance) }));
  return (
    <div className="h-56" role="img" aria-label={t("Chart comparing current and projected balances")}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }} barCategoryGap="38%">
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} />
          <YAxis tick={axis} tickLine={false} axisLine={false} width={52} tickFormatter={(value) => formatMoney(value, currency, { compact: true }).replace(/^৳/, "")} />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            formatter={(value) => [formatMoney(Number(value ?? 0), currency), t("Balance")]}
            contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "12px", color: "var(--foreground)" }}
            labelStyle={{ color: "var(--foreground)" }}
          />
          <Bar dataKey="balance" name={t("Balance")} fill="var(--series-1)" radius={[6, 6, 0, 0]} maxBarSize={64} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
      <table className="sr-only">
        <caption>{t("Current and projected balances")}</caption>
        <thead><tr><th>{t("Period")}</th><th>{t("Balance")}</th></tr></thead>
        <tbody>{values.map((value) => <tr key={value.label}><td>{value.label}</td><td>{value.balance}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
