import { ChevronDown, LogOut } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { BottomNav, SidebarNav, SpeakButtonDesktop } from "@/components/layout/nav";
import { ThemeToggle } from "@/components/settings/theme-toggle";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/app/(auth)/actions";
import { requireUser } from "@/server/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[17rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-border p-4 md:flex">
        <Logo className="px-2 pt-2" />
        <SpeakButtonDesktop />
        <SidebarNav />
        <details className="group relative mt-auto">
          <summary className="flex list-none items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-muted [&::-webkit-details-marker]:hidden">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold text-foreground">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <div className="absolute inset-x-0 bottom-[calc(100%+0.5rem)] z-50 rounded-2xl border border-border bg-card p-3 shadow-pop">
            <form action={logoutAction}>
              <Button type="submit" variant="ghost" className="w-full justify-start">
                <LogOut className="size-4" /> Sign out
              </Button>
            </form>
          </div>
        </details>
      </aside>
      <main className="mx-auto w-full max-w-5xl px-4 pb-32 pt-6 md:px-8 md:pb-12 md:pt-10">{children}</main>
      <BottomNav />
    </div>
  );
}
