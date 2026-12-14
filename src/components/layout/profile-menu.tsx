"use client";

import Link from "next/link";
import { ChevronDown, LogOut, Settings } from "lucide-react";
import { logoutAction } from "@/app/(auth)/actions";
import { ThemeToggle } from "@/components/settings/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";

type ProfileMenuProps = {
  name: string;
  email: string;
  variant: "mobile" | "sidebar";
};

export function ProfileMenu({ name, email, variant }: ProfileMenuProps) {
  const mobile = variant === "mobile";
  const { t } = useLocale();

  return (
    <details className={cn("group relative", mobile && "ml-auto")}>
      <summary
        aria-label={mobile ? t("Open profile menu") : undefined}
        className={cn(
          "flex cursor-pointer list-none items-center gap-3 rounded-xl transition-colors hover:bg-muted [&::-webkit-details-marker]:hidden",
          mobile ? "gap-2 rounded-full border border-border bg-card p-1.5 pr-2.5 shadow-card" : "px-3 py-2",
        )}
      >
        <span className={cn(
          "grid shrink-0 place-items-center rounded-full bg-muted font-semibold text-foreground",
          mobile ? "size-9 text-sm" : "size-9 text-sm",
        )}>
          {name.slice(0, 1).toUpperCase()}
        </span>
        {!mobile && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">{email}</span>
          </span>
        )}
        {mobile && <span className="hidden max-w-24 truncate text-xs font-medium sm:block">{name.split(" ")[0]}</span>}
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className={cn(
        "absolute z-50 rounded-2xl border border-border bg-card p-3 shadow-pop",
        mobile ? "right-0 top-[calc(100%+0.65rem)] w-72" : "inset-x-0 bottom-[calc(100%+0.5rem)] w-60",
      )}>
        {mobile && (
          <div className="border-b border-border px-2 pb-3">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
        )}
        <Link
          href="/settings"
          className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted"
        >
          <Settings className="size-4 text-muted-foreground" />
          {t("Settings")}
        </Link>
        <div className="flex items-center justify-between gap-2 rounded-xl px-3 py-2">
          <span className="text-sm font-medium">{t("Appearance")}</span>
          <ThemeToggle />
        </div>
        <form action={logoutAction} className="mt-1 border-t border-border pt-2">
          <Button type="submit" variant="ghost" className="w-full justify-start">
            <LogOut className="size-4" /> {t("Sign out")}
          </Button>
        </form>
      </div>
    </details>
  );
}
