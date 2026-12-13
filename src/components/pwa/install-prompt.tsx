"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

type BIPEvent = Event & { prompt: () => Promise<void> };

export function InstallPrompt() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [justInstalled, setInstalled] = useState(false);
  const standalone = useSyncExternalStore(() => () => {}, () => window.matchMedia("(display-mode: standalone)").matches, () => false);
  const installed = standalone || justInstalled;
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); };
    const onInstalled = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);
  return (
    <div className="flex items-center justify-between gap-4 p-5">
      <div><p className="text-sm font-medium">Install app</p><p className="text-xs text-muted-foreground">{installed ? "Installed on this device" : evt ? "Add Finora to your home screen or desktop" : "Use your browser's menu → Install / Add to Home Screen"}</p></div>
      {evt && <Button variant="secondary" onClick={() => evt.prompt()}><Download className="size-4" /> Install</Button>}
    </div>
  );
}
