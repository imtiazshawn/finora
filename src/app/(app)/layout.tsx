import { Logo } from "@/components/layout/logo";
import { BottomNav, SidebarNav, SpeakButtonDesktop } from "@/components/layout/nav";
import { ProfileMenu } from "@/components/layout/profile-menu";
import { LocaleProvider } from "@/components/locale-provider";
import { requireUser } from "@/server/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <LocaleProvider language={user.language === "bn" ? "bn" : "en"}>
      <div className="min-h-dvh md:grid md:grid-cols-[17rem_1fr]">
        <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-border p-4 md:flex">
          <Logo className="px-2 pt-2" />
          <SpeakButtonDesktop />
          <SidebarNav />
          <div className="mt-auto">
            <ProfileMenu name={user.name} email={user.email} variant="sidebar" />
          </div>
        </aside>
        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex h-16 items-center border-b border-border/70 bg-background/90 px-4 backdrop-blur-xl md:hidden">
            <Logo />
            <ProfileMenu name={user.name} email={user.email} variant="mobile" />
          </header>
          <main className="mx-auto w-full max-w-5xl px-4 pb-32 pt-6 md:px-8 md:pb-12 md:pt-10">{children}</main>
        </div>
        <BottomNav />
      </div>
    </LocaleProvider>
  );
}
