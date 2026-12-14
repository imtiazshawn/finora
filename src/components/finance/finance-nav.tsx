"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";

const links = [
  { href: "/finance", label: "Overview" },
  { href: "/finance/assistant", label: "Assistant" },
  { href: "/finance/insights", label: "Insights" },
  { href: "/finance/budgets", label: "Budgets" },
  { href: "/finance/predictions", label: "Predictions" },
  { href: "/finance/goals", label: "Savings goals" },
  { href: "/finance/simulator", label: "Simulator" },
  { href: "/finance/debts", label: "Debts & EMI" },
  { href: "/finance/recurring", label: "Recurring" },
];

export function FinanceNav() {
  const pathname = usePathname();
  const { t } = useLocale();
  return (
    <nav aria-label={t("Financial tools")} className="-mx-4 overflow-x-auto border-b border-border px-4 md:mx-0 md:px-0">
      <div className="flex min-w-max gap-1 pb-2">
        {links.map(({ href, label }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {t(label)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
