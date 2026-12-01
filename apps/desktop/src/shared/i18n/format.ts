export function perLocale<F>(make: (locale: string | undefined) => F): (locale?: string) => F {
  const byLocale = new Map<string | undefined, F>();
  return (locale) => {
    let format = byLocale.get(locale);
    if (!format) {
      format = make(locale);
      byLocale.set(locale, format);
    }
    return format;
  };
}

export const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  perLocale((locale) => new Intl.DateTimeFormat(locale, options));

export const numberFormat = perLocale((locale) => new Intl.NumberFormat(locale));

export const pluralRules = perLocale((locale) => new Intl.PluralRules(locale));

const relativeTime = perLocale(
  (locale) => new Intl.RelativeTimeFormat(locale, { numeric: "auto" }),
);

const capitalized = (text: string, locale?: string) =>
  text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

export const relativeDay = (days: number, locale?: string) =>
  capitalized(relativeTime(locale).format(days, "day"), locale);

const languageNames = perLocale(
  (locale) => new Intl.DisplayNames([locale ?? "en"], { type: "language" }),
);

export const languageName = (language: string, locale?: string) =>
  capitalized(languageNames(locale).of(language) ?? language, locale);

export const endonym = (language: string) => languageName(language, language);
