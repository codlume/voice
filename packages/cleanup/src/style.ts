import { type Language, perLanguage, profiledLanguage } from "./language.ts";

export const WRITING_STYLES = ["formal", "casual", "veryCasual"] as const;
export type WritingStyle = (typeof WRITING_STYLES)[number];
export const LAYOUTS = ["general", "email"] as const;
export type CleanupStyle = { style: WritingStyle; layout: (typeof LAYOUTS)[number] };

type Finish = { chunk(text: string): string; last(text: string, language: string): string };

const CASE_SENSITIVE = /:\/\/|[/@_=#]|\.[\p{L}\p{N}]{2,}|\p{Ll}\p{Lu}/u;

const same = (text: string) => text;
const lowercase = (text: string) =>
  text.replace(/\S+/gu, (token) => (CASE_SENSITIVE.test(token) ? token : token.toLowerCase()));

const FINISHES: Record<WritingStyle, Finish> = {
  formal: { chunk: same, last: same },
  casual: { chunk: same, last: dropFinalPeriod },
  veryCasual: { chunk: lowercase, last: dropFinalPeriod },
};

export function finishOutputs(
  style: WritingStyle,
  outputs: readonly (string | undefined)[],
  language: Language = "en",
): (string | undefined)[] {
  const { chunk, last } = FINISHES[style];
  const finished = outputs.map((output) => (output === undefined ? undefined : chunk(output)));
  const end = finished.findLastIndex((output) => output !== "");
  const ending = finished[end];
  if (ending !== undefined) finished[end] = last(ending, language);
  return finished;
}

export function finishText(style: WritingStyle, text: string, language: string = "en"): string {
  const { chunk, last } = FINISHES[style];
  return last(chunk(text), language);
}

const INITIALISM = String.raw`(?:\p{L}\.){2,}`;
const endingWith = (endings: readonly string[]) =>
  new RegExp(String.raw`(?:^|[^\p{L}\p{N}.])(?:${endings.join("|")})$`, "iu");

const ABBREVIATION_END = perLanguage(({ abbreviations }) =>
  endingWith([
    INITIALISM,
    String.raw`(?:${abbreviations.final.join("|")})\.`,
    ...(abbreviations.ordinalDot ? [String.raw`\p{N}+\.`] : []),
  ]),
);
const INITIALISM_END = endingWith([INITIALISM]);

export function dropFinalPeriod(text: string, language: string = "en"): string {
  const profiled = profiledLanguage(language);
  const abbreviationEnd = profiled ? ABBREVIATION_END[profiled] : INITIALISM_END;
  return /[^.]\.$/u.test(text) && !abbreviationEnd.test(text) ? text.slice(0, -1) : text;
}
