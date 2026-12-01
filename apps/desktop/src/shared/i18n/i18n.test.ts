import { describe, expect, test } from "vite-plus/test";

import { t, translator, type Catalog } from "./catalog.ts";
import { en } from "./en.ts";
import { dateFormat, relativeDay } from "./format.ts";
import { preferredLanguage, uiLanguage, uiLocale } from "./locale.ts";

const pl = {
  ...en,
  wordCount: {
    one: "{count} słowo",
    few: "{count} słowa",
    many: "{count} słów",
    other: "{count} słowa",
  },
  uiLanguageSection: "Język aplikacji",
  uiLanguageTitle: "Język interfejsu",
  uiLanguageDetail: "Tekst, daty i liczby w Voice. Domyślny systemu to {language}.",
  uiLanguageSystem: "Domyślny systemu",
  uiLanguageSaveFailed: "Nie udało się zapisać języka aplikacji.",
} satisfies Catalog;

// @ts-expect-error a catalog without every message fails typecheck
const partial = { wordCount: { one: "{count} słowo", other: "{count} słowa" } } satisfies Catalog;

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
    ["system", ["pl-PL", "en-GB"], "en", "en-GB"],
    ["system", ["pl-PL"], "en", "en-PL"],
    ["system", ["ja-JP"], "en", "en-JP"],
    ["system", ["ja"], "en", "en"],
    ["system", [], "en", "en"],
    ["en", ["pl-PL", "en-US"], "en", "en-US"],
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
    const translate = translator(pl, "pl-PL");
    expect([1, 2, 5, 22, 112].map((count) => translate("wordCount", { count }))).toEqual([
      "1 słowo",
      "2 słowa",
      "5 słów",
      "22 słowa",
      "112 słów",
    ]);
  });
  test("need a count for a plural message", () => {
    // @ts-expect-error a plural message needs its count
    expect(t("en", "wordCount")).toBe("{count} words");
    expect(partial.wordCount.other).toBe("{count} słowa");
  });
});

describe("dates", () => {
  test("keep the system's region when the UI language differs from the system's", () => {
    const time = dateFormat({ timeStyle: "short" });
    expect(time(uiLocale("system", ["pl-PL"])).format(new Date(2026, 10, 30, 22, 3))).toBe("22:03");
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
