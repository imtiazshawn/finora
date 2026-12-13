import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { ThemeToggle } from "@/components/settings/theme-toggle";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { requireUser } from "@/server/auth/session";
import { logoutAction } from "@/app/(auth)/actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Settings" />
      <Card className="divide-y divide-border">
        <div className="p-5"><p className="font-medium">{user.name}</p><p className="text-sm text-muted-foreground">{user.email}</p></div>
        <div className="flex items-center justify-between gap-4 p-5"><div><p className="text-sm font-medium">Appearance</p><p className="text-xs text-muted-foreground">Light by default</p></div><ThemeToggle /></div>
        <div className="flex items-center justify-between gap-4 p-5"><div><p className="text-sm font-medium">Currency</p><p className="text-xs text-muted-foreground">Timezone: {user.timezone}</p></div><span className="text-sm font-medium">{user.currency}</span></div>
        <InstallPrompt />
        <form action={logoutAction} className="p-5"><Button variant="secondary" type="submit"><LogOut className="size-4" /> Sign out</Button></form>
      </Card>
    </div>
  );
}
