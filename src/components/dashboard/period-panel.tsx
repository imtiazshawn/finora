"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Segmented } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";

type Stats = { income: string; expense: string; net: string; categories: { id: string | null; name: string; amount: string; share: number }[] };

export function PeriodPanel({ week, month, currency }: { week: Stats; month: Stats; currency: string }) {
  const [p, setP] = useState<"month" | "week">("month");
  const s = p === "month" ? month : week;
  const net = Number(s.net);
  const top = s.categories.slice(0, 7);
  const rest = s.categories.slice(7);
  const rows = rest.length
    ? [...top, { id: "other", name: "Other", amount: rest.reduce((a, c) => a + Number(c.amount), 0).toFixed(2), share: rest.reduce((a, c) => a + c.share, 0) }]
    : top;
  const max = Math.max(...rows.map((r) => r.share), 0.0001);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold tracking-tight">{p === "month" ? "This month" : "This week"}</h3>
        <Segmented value={p} onChange={setP} options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]} />
      </div>
      <dl className="grid grid-cols-3 gap-3">
        <div>
          <dt className="flex items-center gap-1 text-xs text-muted-foreground"><ArrowDownRight className="size-3.5 text-success" />Income</dt>
          <dd className="num mt-1 text-lg font-semibold tracking-tight">{formatMoney(s.income, currency, { compact: true })}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-xs text-muted-foreground"><ArrowUpRight className="size-3.5 text-danger" />Spent</dt>
          <dd className="num mt-1 text-lg font-semibold tracking-tight">{formatMoney(s.expense, currency, { compact: true })}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Net</dt>
          <dd className={`num mt-1 text-lg font-semibold tracking-tight ${net < 0 ? "text-danger" : net > 0 ? "text-success" : ""}`}>{formatMoney(s.net, currency, { sign: true, compact: true })}</dd>
        </div>
      </dl>

      <h4 className="mb-3 mt-6 text-xs font-medium uppercase tracking-wider text-muted-foreground">Where it went</h4>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No expenses {p === "month" ? "this month" : "this week"} yet.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id ?? r.name}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
                <span className="truncate">{r.name}</span>
                <span className="num shrink-0 text-muted-foreground"><span className="font-medium text-foreground">{formatMoney(r.amount, currency)}</span> · {Math.round(r.share * 100)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="presentation">
                <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(r.share / max) * 100}%`, background: "var(--series-1)" }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
