import { type Language, perLanguage } from "./language.ts";

type CountTokens = (text: string) => number;

export type Chunk = { start: number; end: number; text: string };

const segmenter = (granularity: "sentence" | "word" | "grapheme") => {
  const intl = new Intl.Segmenter(undefined, { granularity });
  return (text: string) => Array.from(intl.segment(text), (s) => s.segment);
};
const sentences = segmenter("sentence");

const charClass = (chars: string) => `[${chars.replaceAll(/[\\\]^-]/g, "\\$&")}]`;

const RULES = perLanguage((profile) => {
  const closers = `${charClass(profile.sentenceClosers)}*`;
  const abbreviations = [
    String.raw`(?<![\p{L}\p{N}_])(?:${profile.abbreviations.midSentence.join("|")})\.`,
    String.raw`(?:\p{L}\.){2,}`,
    ...(profile.abbreviations.ordinalDot ? [String.raw`(?<![\p{L}\p{N}.])\p{N}+\.`] : []),
  ];
  const abbreviationEnd = new RegExp(`(?:${abbreviations.join("|")})${closers}\\s*$`, "iu");
  const joinAbbreviations = (parts: string[]): string[] => {
    const joined: string[] = [];
    for (const part of parts) {
      const previous = joined.at(-1);
      if (previous !== undefined && abbreviationEnd.test(previous))
        joined[joined.length - 1] += part;
      else joined.push(part);
    }
    return joined;
  };
  // UAX #29 does not end a sentence before a lowercase letter, so a lowercase dictation with
  // periods still reads as one sentence to Intl.Segmenter.
  const sentenceEnd = new RegExp(`(?<=[.!?…]${closers}\\s+)(?!\\s)`, "u");
  const clauseSeam = new RegExp(
    String.raw`(?<=[,;:]\s+)(?!\s)|(?<=\s)(?=(?:${profile.clauseWords.join("|")})(?!\p{L}))`,
    "iu",
  );
  const levels: ((text: string) => string[])[] = [
    (text) => sentences(text).flatMap((sentence) => joinAbbreviations(sentence.split(sentenceEnd))),
    (text) => joinAbbreviations(text.split(clauseSeam)),
    segmenter("word"),
    segmenter("grapheme"),
  ];
  return {
    terminalEnd: new RegExp(`([.!?…]+)${closers}\\s*$`, "u"),
    omittedSentenceEnd: new RegExp(`([.!?…]+)${closers}(?=\\s|$)`, "u"),
    seamEnd: new RegExp(`(?:[,;:]+)?(${closers})\\s*$`, "u"),
    abbreviationEnd,
    levels,
    initialWord: new RegExp(
      String.raw`^${charClass(profile.sentenceOpeners)}*([\p{L}\p{N}'’]+)`,
      "u",
    ),
    capitalizedWords: new Set(profile.capitalizedWords),
  };
});
type Rules = (typeof RULES)[Language];

function pieces(
  rules: Rules,
  text: string,
  maxTokens: number,
  countTokens: CountTokens,
  level = 0,
): string[] {
  return rules.levels[level]!(text).flatMap((piece) =>
    countTokens(piece.trim()) > maxTokens && level < rules.levels.length - 1
      ? pieces(rules, piece, maxTokens, countTokens, level + 1)
      : [piece],
  );
}

export function chunkTranscript(
  text: string,
  maxTokens: number,
  countTokens: CountTokens,
  language: Language = "en",
): Chunk[] {
  const rules = RULES[language];
  const chunks: Chunk[] = [];
  for (const line of text.matchAll(/[^\r\n]+/gu)) {
    const parts = pieces(rules, line[0], maxTokens, countTokens);
    let first = 0;
    let offset = line.index;
    while (first < parts.length) {
      const last = fittingEnd(rules, parts, first, maxTokens, countTokens);
      const joined = parts.slice(first, last).join("");
      const start = offset + joined.length - joined.trimStart().length;
      const end = offset + joined.trimEnd().length;
      if (start < end) chunks.push({ start, end, text: text.slice(start, end) });
      offset += joined.length;
      first = last;
    }
  }
  return chunks;
}

function fittingEnd(
  rules: Rules,
  parts: string[],
  start: number,
  maxTokens: number,
  countTokens: CountTokens,
): number {
  const fits = (end: number) => countTokens(parts.slice(start, end).join("").trim()) <= maxTokens;
  let lo = start + 1;
  let hi = parts.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid - 1;
  }
  const abbreviation = rules.abbreviationEnd.exec(parts.slice(start, lo).join(""));
  if (abbreviation && lo < parts.length) {
    while (lo > start + 1 && parts.slice(start, lo).join("").length > abbreviation.index) lo--;
  }
  return lo;
}

export function stitch(
  raw: string,
  chunks: readonly Chunk[],
  outputs: readonly (string | undefined)[],
  language: Language = "en",
): string {
  const rules = RULES[language];
  const kept = chunks.flatMap((chunk, index) =>
    outputs[index] === "" ? [] : [{ index, chunk, output: outputs[index] }],
  );
  let text = "";
  kept.forEach(({ index, chunk, output }, k) => {
    const previous = kept[k - 1];
    const gap = previous ? separator(raw, chunks, previous.index, index) : "";
    const omitted = previous ? raw.slice(previous.chunk.end, chunk.start) : "";
    const rawTerminal = previous
      ? (rules.terminalEnd.exec(previous.chunk.text)?.[1] ??
        rules.omittedSentenceEnd.exec(omitted)?.[1])
      : undefined;
    if (gap && !/[\r\n]/u.test(gap) && rawTerminal && !rules.terminalEnd.test(text))
      text = text.replace(rules.seamEnd, `${rawTerminal}$1`);
    text += gap;
    const continuation =
      previous !== undefined && !/[\r\n]\s*$/u.test(text) && !(gap && rules.terminalEnd.test(text));
    text +=
      output === undefined
        ? chunk.text
        : continuation
          ? lowercaseContinuation(rules, chunk.text, output)
          : output;
  });
  return text;
}

function separator(raw: string, chunks: readonly Chunk[], from: number, to: number): string {
  let selected = "";
  let lineBreaks = 0;
  for (let i = from + 1; i <= to; i++) {
    const gap = raw.slice(chunks[i - 1]!.end, chunks[i]!.start);
    const breaks = (gap.match(/\r\n|[\r\n]/gu) ?? []).length;
    if (breaks > lineBreaks || (breaks === lineBreaks && gap.length > selected.length)) {
      selected = gap;
      lineBreaks = breaks;
    }
  }
  return selected || (to - from > 1 ? " " : "");
}

function lowercaseContinuation(rules: Rules, rawChunk: string, output: string): string {
  const rawWord = rules.initialWord.exec(rawChunk)?.[1];
  if (
    !rawWord ||
    !/^\p{Ll}/u.test(rawWord) ||
    rules.capitalizedWords.has(rawWord.split(/['’]/u)[0]!)
  )
    return output;
  const cleaned = rules.initialWord.exec(output);
  if (cleaned?.[1] !== rawWord[0]!.toUpperCase() + rawWord.slice(1)) return output;
  const offset = cleaned[0].length - cleaned[1].length;
  return output.slice(0, offset) + rawWord + output.slice(offset + cleaned[1].length);
}
