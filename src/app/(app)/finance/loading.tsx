"use client";

import { Card } from "@/components/ui/misc";
import { useLocale } from "@/components/locale-provider";

export default function FinanceLoading() {
  const { t } = useLocale();
  return (
    <div className="space-y-5" aria-label={t("Loading financial tools")} role="status">
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="h-9 w-28 shrink-0 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="space-y-2">
        <div className="h-7 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded-lg bg-muted" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} className="h-36 animate-pulse bg-muted/40" />
        ))}
      </div>
      <span className="sr-only">{t("Loading financial tools…")}</span>
    </div>
  );
}
