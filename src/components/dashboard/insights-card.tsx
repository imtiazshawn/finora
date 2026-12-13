"use client";

import { useState, useTransition } from "react";
import { Sparkles, TrendingDown, TriangleAlert, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { generateInsightsAction } from "@/app/(app)/add/actions";
import type { Insight } from "@/server/ai/insights";

const tone = {
  positive: { icon: TrendingDown, cls: "bg-success-soft text-success" },
  warning: { icon: TriangleAlert, cls: "bg-danger-soft text-danger" },
  neutral: { icon: Info, cls: "bg-muted text-muted-foreground" },
} as const;

export function InsightsCard() {
  const [insights, setInsights] = useState<Insight[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run() {
    setError(null);
    start(async () => {
      const r = await generateInsightsAction();
      if (r.ok) setInsights(r.insights);
      else setError(r.error);
    });
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight"><Sparkles className="size-4 text-primary" /> AI insights</h3>
        <Button variant="secondary" size="sm" onClick={run} loading={pending}>{insights ? "Refresh" : "Generate"}</Button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-muted px-3.5 py-3 text-sm text-muted-foreground">{error}</p>}
      {!insights && !error && !pending && <p className="text-sm leading-relaxed text-muted-foreground">Get a short read on your month, based on your real numbers. Totals are computed by the app; the AI only explains them.</p>}
      {pending && <div className="space-y-2" aria-busy>{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-muted" />)}</div>}
      {insights && !pending && (
        <ul className="space-y-2.5">
          {insights.map((i) => {
            const t = tone[i.tone];
            return (
              <li key={i.title} className="flex gap-3 rounded-xl border border-border p-3">
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${t.cls}`}><t.icon className="size-4" /></span>
                <div><p className="text-sm font-medium">{i.title}</p><p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{i.body}</p></div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
