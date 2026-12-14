"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Segmented } from "@/components/ui/misc";
import { useLocale } from "@/components/locale-provider";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const { language } = useLocale();
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  if (!mounted) return <div className="h-9 w-40 animate-pulse rounded-xl bg-muted" />;
  return (
    <div className="flex items-center gap-2">
      {theme === "dark" ? <Moon className="size-4 text-muted-foreground" /> : <Sun className="size-4 text-muted-foreground" />}
      <Segmented value={(theme as "light" | "dark") ?? "light"} onChange={setTheme} options={[{ value: "light", label: language === "bn" ? "হালকা" : "Light" }, { value: "dark", label: language === "bn" ? "গাঢ়" : "Dark" }]} />
    </div>
  );
}
