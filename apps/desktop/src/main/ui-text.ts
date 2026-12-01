import { t, type MessageKey, type Translate } from "../shared/i18n/catalog.ts";
import type { en } from "../shared/i18n/en.ts";

export type PlainMessageKey = {
  [K in MessageKey]: (typeof en)[K] extends `${string}{${string}}${string}`
    ? never
    : (typeof en)[K] extends string
      ? K
      : never;
}[MessageKey];

let locale: string | undefined;

export function setUiLocale(next: string) {
  locale = next;
}

export const uiText: Translate = (key, ...params) => t(locale, key, ...params);
