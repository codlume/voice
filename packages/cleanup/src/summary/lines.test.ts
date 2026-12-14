import { expect, test } from "vite-plus/test";

import {
  citableLine,
  meetingLanguage,
  numberLines,
  type NumberedLine,
  OVERLAP_LINES,
  splitAtPauses,
} from "./lines.ts";

const speakers = [
  { id: "you", label: "You" },
  { id: "s1", label: " Speaker 1 " },
];

test("a line's number is its place in the request, so a blank line leaves a gap", () => {
  const lines = numberLines(
    [
      { speaker: "you", startMs: 0, text: " Hello there. " },
      { speaker: "s1", startMs: 1000, text: "  " },
      { speaker: "s1", startMs: 2000, text: "Hi." },
      { speaker: "s9", startMs: 3000, text: "Who am I?" },
    ],
    speakers,
  );

  expect(lines.map(citableLine)).toEqual([
    "[1] You: Hello there.",
    "[3] Speaker 1: Hi.",
    "[4] s9: Who am I?",
  ]);
});

/** Lines of 99 characters, five seconds apart but for the pauses given by line number. */
const spaced = (count: number, pauses: Record<number, number> = {}): NumberedLine[] => {
  let startMs = 0;
  return Array.from({ length: count }, (_, index) => {
    startMs += pauses[index + 1] ?? 5000;
    return { ref: index + 1, speaker: "you", label: "You", startMs, text: "x".repeat(88) };
  });
};
const tokens = (line: string) => line.length;

test("a part is cut at the longest pause near the even cut and opens with the lines before it", () => {
  const parts = splitAtPauses(spaced(100, { 47: 90_000, 20: 300_000 }), tokens, 5000);

  expect(parts.map((part) => [part[0]!.ref, part.at(-1)!.ref])).toEqual([
    [1, 46],
    [47 - OVERLAP_LINES, 100],
  ]);
});

test("with no pause to prefer, parts are even, and a short meeting is one part", () => {
  const parts = splitAtPauses(spaced(90), tokens, 3000);

  expect(parts.map((part) => part.at(-1)!.ref)).toEqual([30, 60, 90]);
  expect(parts.map((part) => part.length)).toEqual([30, 30 + OVERLAP_LINES, 30 + OVERLAP_LINES]);
  expect(splitAtPauses(spaced(10), tokens, 3000)).toHaveLength(1);
});

test("the meeting's language is the one most of its words are in", () => {
  const polish = { text: "No dobra, to ja się tym zajmę, ale nie wiem, czy już jest gotowe." };
  const english = { text: "Okay, can you put the new search behind a feature flag for us?" };

  expect(meetingLanguage([polish, polish, english])).toBe("pl");
  expect(meetingLanguage([english, { text: "Tak." }])).toBe("en");
  expect(meetingLanguage([{ text: "Mhm." }])).toBeNull();
});
