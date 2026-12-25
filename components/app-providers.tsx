"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LinkedToolProvider } from "@/components/linked-tool";
import { LocaleProvider } from "@/components/locale-provider";
import { applySettings, loadSettings, type Language } from "@/lib/settings";

export function AppProviders({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("en");

  useEffect(() => {
    const sync = () => {
      const settings = loadSettings();
      applySettings(settings);
      setLanguage(settings.language);
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("lodestar-settings", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("lodestar-settings", sync);
    };
  }, []);

  return (
    <LocaleProvider language={language}>
      <LinkedToolProvider>{children}</LinkedToolProvider>
    </LocaleProvider>
  );
}
