import { LANGUAGES, type Language, type LanguageProfile, languageProfiles } from "./language.ts";

const functionWords: Record<Language, string> = {
  en: "the an in on at of to for from by with as is it its be are was were am you your we our us they them their he him his she her me my this that not but or and so if go get got can will just please send let yes no okay thanks hi hey",
  pl: "na do się to jest są nie że jak co ja ty my wy on ona oni mi mnie czy już tak też tam tu te jutro dzisiaj dziś był była mam ma masz od po za dla ze pod przed bez dobrze dzięki cześć proszę",
  de: "der die das den dem des ein eine ist sind war bin bist ich du er sie es wir ihr ihre ihren ihnen mir mich dich dir uns zu mit auf für bei aus bis ob im ins am um in an so was wie nur auch und nicht ja nein bitte gut heute morgen schon noch hallo danke",
  es: "el la los las de del que en un una es son está están por para con no se lo le me te mi tu su al si sí yo tú él muy más pero como hola gracias también ya hoy mañana",
};

const letterCues: Record<Language, string> = {
  en: "",
  pl: "ąęłśźżćńó",
  de: "ßäöü",
  es: "ñáéíóúü",
};

const otherLatin = {
  words: [
    "les des du au aux une est sont suis êtes être avoir avec dans sur pas ne nous vous ils elles je il elle qui ce cette ces mais ou où donc très aussi merci bonjour demain aujourdhui peux peut veux faire fait chez notre votre leur alors toujours rien",
    "il gli lo della dello degli delle nel nella che di sono siamo hanno ho hai questo questa quello anche io noi voi loro ti ci molto grazie buongiorno ciao domani oggi perché sempre già fatto essere avere posso puoi vuoi",
    "não você vocês eu nós ele ela eles elas um uma do da no na nas em isso isto esse essa muito obrigado obrigada também amanhã hoje então ainda agora fazer tenho tem temos pode ao aos pela meu minha seu sua",
    "het een ik je jij jou jullie hij zij wij niet geen ook maar dat dit deze wat waar hoe voor naar aan bij uit kan kun kunnen moet moeten wil willen zijn heb hebt heeft hebben wordt worden vandaag graag dank bedankt goed alleen nog toch",
  ].join(" "),
  letters: "ãõçàèùâêîôûëïœìò",
};

const profileWords = (profile: LanguageProfile) =>
  [
    profile.stopWords,
    profile.clauseWords,
    profile.negations,
    profile.corrections,
    profile.numberFormatWords,
    profile.fillers,
    profile.chatOpeners,
    profile.spokenSymbols,
    profile.abbreviations.midSentence,
    profile.abbreviations.final,
    Object.keys(profile.spellings),
    Object.keys(profile.phrases),
    [...profile.numbers.cardinals.keys()],
    [...profile.numbers.ordinals.keys()],
    profile.contractions.flatMap(({ stems, suffixes }) => [
      ...stems,
      ...stems.flatMap((stem) => Object.keys(suffixes).map((suffix) => stem + suffix)),
    ]),
  ].flat();

function uniqueOwners<T>(sets: [Language, Iterable<T>][]): Map<T, Language> {
  const owners = new Map<T, Language | null>();
  for (const [language, items] of sets) {
    for (const item of new Set(items)) {
      owners.set(item, owners.has(item) && owners.get(item) !== language ? null : language);
    }
  }
  return new Map([...owners].filter((entry): entry is [T, Language] => entry[1] !== null));
}

type Candidate = Language | "other";

const supportedWords = LANGUAGES.map(
  (language) =>
    [
      language,
      [...profileWords(languageProfiles[language]), ...functionWords[language].split(" ")].filter(
        (word) => word.length > 1 && !word.includes(" "),
      ),
    ] as [Language, string[]],
);
const claimedWords = new Set(supportedWords.flatMap(([, words]) => words));
const claimedLetters = new Set(Object.values(letterCues).join(""));

const markerWords = new Map<string, Candidate>([
  ...uniqueOwners(supportedWords),
  ...otherLatin.words
    .split(" ")
    .filter((word) => !claimedWords.has(word))
    .map((word) => [word, "other"] as const),
]);
const markerLetters = new Map<string, Candidate>([
  ...uniqueOwners(LANGUAGES.map((language) => [language, letterCues[language]])),
  ...[...otherLatin.letters]
    .filter((letter) => !claimedLetters.has(letter))
    .map((letter) => [letter, "other"] as const),
]);
const CANDIDATES: readonly Candidate[] = [...LANGUAGES, "other"];

const MIN_WORDS = 4;
const RUNNER_UP_RATIO = 2;

export function detectLanguage(text: string): Language | undefined {
  const tokens =
    text
      .toLowerCase()
      .replace(/['’]/g, "")
      .match(/\p{L}+/gu) ?? [];
  if (tokens.length < MIN_WORDS) return undefined;
  const scores: Record<Candidate, number> = { en: 0, pl: 0, de: 0, es: 0, other: 0 };
  let latin = 0;
  for (const token of tokens) {
    if (!/\p{Script=Latin}/u.test(token)) continue;
    latin++;
    const word = markerWords.get(token);
    if (word) scores[word]++;
    for (const letter of token) {
      const cue = markerLetters.get(letter);
      if (cue && cue !== word) {
        scores[cue]++;
        break;
      }
    }
  }
  if (latin * 4 < tokens.length * 3) return undefined;
  let best: Candidate | undefined;
  let top = 0;
  let runnerUp = 0;
  for (const language of CANDIDATES) {
    const score = scores[language];
    if (score > top) [best, top, runnerUp] = [language, score, top];
    else if (score > runnerUp) runnerUp = score;
  }
  return best !== "other" && top > RUNNER_UP_RATIO * runnerUp ? best : undefined;
}
