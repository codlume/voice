import { s1MiniLanguage } from "@voice/cleanup/language";

import { t } from "./i18n/catalog.ts";
import { languageName, perLocale } from "./i18n/format.ts";
import { preferredLanguage } from "./i18n/locale.ts";

export const dictationLanguages = [
  "en",
  "auto",
  "bg",
  "hr",
  "cs",
  "da",
  "nl",
  "et",
  "fi",
  "fr",
  "de",
  "el",
  "hu",
  "it",
  "lv",
  "lt",
  "mt",
  "pl",
  "pt",
  "ro",
  "ru",
  "sk",
  "sl",
  "es",
  "sv",
  "uk",
] as const;

export type DictationLanguage = (typeof dictationLanguages)[number];

const spokenLanguages = dictationLanguages.flatMap((value) => (value === "auto" ? [] : [value]));

export const dictationLanguageOptions = perLocale(
  (locale): readonly { value: DictationLanguage; label: string }[] => {
    const collator = new Intl.Collator(locale);
    const others = spokenLanguages
      .filter((value) => value !== "en")
      .map((value) => ({ value, label: languageName(value, locale) }))
      .toSorted((a, b) => collator.compare(a.label, b.label));
    return [
      { value: "en", label: languageName("en", locale) },
      { value: "auto", label: t(locale, "general.dictationLanguageAuto") },
      ...others,
    ];
  },
);

export function systemDictationLanguage(systemLanguages: readonly string[]): DictationLanguage {
  return preferredLanguage(systemLanguages, spokenLanguages) ?? "en";
}

export function parseDictationLanguage(value: unknown): DictationLanguage {
  return dictationLanguages.find((language) => language === value) ?? "en";
}

export function wantsS1Mini(settings: {
  dictationLanguage: DictationLanguage;
  cleanup: { enabled: boolean };
}): boolean {
  const { dictationLanguage } = settings;
  return (
    settings.cleanup.enabled &&
    (dictationLanguage === "auto" || s1MiniLanguage(dictationLanguage) !== undefined)
  );
}
