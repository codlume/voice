import fc from "fast-check";
import { describe, expect, test } from "vite-plus/test";

import {
  dictionaryEntry,
  dictionaryProblem,
  parseDictionary,
  type DictionaryEntry,
} from "./dictionary.ts";
import type { Snippet } from "./snippets.ts";

const fixedSeed = { seed: 20261203, numRuns: 1_000 };

// Each mark composes with some of the bases (ą, é, ñ, ŏ, й) and stays a separate code point on others.
const MARKS = ["\u0301", "\u0303", "\u0328", "\u0306"];
const mark = fc.constantFrom("", "", ...MARKS);
const anyBase = fc.constantFrom("a", "e", "o", "n", "s", "c", "и");

type Letter = { base: string; mark: string };
type Phrase = readonly (readonly Letter[])[];

const anyPhrase: fc.Arbitrary<Phrase> = fc.array(
  fc.array(fc.record({ base: anyBase, mark }), { minLength: 1, maxLength: 4 }),
  { minLength: 1, maxLength: 3 },
);
const spell = (words: Phrase) =>
  words.map((word) => word.map((l) => l.base + l.mark).join("")).join(" ");

const twins = fc
  .array(fc.array(fc.record({ base: anyBase, a: mark, b: mark }), { minLength: 1, maxLength: 4 }), {
    minLength: 1,
    maxLength: 3,
  })
  .filter((words) => words.some((word) => word.some(({ a, b }) => a !== b)))
  .map((words) => ({
    a: spell(words.map((word) => word.map(({ base, a }) => ({ base, mark: a })))),
    b: spell(words.map((word) => word.map(({ base, b }) => ({ base, mark: b })))),
  }));

const anyForm = fc.constantFrom("NFC", "NFD");
const word = (phrase: string): DictionaryEntry => ({ id: phrase, phrase, replacement: null });
const trigger = (phrase: string): Snippet => ({
  id: phrase,
  trigger: phrase,
  expansion: "expanded",
  expansionHtml: null,
  enabled: true,
});

describe("dictionaryProblem properties", () => {
  test("phrases that differ only in accents are separate entries", () => {
    fc.assert(
      fc.property(twins, anyForm, anyForm, ({ a, b }, formA, formB) => {
        const saved = a.normalize(formA);
        const added = word(b.normalize(formB));
        expect(dictionaryProblem(added, [], [])).toBeNull();
        expect(dictionaryProblem(added, [word(saved)], [])).toBeNull();
        expect(dictionaryProblem(added, [], [trigger(saved)])).toBeNull();
      }),
      fixedSeed,
    );
  });

  test("phrases that differ only in case, spacing, or Unicode form are the same entry", () => {
    const variant = fc.record({
      upper: fc.array(fc.boolean(), { minLength: 12, maxLength: 12 }),
      gap: fc.constantFrom(" ", "  ", "\t", " \n "),
      pad: fc.constantFrom("", " ", "  "),
      form: anyForm,
    });
    fc.assert(
      fc.property(anyPhrase, variant, (words, { upper, gap, pad, form }) => {
        const saved = spell(words);
        let at = 0;
        const typed = words
          .map((w) =>
            w
              .map((l) => {
                const char = (l.base + l.mark).normalize("NFC");
                return upper[at++ % upper.length] ? char.toUpperCase() : char;
              })
              .join(""),
          )
          .join(gap)
          .normalize(form);
        const added = word(pad + typed + pad);
        expect(dictionaryProblem(added, [], [])).toBeNull();
        expect(dictionaryProblem(added, [word(saved)], [])?.field).toBe("phrase");
        expect(dictionaryProblem(added, [], [trigger(saved)])?.field).toBe("phrase");
      }),
      fixedSeed,
    );
  });
});

// A stored record and what loading it should give: null when the record must be dropped.
type Stored = { raw: unknown; loads: DictionaryEntry | null };

const PAD = fc.constantFrom("", " ", "\t", "\n", "\u00a0");
const phraseField = fc.oneof(
  {
    weight: 4,
    arbitrary: fc.tuple(PAD, anyPhrase, PAD).map(([l, w, r]) => [l + spell(w) + r, spell(w)]),
  },
  {
    weight: 1,
    arbitrary: fc.constantFrom(["", null], ["  ", null], ["?!", null], ["a".repeat(101), null]),
  },
  { weight: 1, arbitrary: fc.constantFrom([undefined, null], [3, null]) },
) as fc.Arbitrary<[unknown, string | null]>;
const replacementField = fc.constantFrom<[unknown, { value: string | null } | null]>(
  [undefined, { value: null }],
  [null, { value: null }],
  ["", { value: null }],
  [" \n ", { value: null }],
  [" by the way ", { value: "by the way" }],
  ["y".repeat(500), { value: "y".repeat(500) }],
  ["y".repeat(501), null],
  [42, null],
);
const idField = fc.constantFrom<[unknown, boolean]>(
  ["1", true],
  ["2", true],
  ["3", true],
  [7, false],
  [undefined, false],
);

const stored: fc.Arbitrary<Stored> = fc
  .tuple(idField, phraseField, replacementField)
  .map(([[id, idOk], [phrase, cleanPhrase], [replacement, cleanReplacement]]) => {
    const raw: Record<string, unknown> = {};
    if (id !== undefined) raw.id = id;
    if (phrase !== undefined) raw.phrase = phrase;
    if (replacement !== undefined) raw.replacement = replacement;
    const ok = idOk && cleanPhrase !== null && cleanReplacement !== null;
    return {
      raw,
      loads: ok
        ? { id: id as string, phrase: cleanPhrase, replacement: cleanReplacement.value }
        : null,
    };
  });

const junk = fc.oneof(fc.constant(null), fc.integer(), fc.string(), fc.array(fc.integer()));
const records = fc.array(
  fc.oneof(
    { weight: 4, arbitrary: stored },
    { weight: 1, arbitrary: junk.map((raw) => ({ raw, loads: null })) },
  ),
  { maxLength: 8 },
);
const anyInput = fc.oneof(
  records.map((list) => list.map(({ raw }) => raw)),
  fc.anything(),
  fc.array(fc.anything()),
);

describe("parseDictionary properties", () => {
  test("keeps the first valid record for each id, cleaned, and drops the rest", () => {
    fc.assert(
      fc.property(records, (list) => {
        const expected: DictionaryEntry[] = [];
        for (const { loads } of list) {
          if (loads !== null && !expected.some((e) => e.id === loads.id)) expected.push(loads);
        }
        expect(parseDictionary(list.map(({ raw }) => raw))).toEqual(expected);
      }),
      fixedSeed,
    );
  });

  test("never throws, and every loaded entry is unique by id, trimmed, and valid", () => {
    fc.assert(
      fc.property(anyInput, (input) => {
        const loaded = parseDictionary(input);
        expect(new Set(loaded.map((e) => e.id)).size).toBe(loaded.length);
        for (const entry of loaded) {
          expect(entry.phrase).toBe(entry.phrase.trim());
          expect(entry.replacement === null || entry.replacement.trim() !== "").toBe(true);
          expect(dictionaryProblem(entry, [], [])).toBeNull();
        }
      }),
      fixedSeed,
    );
  });

  test("loading what was loaded changes nothing", () => {
    fc.assert(
      fc.property(anyInput, (input) => {
        const once = parseDictionary(input);
        expect(parseDictionary(once)).toEqual(once);
      }),
      fixedSeed,
    );
  });
});

describe("dictionaryEntry properties", () => {
  test("trims both fields, reads a blank replacement as a word, and is stable", () => {
    const text = fc.tuple(PAD, fc.string(), PAD).map(([l, s, r]) => l + s + r);
    fc.assert(
      fc.property(fc.string(), text, fc.option(text, { nil: null }), (id, phrase, replacement) => {
        const entry = dictionaryEntry({ id, phrase, replacement });
        const trimmed = replacement?.trim() ?? "";
        expect(entry).toEqual({
          id,
          phrase: phrase.trim(),
          replacement: trimmed === "" ? null : trimmed,
        });
        expect(dictionaryEntry(entry)).toEqual(entry);
      }),
      fixedSeed,
    );
  });
});
