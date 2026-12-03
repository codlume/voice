import fc from "fast-check";
import { describe, test } from "vite-plus/test";

import { type Chunk, chunkTranscript, stitch } from "./chunk.ts";
import { type Language, LANGUAGES } from "./language.ts";
import { countWords } from "./words.ts";

const fixedSeed = { seed: 20261203, numRuns: 400 };

const WORDS: Record<Language, string[]> = {
  en: [
    ..."call ada the release notes friday we ship and then because which i'll doesn't".split(" "),
    ..."Ada Bob GitHub API I'll Monday Dr. Mr. e.g. i.e. U.S. etc. p.m. a.m. vs.".split(" "),
  ],
  pl: [
    ..."zadzwoń do ani jutro spotkanie że bo więc i ale żółć Łódź".split(" "),
    ..."np. tzn. ul. godz. itd. dr. św.".split(" "),
  ],
  de: [
    ..."ruf ada morgen an und aber weil dass über Straße Besprechung Grüße".split(" "),
    ..."z.B. bzw. usw. Nr. Dr. 3. 12.".split(" "),
  ],
  es: [
    ..."llamar a ana mañana reunión señor pero porque cuando y que ¿qué está?".split(" "),
    ..."Sr. Sra. Uds. pág. aprox. etc.".split(" "),
  ],
};
const SHARED = [
  ..."3 42 2026 3.5 12:30 1,000 10/12/2026 👍🏽".split(" "),
  "example.com/path?foo=bar",
  "https://voice.app/a.b",
  "ada@example.com",
];
const OPENERS = [...Array<string>(6).fill(""), "(", '"', "„", "¿", "«"];
const CLOSERS = [...Array<string>(10).fill(""), ...', , . ? ! … ; : ." ) »'.split(" ")];
const GAPS = [..." ".repeat(12), "  ", "\t", "\n", "\r\n", "\n\n", " \n "];

const transcript = (language: Language) =>
  fc
    .tuple(
      fc.constantFrom("", " ", "\n  "),
      fc.array(
        fc.tuple(
          fc.constantFrom(...OPENERS),
          fc.constantFrom(...WORDS[language], ...SHARED),
          fc.constantFrom(...CLOSERS),
          fc.constantFrom(...GAPS),
        ),
        { maxLength: 80, size: "max" },
      ),
    )
    .map(([lead, tokens]) => lead + tokens.flat().join(""));

const dictation = fc
  .constantFrom(...LANGUAGES)
  .chain((language) => fc.record({ language: fc.constant(language), raw: transcript(language) }));

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const isOneGrapheme = (text: string) => Array.from(graphemes.segment(text)).length === 1;
const chars = (text: string) => text.length;
const tokenizers = { words: countWords, chars };

describe("chunkTranscript", () => {
  test("chunks are ordered trimmed single-line slices that cover every visible character once", () => {
    fc.assert(
      fc.property(dictation, fc.integer({ min: 0, max: 80 }), ({ language, raw }, maxTokens) => {
        const chunks = chunkTranscript(raw, maxTokens, chars, language);
        const owners = Array.from({ length: raw.length }, () => 0);
        let previousEnd = 0;
        for (const { start, end, text } of chunks) {
          if (!(previousEnd <= start && start < end)) return false;
          if (text !== raw.slice(start, end) || text !== text.trim() || /[\r\n]/u.test(text))
            return false;
          for (let i = start; i < end; i++) owners[i]!++;
          previousEnd = end;
        }
        return owners.every((count, i) => count === 1 || /\s/u.test(raw[i]!));
      }),
      fixedSeed,
    );
  });

  test("every chunk fits the budget unless it is a single grapheme", () => {
    fc.assert(
      fc.property(
        dictation,
        fc.constantFrom("words" as const, "chars" as const),
        fc.integer({ min: 0, max: 40 }),
        ({ language, raw }, tokenizer, maxTokens) => {
          const count = tokenizers[tokenizer];
          return chunkTranscript(raw, maxTokens, count, language).every(
            ({ text }) => count(text) <= maxTokens || isOneGrapheme(text),
          );
        },
      ),
      fixedSeed,
    );
  });

  test("a word budget of at least one is never exceeded", () => {
    fc.assert(
      fc.property(dictation, fc.integer({ min: 1, max: 20 }), ({ language, raw }, maxTokens) =>
        chunkTranscript(raw, maxTokens, countWords, language).every(
          ({ text }) => countWords(text) <= maxTokens,
        ),
      ),
      fixedSeed,
    );
  });
});

const chunked = fc
  .tuple(dictation, fc.integer({ min: 0, max: 60 }))
  .map(([{ language, raw }, maxTokens]) => ({
    language,
    raw,
    chunks: chunkTranscript(raw, maxTokens, chars, language),
  }));

const capitalize = (text: string) => text[0]!.toUpperCase() + text.slice(1);
const EDITS = {
  keep: () => undefined,
  drop: () => "",
  capitalize,
  unterminate: (text: string) => capitalize(text).replace(/[.!?…]+$/u, ""),
  comma: (text: string) => `${text.replace(/[.!?…]+$/u, "")},`,
  quoted: (text: string) => `"${capitalize(text)}," `,
  whitespace: () => " ",
} satisfies Record<string, (text: string) => string | undefined>;
const edit = fc.oneof(
  fc.constantFrom(...(Object.keys(EDITS) as (keyof typeof EDITS)[])),
  transcript("en").map((phrase) => ({ phrase })),
);
const apply = (chunk: Chunk, e: keyof typeof EDITS | { phrase: string }) =>
  typeof e === "string" ? EDITS[e](chunk.text) : e.phrase;

// Stitching may restore a seam's sentence end over trailing [,;:], closers and whitespace, and
// may change the case of an output's first word; nothing else of an output may go missing.
const SEAM_TAIL = /[,;:"'“‘”’)\]«»\s]+$/u;

describe("stitch", () => {
  test("keeping every chunk reproduces the trimmed transcript", () => {
    fc.assert(
      fc.property(chunked, ({ language, raw, chunks }) => {
        const expected = chunks.length ? raw.trim() : "";
        const stitched = (outputs: (string | undefined)[]) =>
          stitch(raw, chunks, outputs, language);
        return (
          stitched(chunks.map(() => undefined)) === expected &&
          stitched(chunks.map(({ text }) => text)) === expected
        );
      }),
      fixedSeed,
    );
  });

  test("never loses a non-empty output and keeps outputs in order", () => {
    fc.assert(
      fc.property(chunked, fc.array(edit, { minLength: 1 }), ({ language, raw, chunks }, edits) => {
        const outputs = chunks.map((chunk, i) => apply(chunk, edits[i % edits.length]!));
        const stitched = stitch(raw, chunks, outputs, language).toUpperCase();
        let from = 0;
        for (const [i, output] of outputs.entries()) {
          const kept = (output ?? chunks[i]!.text).replace(SEAM_TAIL, "").toUpperCase();
          if (kept === "") continue;
          const at = stitched.indexOf(kept, from);
          if (at < 0) return false;
          from = at + kept.length;
        }
        return true;
      }),
      fixedSeed,
    );
  });

  test("dropping every output leaves nothing", () => {
    fc.assert(
      fc.property(chunked, ({ language, raw, chunks }) => {
        const outputs = chunks.map(() => "");
        return stitch(raw, chunks, outputs, language) === "";
      }),
      fixedSeed,
    );
  });
});
