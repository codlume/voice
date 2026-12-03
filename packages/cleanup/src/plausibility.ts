import { type Language, perLanguage } from "./language.ts";

export const MAX_OUTPUT_RATIO = 3;

const fold = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .replaceAll(/['’]/g, "");

const escape = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
const charClass = (chars: string) => `[${chars.replaceAll(/[\\\]^-]/g, "\\$&")}]`;

const RULES = perLanguage((profile) => {
  const { numbers } = profile;
  const folded = (list: readonly string[]) => list.map(fold);
  const foldedKeys = <T>(entries: Iterable<readonly [string, T]>) =>
    new Map([...entries].map(([word, value]) => [fold(word), value] as const));
  const ordinals = foldedKeys(numbers.ordinals);
  const numberWords = new Map([...foldedKeys(numbers.cardinals), ...ordinals]);
  const multiWord = folded([...profile.fillers, ...profile.spokenSymbols]).filter((entry) =>
    entry.includes(" "),
  );
  const phrases: Record<string, string> = {
    ...Object.fromEntries(multiWord.map((phrase) => [phrase, ""])),
    ...Object.fromEntries(
      Object.entries(profile.phrases).map(([phrase, written]) => [fold(phrase), fold(written)]),
    ),
  };
  const { thousands, decimal } = numbers.separators;
  return {
    chatOpeners: folded(profile.chatOpeners),
    fillers: new Set(folded(profile.fillers)),
    spokenSymbols: new Set(folded(profile.spokenSymbols)),
    numberFormatWords: new Set(folded(profile.numberFormatWords)),
    numberWords,
    ordinals,
    countsOrdinals: numbers.countsOrdinals,
    betweenDigits: foldedKeys(numbers.betweenDigits),
    joiners: new Set(folded(numbers.joiners)),
    joinAfter: numbers.joinersAfter === "tens" ? "unit" : "any",
    pronounsAfterOrdinal: new Set(folded(numbers.pronounsAfterOrdinal)),
    splitCompound: numbers.splitCompound,
    negations: new Set(folded(profile.negations)),
    corrections: new Set(folded(profile.corrections)),
    contractions: profile.contractions.flatMap(({ stems, suffixes }) => {
      const stemSet = new Set(stems);
      return Object.entries(suffixes).map(([suffix, written]) => ({
        stems: stemSet,
        suffix,
        written,
      }));
    }),
    contractionStemSpellings: profile.contractionStemSpellings,
    spellings: foldedKeys(
      Object.entries(profile.spellings).map(([word, written]) => [word, fold(written)] as const),
    ),
    phrases,
    phrase: new RegExp(` (?:${Object.keys(phrases).join("|")})(?= )`, "g"),
    ordinalSuffix: numbers.ordinalSuffixes.length
      ? new RegExp(
          String.raw`(?<=\p{N})(?:${numbers.ordinalSuffixes.map(escape).join("|")})(?!\p{L})`,
          "gu",
        )
      : undefined,
    thousandsSeparator: thousands
      ? new RegExp(String.raw`(?<=\p{N})${charClass(thousands)}(?=\p{N}{3}(?!\p{N}))`, "gu")
      : undefined,
    decimalSeparator: new RegExp(String.raw`(?<=\p{N})${charClass(decimal)}(?=\p{N})`, "gu"),
    decimalWord: ` ${fold(numbers.decimalWord)} `,
    singleLetterWords: new Set(folded(profile.singleLetterWords)),
    ...profile.thresholds,
  };
});
type Rules = (typeof RULES)[Language];

const isNumber = (rules: Rules, word: string) =>
  rules.numberWords.has(word) || /^\p{N}+$/u.test(word);

function spokenNumbersAsDigits(rules: Rules, said: string[]): string[] {
  const words = said.filter(
    (word) =>
      !rules.fillers.has(word) || rules.corrections.has(word) || rules.betweenDigits.has(word),
  );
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
    if (rules.joiners.has(word) && accepts === rules.joinAfter && rules.numberWords.has(next))
      return;
    if (rules.pronounsAfterOrdinal.has(word) && rules.ordinals.has(words[i - 1] ?? "")) return;
    const value = rules.numberWords.get(word);
    if (value === undefined) {
      flush();
      return;
    }
    if (value >= 100) {
      if (value === 100) group = (group || 1) * 100;
      else if (value < 1_000) group += value;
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
    const nextOrdinal = rules.ordinals.get(next);
    const nextExtendsOrdinal =
      nextOrdinal !== undefined && (accepts === "any" || (accepts === "unit" && nextOrdinal < 10));
    if (rules.ordinals.has(word) && !nextExtendsOrdinal) flush(rules.countsOrdinals);
  });
  flush();
  return found;
}

const CLOCK_HOUR = /^(?:[01]?\d|2[0-3])$/;
const CLOCK_MINUTE = /^[0-5]\d$/;

const isClockTime = (hour = "", minute = "") => CLOCK_HOUR.test(hour) && CLOCK_MINUTE.test(minute);

function clockTimeDots(digits: string[]): Set<number> {
  const dots = new Set<number>();
  let offset = 0;
  digits.forEach((entry, i) => {
    if (entry === "." && isClockTime(digits[i - 1], digits[i + 1])) dots.add(offset);
    offset += entry.length;
  });
  return dots;
}

function outputNumbersSpellInputDigits(input: string[], output: string[]): boolean {
  const target = input.join("");
  const clockDots = clockTimeDots(input);
  let reached = new Set([0]);
  for (const number of output) {
    const next = new Set(reached);
    for (const at of reached) {
      if (!target.startsWith(number, at)) continue;
      const end = at + number.length;
      next.add(end);
      if (clockDots.has(end)) next.add(end + 1);
    }
    reached = next;
  }
  return reached.has(target.length);
}

const negations = (rules: Rules, words: string[]) =>
  withoutFalseStarts(words.filter((word) => !rules.fillers.has(word))).filter((word) =>
    rules.negations.has(word),
  ).length;

function expandContraction(rules: Rules, word: string): string | undefined {
  for (const { stems, suffix, written } of rules.contractions) {
    if (!word.endsWith(suffix)) continue;
    const stem = word.slice(0, -suffix.length);
    if (stems.has(stem)) return `${rules.contractionStemSpellings[stem] ?? stem} ${written}`;
  }
  return undefined;
}

const INITIALISM_DOT = /(?<!\p{L})(\p{L})\.(?=\p{L}(?!\p{L}))/gu;
const LETTER_DIGIT_BOUNDARY = /(?<=\p{N})(?=\p{L})|(?<=\p{L})(?=\p{N})/gu;

function normalize(rules: Rules, text: string): string {
  let normalized = fold(text).replaceAll(INITIALISM_DOT, "$1");
  if (rules.ordinalSuffix) normalized = normalized.replaceAll(rules.ordinalSuffix, "");
  if (rules.thousandsSeparator) normalized = normalized.replaceAll(rules.thousandsSeparator, "");
  return normalized
    .replaceAll(rules.decimalSeparator, rules.decimalWord)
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
  return joinSpelledLetters(rules, tokens)
    .flatMap((word) =>
      (rules.spellings.get(word) ?? expandContraction(rules, word) ?? word).split(" "),
    )
    .flatMap((word) => splitNumberCompound(rules, word));
}

function splitNumberCompound(rules: Rules, word: string): string[] {
  if (!rules.splitCompound || rules.numberWords.has(word)) return [word];
  const parts = word.split(rules.splitCompound);
  return parts.length > 1 && parts.every((part) => rules.numberWords.has(part)) ? parts : [word];
}

const MAX_REPAIRED_WORDS = 3;
const MAX_WORDS_TO_NEW_NUMBER = 5;

// A spoken repair restarts the phrase it takes back: "am montag nein am dienstag". A cleanup may
// drop the taken-back words with the markers, or keep the whole repair. Dropping only a marker
// turns the repair into a contrast ("el lunes, no el martes"), so that is rejected.
function withoutRepairs(rules: Rules, said: string[], cleaned: string[]): string[] {
  if (rules.corrections.size === 0) return said;
  const kept = new Set(cleaned);
  const spoken = said.flatMap((word, i) =>
    rules.fillers.has(word) && !rules.corrections.has(word) ? [] : [i],
  );
  const taken = new Set<number>();
  const isMarker = (k: number) => rules.corrections.has(said[spoken[k] ?? -1] ?? "");
  const isNumberAt = (k: number) => isNumber(rules, said[spoken[k] ?? -1] ?? "");
  const takenBackNumberStart = (at: number, end: number) => {
    let start = at;
    while (isNumberAt(start - 1)) start--;
    const newNumber = spoken
      .slice(end, end + MAX_WORDS_TO_NEW_NUMBER)
      .some((i) => isNumber(rules, said[i]!));
    return start < at && newNumber ? start : undefined;
  };
  const wordsKept = (indices: number[]) => indices.some((i) => kept.has(said[i]!));
  const numbersKeptByValue = (indices: number[]) =>
    outputNumbersSpellInputDigits(
      spokenNumbersAsDigits(
        rules,
        indices.map((i) => said[i]!),
      ),
      spokenNumbersAsDigits(rules, cleaned),
    );
  spoken.forEach((_, at) => {
    if (!isMarker(at) || isMarker(at - 1)) return;
    let end = at;
    while (isMarker(end)) end++;
    const restart = said[spoken[end] ?? -1];
    const oldest = Math.max(0, at - 1 - MAX_REPAIRED_WORDS);
    let frame = at - 2;
    while (frame >= oldest && said[spoken[frame]!] !== restart) frame--;
    const restarted = restart !== undefined && frame >= oldest;
    const from = restarted ? frame + 1 : takenBackNumberStart(at, end);
    if (from === undefined) return;
    const repaired = spoken.slice(from, at);
    const markers = spoken.slice(at, end);
    const repairKept = restarted
      ? wordsKept(repaired)
      : numbersKeptByValue(repaired) || wordsKept(markers);
    if (!repairKept) {
      for (const i of [...repaired, ...markers]) taken.add(i);
    } else if (!markers.every((i) => kept.has(said[i]!))) {
      throw new Error("Cleanup changed a self-correction the user said");
    }
  });
  return said.filter((_, i) => !taken.has(i));
}

function contentWords(rules: Rules, words: string[]): string[] {
  return words.filter(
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
  return survival(rules, spokenWords(rules, input), spokenWords(rules, output));
}

function survival(rules: Rules, input: string[], output: string[]): WordSurvival {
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
  const meant = withoutRepairs(rules, said, cleaned);
  const { multisetRecall, headRecall, tailRecall } = survival(rules, meant, cleaned);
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
      spokenNumbersAsDigits(rules, meant),
      spokenNumbersAsDigits(rules, cleaned),
    )
  )
    throw new Error("Cleanup changed a number the user said");
  if (negations(rules, meant) !== negations(rules, cleaned))
    throw new Error("Cleanup changed a negation the user said");
  const added = survival(rules, cleaned, said);
  const kept = Math.min(added.multisetRecall, added.headRecall, added.tailRecall);
  if (kept < rules.minWordRecall)
    throw new Error(`Cleanup added words that were not said (${Math.round(kept * 100)}% said)`);
}
