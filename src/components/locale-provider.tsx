"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { translate, type Language } from "@/lib/i18n";

const LocaleContext = createContext<Language>("en");

export function LocaleProvider({ language, children }: { language: Language; children: ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = language === "bn" ? "bn" : "en";
  }, [language]);

  return <LocaleContext.Provider value={language}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const language = useContext(LocaleContext);
  return { language, t: (text: string) => translate(text, language) };
}
