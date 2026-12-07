import { describe, expect, test } from "vite-plus/test";

import {
  catalogs,
  t,
  type Catalog,
  type MessageKey,
  type Messages,
  type PluralMessage,
  type UiText,
} from "./catalog.ts";
import type { flowBar as englishFlowBar } from "./en/flowBar.ts";
import { dateFormat, relativeDay } from "./format.ts";
import { preferredLanguage, uiLanguage, uiLocale } from "./locale.ts";
import { flowBar as polishFlowBar } from "./pl/flowBar.ts";

// @ts-expect-error a catalog without every message fails typecheck
const partial = { wordCount: { one: "{count} słowo", other: "{count} słowa" } } satisfies Catalog;

// @ts-expect-error a translation with a message English lacks fails typecheck
const extra = { ...polishFlowBar, flowBarNoSuchKey: "Brak" } satisfies Messages<
  typeof englishFlowBar
>;

// @ts-expect-error text that did not come from the catalog is not UiText
const raw = "audio device configuration changed" satisfies UiText;

describe("preferredLanguage", () => {
  test("takes the first system language on the list, by its language alone", () => {
    expect(preferredLanguage(["ja-JP", "pl-PL", "en-US"], ["en", "pl"])).toBe("pl");
  });
  test("skips tags that do not parse", () => {
    expect(preferredLanguage(["not a tag", "en-GB"], ["en"])).toBe("en");
  });
  test("finds nothing when no system language is on the list", () => {
    expect(preferredLanguage(["ja-JP"], ["en", "pl"])).toBeUndefined();
  });
});

describe("the UI language", () => {
  test.each([
    ["system", ["pl-PL", "en-GB"], "pl", "pl-PL"],
    ["system", ["pl"], "pl", "pl"],
    ["system", ["ja-JP", "pl-PL", "en-US"], "pl", "pl-PL"],
    ["system", ["de-AT", "pl-PL"], "de", "de-AT"],
    ["system", ["es-MX", "en-US"], "es", "es-MX"],
    ["system", ["fr-CA"], "fr", "fr-CA"],
    ["system", ["it-CH", "de-CH"], "it", "it-CH"],
    ["system", ["nl-BE", "fr-BE"], "nl", "nl-BE"],
    ["system", ["pt-BR"], "pt", "pt-BR"],
    ["system", ["pt-PT", "en-GB"], "pt", "pt-PT"],
    ["system", ["zh-Hans-CN", "nl"], "nl", "nl"],
    ["de", ["en-US"], "de", "de-US"],
    ["pt", ["en-GB", "pt-PT"], "pt", "pt-PT"],
    ["system", ["ja-JP", "en-GB"], "en", "en-GB"],
    ["system", ["ja-JP"], "en", "en-JP"],
    ["system", ["ja"], "en", "en"],
    ["system", [], "en", "en"],
    ["en", ["pl-PL", "en-US"], "en", "en-US"],
    ["en", ["pl-PL"], "en", "en-PL"],
    ["pl", ["en-GB"], "pl", "pl-GB"],
    ["pl", ["en-US", "pl-PL"], "pl", "pl-PL"],
  ] as const)(
    "%j with system languages %j is %j in %j",
    (setting, systemLanguages, language, locale) => {
      expect(uiLanguage(setting, systemLanguages)).toBe(language);
      expect(uiLocale(setting, systemLanguages)).toBe(locale);
    },
  );
});

describe("messages", () => {
  test("pick the English plural form and format the count", () => {
    expect(t("en-US", "wordCount", { count: 1 })).toBe("1 word");
    expect(t("en-US", "wordCount", { count: 12_345 })).toBe("12,345 words");
  });
  test("fill in named values", () => {
    expect(t("en", "uiLanguageDetail", { language: "English" })).toContain("shows English now.");
  });
  test("pick Polish plural forms by the locale's rules", () => {
    expect([1, 2, 5, 22, 112, 0].map((count) => t("pl-PL", "wordCount", { count }))).toEqual([
      "1 słowo",
      "2 słowa",
      "5 słów",
      "22 słowa",
      "112 słów",
      "0 słów",
    ]);
  });
  test.each([
    ["de-DE", "0 Wörter", "1 Wort", "2 Wörter", "1.000.000 Wörter"],
    ["es-ES", "0 palabras", "1 palabra", "2 palabras", "1.000.000 de palabras"],
    ["fr-FR", "0 mot", "1 mot", "2 mots", "1\u202F000\u202F000 de mots"],
    ["it-IT", "0 parole", "1 parola", "2 parole", "1.000.000 di parole"],
    ["nl-NL", "0 woorden", "1 woord", "2 woorden", "1.000.000 woorden"],
    ["pt-BR", "0 palavra", "1 palavra", "2 palavras", "1.000.000 de palavras"],
  ])("pick %s plural forms by the locale's rules", (locale, ...expected) => {
    expect([0, 1, 2, 1_000_000].map((count) => t(locale, "wordCount", { count }))).toEqual(
      expected,
    );
  });
  test("need a count for a plural message", () => {
    // @ts-expect-error a plural message needs its count
    expect(t("en", "wordCount")).toBe("{count} words");
    expect(partial.wordCount.other).toBe("{count} słowa");
    expect(extra.flowBarNoSuchKey).toBe("Brak");
    expect(raw).toBe("audio device configuration changed");
  });
});

const placeholders = (text: string) =>
  [...new Set(Array.from(text.matchAll(/\{(\w+)\}/gu), ([, name]) => name))].toSorted();

const texts = (message: string | PluralMessage): string[] =>
  typeof message === "string" ? [message] : Object.values(message);

const languages = Object.entries(catalogs) as [keyof typeof catalogs, Catalog][];
const keys = Object.keys(catalogs.en) as MessageKey[];

describe.each(languages)("the %s catalog", (language, catalog) => {
  test("has every plural category the language's rules select, and no other", () => {
    const categories = new Intl.PluralRules(language).resolvedOptions().pluralCategories.toSorted();
    for (const key of keys) {
      const message: string | PluralMessage = catalog[key];
      if (typeof message === "string") continue;
      expect(Object.keys(message).toSorted(), key).toEqual(categories);
    }
  });
  test("uses the same placeholders as English in every message and plural form", () => {
    for (const key of keys) {
      const english = placeholders(texts(catalogs.en[key]).join(" "));
      for (const text of texts(catalog[key])) expect(placeholders(text), key).toEqual(english);
    }
  });
  test("has no empty message", () => {
    for (const key of keys)
      for (const text of texts(catalog[key])) expect(text.trim(), key).not.toBe("");
  });
});

describe("dates", () => {
  test("keep the system's region when the UI language differs from the system's", () => {
    const time = dateFormat({ timeStyle: "short" });
    expect(time(uiLocale("en", ["pl-PL"])).format(new Date(2026, 10, 30, 22, 3))).toBe("22:03");
  });
  test("name today and yesterday in the locale's words, capitalized", () => {
    expect([relativeDay(0, "en"), relativeDay(-1, "en")]).toEqual(["Today", "Yesterday"]);
    expect([relativeDay(0, "pl"), relativeDay(-1, "pl")]).toEqual(["Dzisiaj", "Wczoraj"]);
  });
  test("follow the locale", () => {
    const long = dateFormat({ dateStyle: "long" });
    const day = new Date(2026, 9, 14);
    expect(long("pl-PL").format(day)).toBe("14 października 2026");
    expect(long("en-GB").format(day)).toBe("14 October 2026");
  });
});
