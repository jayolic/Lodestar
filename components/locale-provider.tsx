"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { translate, type MessageKey, type MessageVars } from "@/lib/messages";
import type { Language } from "@/lib/settings";

type LocaleValue = {
  language: Language;
  t: (key: MessageKey, vars?: MessageVars) => string;
};

const LocaleContext = createContext<LocaleValue>({
  language: "en",
  t: (key, vars) => translate("en", key, vars),
});

export function LocaleProvider({ language, children }: { language: Language; children: ReactNode }) {
  const value = useMemo<LocaleValue>(
    () => ({
      language,
      t: (key, vars) => translate(language, key, vars),
    }),
    [language],
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}
