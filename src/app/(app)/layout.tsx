import { Logo } from "@/components/layout/logo";
import { BottomNav, SidebarNav, SpeakButtonDesktop } from "@/components/layout/nav";
import { requireUser } from "@/server/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[17rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-border p-4 md:flex">
        <Logo className="px-2 pt-2" />
        <SpeakButtonDesktop />
        <SidebarNav />
        <div className="mt-auto rounded-xl px-3 py-2">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-5xl px-4 pb-32 pt-6 md:px-8 md:pb-12 md:pt-10">{children}</main>
      <BottomNav />
    </div>
  );
}
