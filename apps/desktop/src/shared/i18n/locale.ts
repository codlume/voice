export const UI_LANGUAGES = ["en"] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];
export const UI_LANGUAGE_SETTINGS = ["system", ...UI_LANGUAGES] as const;
export type UiLanguageSetting = (typeof UI_LANGUAGE_SETTINGS)[number];

function baseLanguage(tag: string): string | undefined {
  try {
    return new Intl.Locale(tag).language;
  } catch {
    return undefined;
  }
}

/** The first of the system's languages, in the user's order, that `supported` lists. */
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

/** The system's own tag for the UI language, so en-GB keeps British dates; else the bare language. */
export function uiLocale(setting: UiLanguageSetting, systemLanguages: readonly string[]): string {
  const language = uiLanguage(setting, systemLanguages);
  return systemLanguages.find((tag) => baseLanguage(tag) === language) ?? language;
}
