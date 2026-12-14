"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { toast } from "sonner";
import { updateLanguageAction } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Language } from "@/lib/i18n";

export function LanguageSelect({ language }: { language: Language }) {
  const router = useRouter();
  const [selected, setSelected] = useState(language);
  const [pending, startTransition] = useTransition();
  const changed = selected !== language;

  function save() {
    startTransition(async () => {
      const result = await updateLanguageAction(selected);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(selected === "bn" ? "ভাষা পরিবর্তন হয়েছে" : "Language changed");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-sm font-medium">{language === "bn" ? "ভাষা" : "Language"}</p>
        <p className="text-xs text-muted-foreground">{language === "bn" ? "অ্যাপের প্রদর্শনের ভাষা" : "Choose the app display language"}</p>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex rounded-xl border border-border bg-muted/50 p-1" role="group" aria-label="Language">
          {(["en", "bn"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSelected(value)}
              aria-pressed={selected === value}
              className={cn("cursor-pointer rounded-lg px-3 py-1.5 text-sm transition-colors", selected === value ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
            >
              {value === "en" ? "English" : "বাংলা"}
            </button>
          ))}
        </div>
        {changed && <Button size="sm" onClick={save} loading={pending}><Languages className="size-4" />{language === "bn" ? "সংরক্ষণ" : "Save"}</Button>}
      </div>
    </div>
  );
}
