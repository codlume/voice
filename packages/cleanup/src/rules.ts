import { perLanguage, profiledLanguage } from "./language.ts";
import { finishText, type WritingStyle } from "./style.ts";

const HESITATIONS = perLanguage(({ hesitations }) => new Set(hesitations));
const NO_HESITATIONS: ReadonlySet<string> = new Set();

const EDGES = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su;
const SENTENCE_END = /[.!?…]$/u;

export const collapseRepeats = (word: string) =>
  word.toLowerCase().replace(/(\p{L})\1{2,}/gu, "$1$1");

const capitalize = (token: string) =>
  token.replace(
    /^([^\p{L}\p{N}]*)(\p{Ll})/u,
    (_, lead: string, letter: string) => lead + letter.toUpperCase(),
  );

function removeHesitations(line: string, hesitations: ReadonlySet<string>): string {
  const kept: string[] = [];
  let dropped = false;
  let capitalizeNext = false;
  let opener = "";
  for (const token of line.split(/\s+/u)) {
    if (token === "") continue;
    const [, lead = "", core = "", trail = ""] = EDGES.exec(token) ?? [];
    const previous = kept.at(-1);
    const isUnit = previous !== undefined && /\p{N}$/u.test(previous);
    if (!hesitations.has(collapseRepeats(core)) || isUnit) {
      const word = opener + token;
      kept.push(capitalizeNext ? capitalize(word) : word);
      opener = "";
      capitalizeNext = false;
      continue;
    }
    dropped = true;
    if ((previous === undefined || SENTENCE_END.test(previous)) && /^\p{Lu}/u.test(core)) {
      capitalizeNext = true;
    }
    opener += lead.replace(/[^¿¡]/gu, "");
    const end = /[.!?…]+/u.exec(trail)?.[0];
    if (end && previous !== undefined) {
      if (/[\p{L}\p{N}]$/u.test(previous)) kept[kept.length - 1] = previous + end;
      else if (/[,;:]$/u.test(previous)) kept[kept.length - 1] = previous.slice(0, -1) + end;
    }
  }
  return dropped ? kept.join(" ") : line;
}

export function cleanWithRules(raw: string, style: WritingStyle, language: string): string {
  const profiled = profiledLanguage(language);
  const hesitations = profiled ? HESITATIONS[profiled] : NO_HESITATIONS;
  const text = raw
    .split("\n")
    .flatMap((line) => {
      const cleaned = removeHesitations(line, hesitations);
      return cleaned === "" && line.trim() !== "" ? [] : [cleaned];
    })
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
  return finishText(style, text, language);
}
