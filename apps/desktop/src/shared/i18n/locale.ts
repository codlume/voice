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
