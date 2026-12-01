import { createContext, useContext, useEffect, type ReactNode } from "react";

import type { Snapshot } from "../shared/api.ts";
import { uiLocale } from "../shared/i18n/locale.ts";

const LocaleContext = createContext<string | undefined>(undefined);

export const useLocale = () => useContext(LocaleContext);

export function useDocumentLang(lang: string | undefined) {
  useEffect(() => {
    if (lang) document.documentElement.lang = lang;
  }, [lang]);
}

export function LocaleScope({
  locale,
  children,
}: {
  locale: string | undefined;
  children: ReactNode;
}) {
  useDocumentLang(locale);
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export function LocaleProvider({
  snapshot,
  children,
}: {
  snapshot: Snapshot;
  children: ReactNode;
}) {
  const locale = uiLocale(snapshot.settings.uiLanguage, snapshot.systemLanguages);
  return <LocaleScope locale={locale}>{children}</LocaleScope>;
}
