export const UI_LANGUAGES = ["de", "en", "es", "fr", "it", "nl", "pl", "pt"] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];
export const UI_LANGUAGE_SETTINGS = ["system", ...UI_LANGUAGES] as const;
export type UiLanguageSetting = (typeof UI_LANGUAGE_SETTINGS)[number];

function parse(tag: string): Intl.Locale | undefined {
  try {
    return new Intl.Locale(tag);
  } catch {
    return undefined;
  }
}

const baseLanguage = (tag: string) => parse(tag)?.language;

export function preferredLanguage<T extends string>(
  systemLanguages: readonly string[],
  supported: readonly T[],
): T | undefined {
  for (const tag of systemLanguages) {
    const language = baseLanguage(tag);
    const match = supported.find((candidate) => candidate === language);
    if (match !== undefined) return match;
  }
  return undefined;
}

export function uiLanguage(
  setting: UiLanguageSetting,
  systemLanguages: readonly string[],
): UiLanguage {
  if (setting !== "system") return setting;
  return preferredLanguage(systemLanguages, UI_LANGUAGES) ?? "en";
}

export function uiLocale(setting: UiLanguageSetting, systemLanguages: readonly string[]): string {
  const language = uiLanguage(setting, systemLanguages);
  const own = systemLanguages.find((tag) => baseLanguage(tag) === language);
  if (own) return own;
  const region = systemLanguages.map((tag) => parse(tag)?.region).find(Boolean);
  return region ? `${language}-${region}` : language;
}
