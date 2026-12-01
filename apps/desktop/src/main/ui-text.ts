import { t, type Translate } from "../shared/i18n/catalog.ts";

export type { PlainMessageKey } from "../shared/i18n/catalog.ts";

let locale: string | undefined;

export function setUiLocale(next: string) {
  locale = next;
}

export const currentUiLocale = () => locale;

export const uiText: Translate = (key, ...params) => t(locale, key, ...params);
