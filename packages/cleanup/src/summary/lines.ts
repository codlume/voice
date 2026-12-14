import { detectLanguage } from "../detect.ts";
import type { Language } from "../language.ts";
import { countWords } from "../words.ts";
import type { LineRef, Speaker, SpeakerId, TranscriptLine } from "./provider.ts";

/** A spoken line under the number the model cites it by. */
export type NumberedLine = {
  ref: LineRef;
  speaker: SpeakerId;
  label: string;
  startMs: number;
  text: string;
};

/** Blank lines get no number of their own, so a ref always indexes the request's `lines`. */
export function numberLines(
  lines: readonly TranscriptLine[],
  speakers: readonly Speaker[],
): NumberedLine[] {
  const labelOf = new Map(speakers.map((speaker) => [speaker.id, speaker.label.trim()]));
  return lines.flatMap((line, index) =>
    line.text.trim() === ""
      ? []
      : [
          {
            ref: index + 1,
            speaker: line.speaker,
            label: labelOf.get(line.speaker) ?? line.speaker,
            startMs: line.startMs,
            text: line.text.trim(),
          },
        ],
  );
}

export const spokenLine = ({ label, text }: NumberedLine) => `${label}: ${text}`;

/** The number costs about 12% more prompt tokens than the plain line (measured, Gemma's tokenizer). */
export const citableLine = (line: NumberedLine) => `[${line.ref}] ${spokenLine(line)}`;

/** A decision that straddles a cut is whole in the later part; merging by evidence removes the repeat. */
export const OVERLAP_LINES = 8;

const CUT_SLACK = 0.15;

/**
 * Where parts of about equal size begin, each cut at the longest pause within 15% of the even
 * cut: a pause is where a subject most likely ends, and finding it costs no model step.
 */
export function cutAtPauses(
  lines: readonly NumberedLine[],
  tokens: (text: string) => number,
  max: number,
): number[] {
  const costs = lines.map((line) => tokens(citableLine(line)) + 1);
  const total = costs.reduce((sum, cost) => sum + cost, 0);
  const count = Math.max(1, Math.ceil(total / max));
  const target = total / count;
  const cuts: number[] = [];
  let used = 0;
  let best: { at: number; pauseMs: number; off: number } | null = null;
  for (let at = 1; at < lines.length && cuts.length < count - 1; at++) {
    used += costs[at - 1]!;
    const goal = target * (cuts.length + 1);
    if (used < goal - target * CUT_SLACK) continue;
    const pauseMs = lines[at]!.startMs - lines[at - 1]!.startMs;
    const off = Math.abs(used - goal);
    if (best === null || pauseMs > best.pauseMs || (pauseMs === best.pauseMs && off < best.off)) {
      best = { at, pauseMs, off };
    }
    if (used + costs[at]! > goal + target * CUT_SLACK) {
      cuts.push(best.at);
      best = null;
    }
  }
  return cuts;
}

/** The lines cut at pauses into parts. Every part after the first opens with the lines before its cut. */
export function splitAtPauses(
  lines: readonly NumberedLine[],
  tokens: (text: string) => number,
  max: number,
): NumberedLine[][] {
  const bounds = [0, ...cutAtPauses(lines, tokens, max), lines.length];
  return bounds
    .slice(1)
    .map((end, index) =>
      lines.slice(index === 0 ? 0 : Math.max(0, bounds[index]! - OVERLAP_LINES), end),
    );
}

/** The language most of the meeting's words are in, so a few English lines do not turn a Polish summary English. */
export function meetingLanguage(lines: readonly Pick<TranscriptLine, "text">[]): Language | null {
  const words = new Map<Language, number>();
  for (const { text } of lines) {
    const language = detectLanguage(text);
    if (language) words.set(language, (words.get(language) ?? 0) + countWords(text));
  }
  return [...words].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
