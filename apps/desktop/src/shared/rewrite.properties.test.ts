import fc from "fast-check";
import { describe, expect, test } from "vite-plus/test";

import type { DictionaryEntry } from "./dictionary.ts";
import { finalRewrite, rewrite, type Rewrites } from "./rewrite.ts";
import type { Snippet } from "./snippets.ts";

const fixedSeed = { seed: 20261203, numRuns: 400 };

// Each mark composes with some of the bases (ą, é, ñ, ŏ, й) and stays a separate code point on others.
const MARKS = ["\u0301", "\u0303", "\u0328", "\u0306"];
const mark = fc.constantFrom("", "", ...MARKS);
// Phrases and the text around them use disjoint bases, so filler can never spell a phrase.
const phraseBase = fc.constantFrom("a", "e", "o", "n", "s", "c", "и");
const fillerBase = fc.constantFrom("t", "l", "m", "p", "д");

type Letter = { base: string; mark: string };
type Phrase = readonly (readonly Letter[])[];

const letters = (base: fc.Arbitrary<string>) =>
  fc.array(fc.record({ base, mark }), { minLength: 1, maxLength: 4 });
const anyPhrase: fc.Arbitrary<Phrase> = fc.array(letters(phraseBase), {
  minLength: 1,
  maxLength: 2,
});

const spell = (words: Phrase) =>
  words.map((word) => word.map((l) => l.base + l.mark).join("")).join(" ");

// How a speech model may write a phrase: any letter's case, any whitespace between words, and
// composed or decomposed accents.
type Saying = { upper: readonly boolean[]; gap: string; form: "NFC" | "NFD" };
const saying: fc.Arbitrary<Saying> = fc.record({
  upper: fc.array(fc.boolean(), { minLength: 8, maxLength: 8 }),
  gap: fc.constantFrom(" ", "  ", "\t", "\n"),
  form: fc.constantFrom("NFC", "NFD"),
});
const say = (words: Phrase, { upper, gap, form }: Saying) => {
  let at = 0;
  const cased = words.map((word) =>
    word
      .map((l) => {
        const char = (l.base + l.mark).normalize("NFC");
        return upper[at++ % upper.length] ? char.toUpperCase() : char;
      })
      .join(""),
  );
  return cased.join(gap).normalize(form);
};

const filler = fc
  .tuple(letters(fillerBase), fc.constantFrom("NFC", "NFD"))
  .map(([word, form]) => spell([word]).normalize(form));
const separator = fc.constantFrom(" ", "  ", ", ", ". ", "\n", " - ", "? ", " (");

const entry = (phrase: string, replacement: string | null): DictionaryEntry => ({
  id: phrase,
  phrase,
  replacement,
});
const dictionary = (...entries: DictionaryEntry[]): Rewrites => ({
  dictionary: entries,
  snippets: [],
});
const unchanged = (text: string) => ({
  text,
  html: null,
  snippets: 0,
  dictionaryFixes: 0,
  entireDictation: false,
});

describe("rewrite properties", () => {
  test("generated phrases include accented letters, in both composed and decomposed form", () => {
    const samples = fc.sample(fc.tuple(anyPhrase, saying), { seed: fixedSeed.seed, numRuns: 500 });
    const said = samples.map(([words, how]) => say(words, how));
    expect(said.some((text) => text !== text.normalize("NFD"))).toBe(true);
    expect(said.some((text) => /\p{M}/u.test(text))).toBe(true);
  });

  test("with no rules the text comes back untouched", () => {
    const anyText = fc.oneof(
      fc.string({ unit: "binary" }),
      fc
        .array(
          fc.oneof(
            filler,
            fc.tuple(anyPhrase, saying).map(([w, s]) => say(w, s)),
          ),
          {
            maxLength: 6,
          },
        )
        .map((parts) => parts.join(" ")),
    );
    fc.assert(
      fc.property(anyText, (text) => {
        expect(rewrite(text, dictionary())).toEqual(unchanged(text));
      }),
      fixedSeed,
    );
  });

  test("every saying of a phrase is rewritten once and everything around it is kept", () => {
    const anyToken = fc.oneof(
      fc.record({ kind: fc.constant("hit" as const), how: saying }),
      fc.record({ kind: fc.constant("filler" as const), text: filler }),
    );
    const sample = fc.record({
      words: anyPhrase,
      savedCapital: fc.boolean(),
      savedForm: fc.constantFrom("NFC", "NFD"),
      replacement: fc.constantFrom("none", "fixed", "echo"),
      tokens: fc.array(fc.tuple(anyToken, separator), { maxLength: 6 }),
      lead: fc.constantFrom("", " ", "\n"),
    });
    fc.assert(
      fc.property(sample, ({ words, savedCapital, savedForm, replacement, tokens, lead }) => {
        const lower = spell(words);
        const saved = (savedCapital ? capitalize(lower) : lower).normalize(savedForm);
        // "echo" repeats the phrase: rescanning the output would rewrite it again.
        const replaced = { none: null, fixed: "Zed & <b>", echo: `${lower} ${lower}` }[replacement];
        const written = (said: string) => {
          if (replaced !== null) return replaced;
          if (savedCapital || !/^\p{Lu}/u.test(said)) return saved;
          return capitalize(saved);
        };
        let text = lead;
        let expected = lead;
        let fixes = 0;
        for (const [token, sep] of tokens) {
          const said = token.kind === "hit" ? say(words, token.how) : token.text;
          const out = token.kind === "hit" ? written(said) : said;
          if (token.kind === "hit" && out !== said) fixes += 1;
          text += said + sep;
          expected += out + sep;
        }
        expect(rewrite(text, dictionary(entry(saved, replaced)))).toEqual({
          ...unchanged(expected),
          dictionaryFixes: fixes,
        });
      }),
      fixedSeed,
    );
  });

  test("a phrase and its accent twin each rewrite only their own word", () => {
    const twins = fc
      .array(fc.record({ base: phraseBase, a: mark, b: mark }), { minLength: 1, maxLength: 4 })
      .filter((pairs) => pairs.some(({ a, b }) => a !== b));
    const sample = fc.record({
      pairs: twins,
      saved: fc.constantFrom("a", "b", "both"),
      savedForm: fc.constantFrom("NFC", "NFD"),
      spoken: fc.array(fc.tuple(fc.constantFrom("a", "b"), saying, separator), {
        minLength: 1,
        maxLength: 5,
      }),
    });
    fc.assert(
      fc.property(sample, ({ pairs, saved, savedForm, spoken }) => {
        const twin = {
          a: [pairs.map(({ base, a }) => ({ base, mark: a }))],
          b: [pairs.map(({ base, b }) => ({ base, mark: b }))],
        };
        const replacement = { a: "<A>", b: "<B>" };
        const rules = (saved === "both" ? (["a", "b"] as const) : [saved]).map((side) =>
          entry(spell(twin[side]).normalize(savedForm), replacement[side]),
        );
        let text = "";
        let expected = "";
        for (const [side, how, sep] of spoken) {
          const said = say(twin[side], how);
          text += said + sep;
          expected += (saved === side || saved === "both" ? replacement[side] : said) + sep;
        }
        expect(rewrite(text, dictionary(...rules)).text).toBe(expected);
      }),
      fixedSeed,
    );
  });
});

describe("finalRewrite properties", () => {
  const EXPANSION = "[[signature]]";
  const sample = fc.record({
    words: anyPhrase,
    raw: fc.array(fc.tuple(fc.option(saying, { nil: null }), filler, separator), { maxLength: 4 }),
    cleaned: fc.array(fc.tuple(fc.option(saying, { nil: null }), filler, separator), {
      maxLength: 4,
    }),
  });

  test("cleanup never costs a snippet the raw transcript had", () => {
    fc.assert(
      fc.property(sample, ({ words, raw, cleaned }) => {
        const snippet: Snippet = {
          id: "s",
          trigger: spell(words),
          expansion: EXPANSION,
          expansionHtml: null,
          enabled: true,
        };
        const render = (parts: typeof raw) =>
          parts.map(([how, word, sep]) => (how ? say(words, how) + sep : "") + word + sep).join("");
        const triggers = (parts: typeof raw) => parts.filter(([how]) => how !== null).length;
        const result = finalRewrite(render(raw), render(cleaned), {
          dictionary: [],
          snippets: [snippet],
        });
        const lost = triggers(cleaned) < triggers(raw);
        const kept = lost ? triggers(raw) : triggers(cleaned);
        expect(result.source).toBe(lost ? "raw" : "cleaned");
        expect(result.snippets).toBe(kept);
        expect(result.text.split(EXPANSION).length - 1).toBe(kept);
      }),
      fixedSeed,
    );
  });
});

function capitalize(text: string) {
  return text.replace(/^./u, (first) => first.toUpperCase());
}
