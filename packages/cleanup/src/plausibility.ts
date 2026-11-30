import { type Language, perLanguage } from "./language.ts";

export const MAX_OUTPUT_RATIO = 3;

const RULES = perLanguage((profile) => {
  const { numbers } = profile;
  const numberWords = new Map([...numbers.cardinals, ...numbers.ordinals]);
  const multiWord = [...profile.fillers, ...profile.spokenSymbols].filter((entry) =>
    entry.includes(" "),
  );
  const phrases: Record<string, string> = {
    ...Object.fromEntries(multiWord.map((phrase) => [phrase, ""])),
    ...profile.phrases,
  };
  return {
    chatOpeners: profile.chatOpeners,
    fillers: new Set(profile.fillers),
    spokenSymbols: new Set(profile.spokenSymbols),
    numberFormatWords: new Set(profile.numberFormatWords),
    numberWords,
    ordinals: numbers.ordinals,
    betweenDigits: numbers.betweenDigits,
    joiners: new Set(numbers.joiners),
    pronounsAfterOrdinal: new Set(numbers.pronounsAfterOrdinal),
    negations: new Set(profile.negations),
    contractions: profile.contractions.flatMap(({ stems, suffixes }) => {
      const stemSet = new Set(stems);
      return Object.entries(suffixes).map(([suffix, written]) => ({
        stems: stemSet,
        suffix,
        written,
      }));
    }),
    contractionStemSpellings: profile.contractionStemSpellings,
    spellings: new Map(Object.entries(profile.spellings)),
    phrases,
    phrase: new RegExp(` (?:${Object.keys(phrases).join("|")})(?= )`, "g"),
    ordinalSuffix: new RegExp(
      String.raw`(?<=\p{N})(?:${numbers.ordinalSuffixes.join("|")})(?!\p{L})`,
      "gu",
    ),
    decimalWord: ` ${numbers.decimalWord} `,
    singleLetterWords: new Set(profile.singleLetterWords),
    ...profile.thresholds,
  };
});
type Rules = (typeof RULES)[Language];

const isNumber = (rules: Rules, word: string) =>
  rules.numberWords.has(word) || /^\p{N}+$/u.test(word);

function spokenNumbersAsDigits(rules: Rules, words: string[]): string[] {
  const found: string[] = [];
  let total = 0;
  let group = 0;
  let open = false;
  let accepts: "any" | "unit" | "none" = "any";
  const flush = (keep = true) => {
    if (open && keep) found.push(String(total + group));
    total = group = 0;
    open = false;
    accepts = "any";
  };
  words.forEach((word, i) => {
    const next = words[i + 1] ?? "";
    if (/^\p{N}+$/u.test(word)) {
      flush();
      if ((rules.numberWords.get(next) ?? 0) >= 100) {
        group = Number(word);
        open = true;
      } else found.push(word);
      return;
    }
    const between = rules.betweenDigits.get(word);
    if (between && isNumber(rules, words[i - 1] ?? "") && isNumber(rules, next)) {
      flush();
      found.push(between);
      return;
    }
    if (rules.joiners.has(word) && accepts === "any" && rules.numberWords.has(next)) return;
    if (rules.pronounsAfterOrdinal.has(word) && rules.ordinals.has(words[i - 1] ?? "")) return;
    const value = rules.numberWords.get(word);
    if (value === undefined) {
      flush();
      return;
    }
    if (value >= 100) {
      if (value === 100) group = (group || 1) * 100;
      else {
        total += (group || 1) * value;
        group = 0;
      }
      accepts = "any";
    } else {
      const fits = accepts === "any" || (accepts === "unit" && value < 10);
      if (!fits) flush();
      group += value;
      accepts = value < 20 ? "none" : "unit";
    }
    open = true;
    if (rules.ordinals.has(word)) flush(false);
  });
  flush();
  return found;
}

function outputNumbersSpellInputDigits(input: string[], output: string[]): boolean {
  const target = input.join("");
  let reached = new Set([0]);
  for (const number of output) {
    const next = new Set(reached);
    for (const at of reached) if (target.startsWith(number, at)) next.add(at + number.length);
    reached = next;
  }
  return reached.has(target.length);
}

// A dropped or added negation flips the meaning while keeping almost every word. A false start
// such as "i don't i don't think" says it once.
const negations = (rules: Rules, words: string[]) =>
  withoutFalseStarts(words).filter((word) => rules.negations.has(word)).length;

function expandContraction(rules: Rules, word: string): string | undefined {
  for (const { stems, suffix, written } of rules.contractions) {
    if (!word.endsWith(suffix)) continue;
    const stem = word.slice(0, -suffix.length);
    if (stems.has(stem)) return `${rules.contractionStemSpellings[stem] ?? stem} ${written}`;
  }
  return undefined;
}

const INITIALISM_DOT = /(?<!\p{L})(\p{L})\.(?=\p{L}(?!\p{L}))/gu;
const THOUSANDS_COMMA = /(?<=\p{N}),(?=\p{N}{3}(?!\p{N}))/gu;
const DECIMAL_POINT = /(?<=\p{N})\.(?=\p{N})/gu;
const LETTER_DIGIT_BOUNDARY = /(?<=\p{N})(?=\p{L})|(?<=\p{L})(?=\p{N})/gu;

function normalize(rules: Rules, text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .replaceAll(/['’]/g, "")
    .replaceAll(INITIALISM_DOT, "$1")
    .replaceAll(rules.ordinalSuffix, "")
    .replaceAll(THOUSANDS_COMMA, "")
    .replaceAll(DECIMAL_POINT, rules.decimalWord)
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .replaceAll(LETTER_DIGIT_BOUNDARY, " ")
    .trim();
}

function joinSpelledLetters(rules: Rules, tokens: string[]): string[] {
  const joined: string[] = [];
  let run: string[] = [];
  const flush = () => {
    const stutter =
      rules.singleLetterWords.has(run[0]!) && run.every((letter) => letter === run[0]);
    if (run.length > 1 && !stutter) joined.push(run.join(""));
    else joined.push(...run);
    run = [];
  };
  for (const token of tokens) {
    if (/^\p{L}$/u.test(token)) run.push(token);
    else {
      flush();
      joined.push(token);
    }
  }
  flush();
  return joined;
}

function spokenWords(rules: Rules, text: string): string[] {
  const tokens = ` ${normalize(rules, text)} `
    .replaceAll(rules.phrase, (match) => ` ${rules.phrases[match.slice(1)]}`)
    .split(" ")
    .filter(Boolean);
  return joinSpelledLetters(rules, tokens).flatMap((word) =>
    (rules.spellings.get(word) ?? expandContraction(rules, word) ?? word).split(" "),
  );
}

function contentWords(rules: Rules, text: string): string[] {
  return spokenWords(rules, text).filter(
    (word) =>
      !rules.fillers.has(word) &&
      !rules.spokenSymbols.has(word) &&
      !rules.numberFormatWords.has(word) &&
      !isNumber(rules, word),
  );
}

function withoutFalseStarts(tokens: string[]): string[] {
  const kept: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const repeat = [4, 3, 2, 1].find(
      (n) =>
        i + 2 * n <= tokens.length &&
        tokens.slice(i, i + n).every((token, k) => token === tokens[i + n + k]),
    );
    if (repeat) {
      i += repeat;
    } else {
      kept.push(tokens[i]!);
      i++;
    }
  }
  return kept;
}

type WordSurvival = {
  multisetRecall: number;
  headRecall: number;
  tailRecall: number;
};

const share = (flags: boolean[]) => flags.filter(Boolean).length / flags.length;

export function wordSurvival(
  input: string,
  output: string,
  language: Language = "en",
): WordSurvival {
  const rules = RULES[language];
  const said = withoutFalseStarts(contentWords(rules, input));
  if (said.length === 0) return { multisetRecall: 1, headRecall: 1, tailRecall: 1 };
  const remaining = new Map<string, number>();
  for (const word of contentWords(rules, output))
    remaining.set(word, (remaining.get(word) ?? 0) + 1);
  const kept = said.map((word) => {
    const count = remaining.get(word) ?? 0;
    if (count === 0) return false;
    remaining.set(word, count - 1);
    return true;
  });
  return {
    multisetRecall: share(kept),
    headRecall: share(kept.slice(0, rules.edgeRecallWords)),
    tailRecall: share(kept.slice(-rules.edgeRecallWords)),
  };
}

export function assertPlausibleCleanup(
  input: string,
  output: string,
  truncated: boolean,
  language: Language = "en",
): void {
  const rules = RULES[language];
  if (truncated) throw new Error("Cleanup output was cut off at the token limit");
  if (output.length > MAX_OUTPUT_RATIO * input.length)
    throw new Error(`Cleanup output is over ${MAX_OUTPUT_RATIO}x the input length`);
  if (/<\/?think>|<\|im_(start|end)\|>/.test(output))
    throw new Error("Cleanup output contains chat template markup");
  const said = spokenWords(rules, input);
  if (!output && /\p{Extended_Pictographic}/u.test(input) && !/[\p{L}\p{N}]/u.test(input))
    throw new Error("Cleanup output is empty for emoji-only input");
  const cleaned = spokenWords(rules, output);
  const opener = rules.chatOpeners.find((phrase) =>
    ` ${cleaned.join(" ")} `.startsWith(` ${phrase} `),
  );
  if (opener && !` ${said.join(" ")} `.includes(` ${opener} `))
    throw new Error("Cleanup output reads like a chat reply");
  const { multisetRecall, headRecall, tailRecall } = wordSurvival(input, output, language);
  if (multisetRecall < rules.minWordRecall) {
    throw new Error(
      output.trim()
        ? `Cleanup kept only ${Math.round(multisetRecall * 100)}% of the words said`
        : "Cleanup output is empty for speech that is not filler",
    );
  }
  if (headRecall < rules.minWordRecall)
    throw new Error(`Cleanup kept only ${Math.round(headRecall * 100)}% of the opening words`);
  if (tailRecall < rules.minWordRecall)
    throw new Error(`Cleanup kept only ${Math.round(tailRecall * 100)}% of the closing words`);
  if (
    !outputNumbersSpellInputDigits(
      spokenNumbersAsDigits(rules, said),
      spokenNumbersAsDigits(rules, cleaned),
    )
  )
    throw new Error("Cleanup changed a number the user said");
  if (negations(rules, said) !== negations(rules, cleaned))
    throw new Error("Cleanup changed a negation the user said");
  const added = wordSurvival(output, input, language);
  const kept = Math.min(added.multisetRecall, added.headRecall, added.tailRecall);
  if (kept < rules.minWordRecall)
    throw new Error(`Cleanup added words that were not said (${Math.round(kept * 100)}% said)`);
}
