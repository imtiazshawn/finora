"use client";

import { useLocale } from "@/components/locale-provider";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  const { t } = useLocale();
  return (
    <header className="mb-6 flex items-end justify-between gap-4 animate-rise">
      <div>
        <h1 className="text-[1.65rem] font-semibold leading-tight tracking-tight md:text-3xl">{t(title)}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{t(subtitle)}</p>}
      </div>
      {action}
    </header>
  );
}
