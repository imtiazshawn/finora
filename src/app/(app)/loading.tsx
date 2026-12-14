"use client";

import { Card } from "@/components/ui/misc";
import { useLocale } from "@/components/locale-provider";

export default function AppLoading() {
  const { t } = useLocale();
  return (
    <div className="space-y-5" aria-label={t("Loading page")} role="status">
      <div className="space-y-2">
        <div className="h-7 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded-lg bg-muted" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => <Card key={index} className="h-32 animate-pulse bg-muted/40" />)}
      </div>
      <span className="sr-only">{t("Loading page…")}</span>
    </div>
  );
}
