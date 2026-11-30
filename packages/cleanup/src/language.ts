export type LanguageProfile = {
  chatOpeners: readonly string[];
  fillers: readonly string[];
  spokenSymbols: readonly string[];
  numberFormatWords: readonly string[];
  numbers: {
    cardinals: ReadonlyMap<string, number>;
    ordinals: ReadonlyMap<string, number>;
    betweenDigits: ReadonlyMap<string, string>;
    decimalWord: string;
    ordinalSuffixes: readonly string[];
    joiners: readonly string[];
    pronounsAfterOrdinal: readonly string[];
  };
  negations: readonly string[];
  contractions: readonly { stems: readonly string[]; suffixes: Record<string, string> }[];
  contractionStemSpellings: Record<string, string>;
  spellings: Record<string, string>;
  phrases: Record<string, string>;
  singleLetterWords: readonly string[];
  capitalizedWords: readonly string[];
  abbreviations: { midSentence: readonly string[]; final: readonly string[] };
  clauseWords: readonly string[];
  sentenceOpeners: string;
  sentenceClosers: string;
  thresholds: { minWordRecall: number; edgeRecallWords: number };
};

const words = (list: string) => list.split(" ");

const englishCardinals = new Map<string, number>([
  ...words(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
  ).map((word, value) => [word, value] as const),
  ...words("twenty thirty forty fifty sixty seventy eighty ninety").map(
    (word, i) => [word, 20 + 10 * i] as const,
  ),
  ...Object.entries({ hundred: 100, thousand: 1_000, million: 1_000_000, billion: 1_000_000_000 }),
]);
const englishIrregularOrdinals: Record<string, string> = {
  one: "first",
  two: "second",
  three: "third",
  five: "fifth",
  eight: "eighth",
  nine: "ninth",
  twelve: "twelfth",
};

const englishPronouns = "i you he she it we they that there here what who where how when";

const english: LanguageProfile = {
  chatOpeners: [
    "sorry",
    "i am sorry",
    "i can not",
    "as an ai",
    "sure",
    "certainly",
    "of course",
    "here is",
  ],
  fillers: [
    ...words(
      "um umm uh uhm er erm ah eh oh hmm hm mm mhm like so actually basically literally just",
    ),
    "you know",
    "i mean",
    "kind of",
    "sort of",
  ],
  spokenSymbols: [
    ...words(
      "dot comma period colon semicolon slash dash hyphen at percent dollar dollars euro euros pound pounds cent cents degree degrees hashtag oclock",
    ),
    "o clock",
    "am",
    "pm",
    "new line",
    "new paragraph",
    "question mark",
    "exclamation mark",
    "exclamation point",
    "quote",
    "unquote",
    "end quote",
  ],
  numberFormatWords: words("a an the and of to point half quarter past"),
  numbers: {
    cardinals: englishCardinals,
    ordinals: new Map(
      [...englishCardinals].map(([word, value]) => [
        englishIrregularOrdinals[word] ?? `${word.replace(/y$/, "ie")}th`,
        value,
      ]),
    ),
    betweenDigits: new Map([
      ["point", "."],
      ["oh", "0"],
    ]),
    decimalWord: "point",
    ordinalSuffixes: words("st nd rd th"),
    joiners: ["and"],
    pronounsAfterOrdinal: ["one"],
  },
  negations: words("not no never"),
  contractions: [
    { stems: words(englishPronouns), suffixes: { ll: "will", ve: "have", d: "would" } },
    {
      stems: words("you we they that there here what who where how when"),
      suffixes: { re: "are" },
    },
    { stems: words("he she it that there here what who where how when"), suffixes: { s: "is" } },
    { stems: words("would should could must might"), suffixes: { nt: "not", ve: "have" } },
    {
      stems: words("is are was were has have had do does did need ca wo sha ai"),
      suffixes: { nt: "not" },
    },
  ],
  contractionStemSpellings: { ca: "can", wo: "will", sha: "shall", ai: "is" },
  spellings: {
    lets: "let us",
    cannot: "can not",
    dunno: "do not know",
    lemme: "let me",
    gimme: "give me",
    yall: "you all",
    gonna: "going to",
    wanna: "want to",
    gotta: "got to",
    kinda: "kind of",
    sorta: "sort of",
    cause: "because",
    til: "until",
    till: "until",
    ok: "okay",
    k: "okay",
    yeah: "yes",
    thanks: "thank you",
    alright: "all right",
    versus: "vs",
    mister: "mr",
    missus: "mrs",
    doctor: "dr",
    professor: "prof",
    im: "i am",
  },
  phrases: { "e mail": "email", "et cetera": "etc" },
  singleLetterWords: ["i", "a"],
  capitalizedWords: ["i"],
  abbreviations: {
    midSentence: words("mr mrs ms dr prof sr jr st vs etc"),
    final: words("etc vs dr mr mrs ms jr sr inc ltd"),
  },
  clauseWords: words("and but so or then because which while"),
  sentenceOpeners: "({[",
  sentenceClosers: `"'”’)]`,
  thresholds: { minWordRecall: 0.8, edgeRecallWords: 8 },
};

export const languageProfiles = { en: english } satisfies Record<string, LanguageProfile>;

export type Language = keyof typeof languageProfiles;

export const LANGUAGES = Object.keys(languageProfiles) as Language[];

export function cleanupLanguage(language: string): Language | undefined {
  return LANGUAGES.find((candidate) => candidate === language);
}

export function perLanguage<T>(build: (profile: LanguageProfile) => T): Record<Language, T> {
  return Object.fromEntries(
    Object.entries(languageProfiles).map(([language, profile]) => [language, build(profile)]),
  ) as Record<Language, T>;
}
