"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Segmented } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";

type Point = { key: string; label: string; expense: number; income: number };
type Gran = "day" | "week" | "month";

const axis = { fontSize: 11, fill: "var(--muted-foreground)" } as const;

function ChartTooltip({ active, payload, label, currency }: { active?: boolean; payload?: { name?: string; value?: number; color?: string }[]; label?: string; currency: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-pop">
      <p className="mb-1 font-medium">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-muted-foreground">
          <span className="size-2 rounded-sm" style={{ background: p.color }} aria-hidden />
          {p.name}: <span className="num font-medium text-foreground">{formatMoney(p.value ?? 0, currency)}</span>
        </p>
      ))}
    </div>
  );
}

function A11yTable({ caption, points, both }: { caption: string; points: Point[]; both?: boolean }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead><tr><th>Period</th>{both && <th>Income</th>}<th>Expenses</th></tr></thead>
      <tbody>{points.map((p) => <tr key={p.key}><td>{p.label}</td>{both && <td>{p.income}</td>}<td>{p.expense}</td></tr>)}</tbody>
    </table>
  );
}

export function SpendingTrend({ series, currency }: { series: Record<Gran, Point[]>; currency: string }) {
  const [g, setG] = useState<Gran>("day");
  const data = series[g];
  const empty = data.every((d) => d.expense === 0);
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold tracking-tight">Spending</h3>
        <Segmented<Gran> value={g} onChange={setG} options={[{ value: "day", label: "Daily" }, { value: "week", label: "Weekly" }, { value: "month", label: "Monthly" }]} />
      </div>
      {empty ? (
        <p className="grid h-52 place-items-center text-sm text-muted-foreground">No spending in this range yet.</p>
      ) : (
        <div className="h-52" role="img" aria-label={`Bar chart of ${g}ly spending`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 0, left: -12, bottom: 0 }} barCategoryGap="22%">
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
              <YAxis tick={axis} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => formatMoney(v, currency, { compact: true }).replace(/^৳/, "")} />
              <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={<ChartTooltip currency={currency} />} />
              <Bar dataKey="expense" name="Spent" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <A11yTable caption={`Spending by ${g}`} points={data} />
    </div>
  );
}

export function IncomeVsExpense({ points, currency }: { points: Point[]; currency: string }) {
  const empty = points.every((d) => d.expense === 0 && d.income === 0);
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold tracking-tight">Income vs expenses</h3>
        <ul className="flex gap-3 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: "var(--series-1)" }} />Income</li>
          <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: "var(--series-2)" }} />Expenses</li>
        </ul>
      </div>
      {empty ? (
        <p className="grid h-52 place-items-center text-sm text-muted-foreground">Nothing to compare yet.</p>
      ) : (
        <div className="h-52" role="img" aria-label="Grouped bar chart of monthly income and expenses">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={points} margin={{ top: 4, right: 0, left: -12, bottom: 0 }} barGap={2} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} />
              <YAxis tick={axis} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => formatMoney(v, currency, { compact: true }).replace(/^৳/, "")} />
              <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={<ChartTooltip currency={currency} />} />
              <Bar dataKey="income" name="Income" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              <Bar dataKey="expense" name="Expenses" fill="var(--series-2)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <A11yTable caption="Income and expenses by month" points={points} both />
    </div>
  );
}
