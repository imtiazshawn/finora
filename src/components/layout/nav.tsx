"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, LayoutDashboard, Mic, Settings, Sparkles, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";

const items = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/transactions", label: "Activity", icon: ArrowLeftRight },
  { href: "/finance", label: "Finance", icon: Sparkles },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

const bottomItems = items.filter(({ href }) => href !== "/settings");

function useActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(href + "/");
}

export function SidebarNav() {
  const active = useActive();
  const { t } = useLocale();
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {items.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={active(href) ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
            active(href) ? "bg-card text-foreground shadow-card ring-1 ring-border" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Icon className="size-[18px]" strokeWidth={active(href) ? 2.2 : 1.8} />
          {t(label)}
        </Link>
      ))}
    </nav>
  );
}

export function SpeakButtonDesktop() {
  const { t } = useLocale();
  return (
    <Link
      href="/add"
      className="group flex items-center gap-3 rounded-2xl bg-ink p-3.5 text-ink-foreground shadow-pop transition-transform active:scale-[0.98]"
    >
      <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground transition-transform group-hover:scale-105">
        <Mic className="size-[18px]" />
      </span>
      <span className="text-left leading-tight">
        <span className="block text-sm font-semibold">{t("Speak an expense")}</span>
        <span className="block text-xs opacity-60">{t("Bangla · Banglish · English")}</span>
      </span>
    </Link>
  );
}

export function BottomNav() {
  const active = useActive();
  const { t } = useLocale();
  const left = bottomItems.slice(0, 2);
  const right = bottomItems.slice(2);
  const link = ({ href, label, icon: Icon }: (typeof items)[number]) => (
    <Link
      key={href}
      href={href}
      aria-current={active(href) ? "page" : undefined}
      className={cn("flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors", active(href) ? "text-foreground" : "text-muted-foreground")}
    >
      <Icon className="size-5" strokeWidth={active(href) ? 2.3 : 1.7} />
      {t(label)}
    </Link>
  );
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/85 pb-safe backdrop-blur-xl md:hidden">
      <div className="mx-auto flex max-w-lg items-end px-2">
        {left.map(link)}
        <div className="flex flex-1 justify-center">
          <Link
            href="/add"
            aria-label={t("Add expense by voice or text")}
            className={cn(
              "-mt-6 grid size-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-pop ring-[6px] ring-background transition-transform active:scale-95",
              active("/add") && "scale-95",
            )}
          >
            <Mic className="size-7" strokeWidth={2} />
          </Link>
        </div>
        {right.map(link)}
      </div>
    </nav>
  );
}
