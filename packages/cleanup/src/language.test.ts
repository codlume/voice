import { existsSync, readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import { type Chunk, chunkTranscript, stitch } from "./chunk.ts";
import { type Language, languageProfiles } from "./language.ts";
import { assertPlausibleCleanup } from "./plausibility.ts";
import { dropFinalPeriod } from "./style.ts";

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

describe.each(Object.keys(languageProfiles) as Language[])("%s profile", (language) => {
  const file = new URL(`../fixtures/${language}/profile.json`, import.meta.url);

  test("has fixtures covering every rule", () => {
    expect(existsSync(file), `add fixtures/${language}/profile.json`).toBe(true);
    const fixtures = JSON.parse(readFileSync(file, "utf8")) as ProfileFixtures;
    expect(new Set(fixtures.plausibility.map(({ verdict }) => verdict))).toEqual(new Set(VERDICTS));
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
});
