import { existsSync, readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import { type Chunk, chunkTranscript, stitch } from "./chunk.ts";
import { LANGUAGES, languageProfiles } from "./language.ts";
import { assertPlausibleCleanup } from "./plausibility.ts";
import { collapseRepeats } from "./rules.ts";
import { dropFinalPeriod } from "./style.ts";

type Dictation = { name: string; text: string; expected: string; alternatives?: string[] };

type ProfileFixtures = {
  plausibility: { input: string; output: string; verdict: string }[];
  finalPeriod: [text: string, expected: string][];
  chunks: { text: string; maxChars: number; chunks: string[] }[];
  stitch: { raw: string; pieces: string[]; outputs: string[]; stitched: string }[];
};

const VERDICTS = ["ok", "chat reply", "number", "negation", "kept only", "added"];

const chars = (text: string) => text.length;

function spans(raw: string, pieces: string[]): Chunk[] {
  let from = 0;
  return pieces.map((text) => {
    const start = raw.indexOf(text, from);
    from = start + text.length;
    return { start, end: from, text };
  });
}

describe.each(LANGUAGES)("%s profile", (language) => {
  const file = new URL(`../fixtures/${language}/profile.json`, import.meta.url);
  const verdicts = languageProfiles[language].corrections.length
    ? [...VERDICTS, "self-correction"]
    : VERDICTS;

  test("lists every hesitation as a filler", () => {
    const { fillers, hesitations } = languageProfiles[language];
    const collapsed = new Set(fillers.map(collapseRepeats));
    expect(hesitations.filter((hesitation) => !collapsed.has(hesitation))).toEqual([]);
  });

  test("has fixtures covering every rule", () => {
    expect(existsSync(file), `add fixtures/${language}/profile.json`).toBe(true);
    const fixtures = JSON.parse(readFileSync(file, "utf8")) as ProfileFixtures;
    expect(new Set(fixtures.plausibility.map(({ verdict }) => verdict))).toEqual(new Set(verdicts));
    expect(fixtures.finalPeriod).not.toHaveLength(0);
    expect(fixtures.chunks).not.toHaveLength(0);
    expect(fixtures.stitch).not.toHaveLength(0);
  });

  if (!existsSync(file)) return;
  const fixtures = JSON.parse(readFileSync(file, "utf8")) as ProfileFixtures;

  test.each(fixtures.plausibility)("judges $input as $verdict", ({ input, output, verdict }) => {
    const check = () => assertPlausibleCleanup(input, output, false, language);
    if (verdict === "ok") expect(check).not.toThrow();
    else expect(check).toThrow(verdict);
  });

  test.each(fixtures.finalPeriod)("finishes %j as %j", (text, expected) => {
    expect(dropFinalPeriod(text, language)).toBe(expected);
  });

  test.each(fixtures.chunks)("chunks $text", ({ text, maxChars, chunks }) => {
    expect(chunkTranscript(text, maxChars, chars, language).map((chunk) => chunk.text)).toEqual(
      chunks,
    );
  });

  test.each(fixtures.stitch)("stitches $raw", ({ raw, pieces, outputs, stitched }) => {
    expect(stitch(raw, spans(raw, pieces), outputs, language)).toBe(stitched);
  });

  const dictationsFile = new URL(`../fixtures/${language}/dictations.json`, import.meta.url);
  if (!existsSync(dictationsFile)) return;
  const dictations = JSON.parse(readFileSync(dictationsFile, "utf8")) as Dictation[];

  test.each(
    dictations.flatMap(({ name, text, expected, alternatives = [] }) =>
      [expected, ...alternatives].map((output) => ({ name, text, output })),
    ),
  )("accepts the correct cleanup of $name", ({ text, output }) => {
    expect(() => assertPlausibleCleanup(text, output, false, language)).not.toThrow();
  });
});
