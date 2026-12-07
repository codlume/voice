import { de } from "./de.ts";
import { en } from "./en.ts";
import { es } from "./es.ts";
import { fr } from "./fr.ts";
import { it } from "./it.ts";
import { nl } from "./nl.ts";
import { pl } from "./pl.ts";
import { pt } from "./pt.ts";
import { numberFormat, perLocale, pluralRules } from "./format.ts";
import { preferredLanguage, UI_LANGUAGES, type UiLanguage } from "./locale.ts";

type Source = typeof en;
export type MessageKey = keyof Source;

export type PluralMessage = { readonly other: string } & Partial<
  Record<Exclude<Intl.LDMLPluralRule, "other">, string>
>;

export type Messages<S> = {
  readonly [K in keyof S]: S[K] extends string ? string : PluralMessage;
};

export type Catalog = Messages<Source>;

export const catalogs = { de, en, es, fr, it, nl, pl, pt } satisfies Record<UiLanguage, Catalog>;

export type Placeholders<S> = S extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Placeholders<Rest>
  : never;
type Values<Names extends string> = Record<Names, string | number>;
type Params<K extends MessageKey> = Source[K] extends string
  ? Values<Placeholders<Source[K]>>
  : Values<Placeholders<Source[K][keyof Source[K]]>> & { count: number };
type ParamsArg<K extends MessageKey> = keyof Params<K> extends never ? [] : [params: Params<K>];

/** A key whose message takes no params, safe to store in data and translate later. */
export type PlainMessageKey = {
  [K in MessageKey]: ParamsArg<K> extends [] ? K : never;
}[MessageKey];

declare const translated: unique symbol;
/**
 * Text the catalog translated for the user. Only a translate function makes one, so a field typed
 * `UiText` cannot carry an error message or other raw text from a lower layer.
 */
export type UiText = string & { readonly [translated]: true };

export type Translate = <K extends MessageKey>(key: K, ...params: ParamsArg<K>) => UiText;

export function translator(catalog: Catalog, locale?: string): Translate {
  return ((key: MessageKey, values: Record<string, string | number> = {}) => {
    const message: string | PluralMessage = catalog[key];
    const template =
      typeof message === "string"
        ? message
        : (message[pluralRules(locale).select(Number(values.count))] ?? message.other);
    return template.replace(/\{(\w+)\}/gu, (placeholder, name: string) => {
      const value = values[name];
      if (typeof value === "number") return numberFormat(locale).format(value);
      return value ?? placeholder;
    });
  }) as Translate;
}

const translators = perLocale((locale) =>
  translator(catalogs[preferredLanguage(locale ? [locale] : [], UI_LANGUAGES) ?? "en"], locale),
);

export const t = <K extends MessageKey>(
  locale: string | undefined,
  key: K,
  ...params: ParamsArg<K>
): UiText => translators(locale)(key, ...params);
