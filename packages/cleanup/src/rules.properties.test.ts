import fc from "fast-check";
import { describe, expect, test } from "vite-plus/test";

import { type Language, LANGUAGES, languageProfiles, perLanguage } from "./language.ts";
import { cleanWithRules } from "./rules.ts";
import { WRITING_STYLES } from "./style.ts";

const fixedSeed = { seed: 20261203, numRuns: 1_000 };

type Token = { kind: "prose" | "caseSensitive" | "hesitation"; text: string };
type Dictation = { language: Language; tokens: Token[]; text: string };

const collapse = (word: string) => word.toLowerCase().replace(/(\p{L})\1{2,}/gu, "$1$1");

const VOCABULARY = perLanguage(({ stopWords, fillers, hesitations }) =>
  [...stopWords, ...fillers.flatMap((filler) => filler.split(" "))].filter(
    (word) => word !== "" && !hesitations.includes(collapse(word)),
  ),
);
const CASE_SENSITIVE = [
  ..."getUserById fetchUser UserService GitHub iOS macOS iPhone JavaScript".split(" "),
  ..."https://example.com/AbC Anna@Example.com Docs/Setup.md API_KEY Node.js #General".split(" "),
];

const CASES = {
  lower: (word: string) => word,
  title: (word: string) => word.charAt(0).toUpperCase() + word.slice(1),
  upper: (word: string) => word.toUpperCase(),
};
const cased = (word: fc.Arbitrary<string>) =>
  fc
    .tuple(word, fc.constantFrom<(keyof typeof CASES)[]>("lower", "title", "upper"))
    .map(([text, casing]) => CASES[casing](text));
const punctuated = (core: fc.Arbitrary<string>) =>
  fc
    .tuple(
      fc.constantFrom("", "", "", "¿", "¡", "("),
      core,
      fc.constantFrom("", "", "", ",", ".", "?", "!", "…", "..."),
    )
    .map((parts) => parts.join(""));

const stretched = (language: Language) =>
  fc
    .tuple(fc.constantFrom(...languageProfiles[language].hesitations), fc.nat(3))
    .map(([hesitation, extra]) =>
      hesitation.replace(/(\p{L})\1/u, (run) => run + run.charAt(0).repeat(extra)),
    );

const token = (language: Language, withHesitations: boolean) =>
  fc.oneof(
    {
      weight: 5,
      arbitrary: punctuated(cased(fc.constantFrom(...VOCABULARY[language]))).map((text): Token => ({
        kind: "prose",
        text,
      })),
    },
    {
      weight: 2,
      arbitrary: punctuated(fc.constantFrom(...CASE_SENSITIVE)).map((text): Token => ({
        kind: "caseSensitive",
        text,
      })),
    },
    {
      weight: withHesitations ? 2 : 0,
      arbitrary: punctuated(cased(stretched(language))).map((text): Token => ({
        kind: "hesitation",
        text,
      })),
    },
  );

const TIDY = fc.constantFrom(" ", " ", " ", " ", "\n", "\n\n");
const MESSY = fc.constantFrom(" ", " ", "  ", "\t", "\n", "\n\n", "\n\n\n", " \n \n ", "\n\n\n\n");

const dictation = (
  separator: fc.Arbitrary<string>,
  withHesitations: boolean,
  edge: fc.Arbitrary<string> = fc.constant(""),
) =>
  fc.constantFrom(...LANGUAGES).chain((language) =>
    fc
      .tuple(
        edge,
        fc.array(fc.tuple(separator, token(language, withHesitations)), {
          minLength: 1,
          maxLength: 20,
        }),
        edge,
      )
      .map(([before, pairs, after]): Dictation => ({
        language,
        tokens: pairs.map(([, item]) => item),
        text:
          before + pairs.map(([gap, item], i) => (i === 0 ? "" : gap) + item.text).join("") + after,
      })),
  );
const messy = dictation(MESSY, true, MESSY);
const style = fc.constantFrom(...WRITING_STYLES);

const words = (text: string) =>
  text
    .split(/\s+/u)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").toLowerCase())
    .filter((word) => word !== "")
    .toSorted();

describe("cleanWithRules", () => {
  test("Very casual keeps case-sensitive tokens and lowercases the prose around them", () => {
    fc.assert(
      fc.property(dictation(fc.constant(" "), false), ({ language, tokens, text }) => {
        const expected = tokens
          .map((item) => (item.kind === "caseSensitive" ? item.text : item.text.toLowerCase()))
          .join(" ");
        expect([expected, expected.replace(/\.$/u, "")]).toContain(
          cleanWithRules(text, "veryCasual", language),
        );
      }),
      fixedSeed,
    );
  });

  test("keeps every word except the hesitations", () => {
    fc.assert(
      fc.property(messy, style, ({ language, tokens, text }, writingStyle) => {
        const spoken = tokens.filter((item) => item.kind !== "hesitation");
        expect(words(cleanWithRules(text, writingStyle, language))).toEqual(
          words(spoken.map((item) => item.text).join(" ")),
        );
      }),
      fixedSeed,
    );
  });

  test("is idempotent", () => {
    fc.assert(
      fc.property(messy, style, ({ language, text }, writingStyle) => {
        const once = cleanWithRules(text, writingStyle, language);
        expect(cleanWithRules(once, writingStyle, language)).toBe(once);
      }),
      fixedSeed,
    );
  });

  test("never leaves edge whitespace or three newlines in a row", () => {
    fc.assert(
      fc.property(messy, style, ({ language, text }, writingStyle) => {
        const cleaned = cleanWithRules(text, writingStyle, language);
        expect(cleaned).toBe(cleaned.trim());
        expect(cleaned).not.toMatch(/\n{3}/u);
      }),
      fixedSeed,
    );
  });

  test("formal changes nothing without hesitations", () => {
    fc.assert(
      fc.property(dictation(TIDY, false), ({ language, text }) => {
        expect(cleanWithRules(text, "formal", language)).toBe(text);
      }),
      fixedSeed,
    );
  });
});
