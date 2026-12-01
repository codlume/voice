import { existsSync, readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import { detectLanguage } from "./detect.ts";
import { LANGUAGES, type Language } from "./language.ts";

type Dictation = { name: string; text?: string };
type ProfileFixtures = {
  plausibility: { input: string }[];
  finalPeriod: [text: string, expected: string][];
  chunks: { text: string }[];
  stitch: { raw: string }[];
};

const read = <T>(path: string): T | undefined => {
  const file = new URL(`../fixtures/${path}`, import.meta.url);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : undefined;
};
const words = (text: string) => text.split(/\s+/).filter(Boolean);

const rootDictations = read<Dictation[]>("dictations.json") ?? [];
const foreignRootDictations: Record<string, Language> = {
  german: "de",
  polish: "pl",
  spanish: "es",
};
const dictationsIn = (language: Language) => [
  ...(read<Dictation[]>(`${language}/dictations.json`) ?? []),
  ...rootDictations.filter(({ name }) => (foreignRootDictations[name] ?? "en") === language),
];

function fixtureTexts(language: Language): string[] {
  const profile = read<ProfileFixtures>(`${language}/profile.json`);
  const guard = language === "en" ? (read<{ input: string }[]>("transform-guard.json") ?? []) : [];
  const texts = [
    ...(profile?.plausibility.map(({ input }) => input) ?? []),
    ...(profile?.finalPeriod.map(([text]) => text) ?? []),
    ...(profile?.chunks.map(({ text }) => text) ?? []),
    ...(profile?.stitch.map(({ raw }) => raw) ?? []),
    ...dictationsIn(language).flatMap(({ text }) => text ?? []),
    ...guard.map(({ input }) => input),
  ];
  return [...new Set(texts)].filter((text) => words(text).length >= 5);
}

const label = (text: string) => text.replace(/\s+/g, " ").slice(0, 60);

describe.each(LANGUAGES)("%s fixtures", (language) => {
  const texts = fixtureTexts(language).map((text) => ({ text, label: label(text) }));

  test("exist", () => {
    expect(texts.length).toBeGreaterThan(0);
  });

  test.each(texts)("detect $label", ({ text }) => {
    expect(detectLanguage(text)).toBe(language);
  });

  test.each(texts)("leave the first three words of $label undetected", ({ text }) => {
    expect(detectLanguage(words(text).slice(0, 3).join(" "))).toBeUndefined();
  });
});

const emails: Record<Language, string> = {
  en: "email-deck",
  pl: "email-greeting",
  de: "email-greeting",
  es: "email-greeting",
};
const email = (language: Language) =>
  words(dictationsIn(language).find(({ name }) => name === emails[language])?.text ?? "");

test.each(
  LANGUAGES.flatMap((first) =>
    LANGUAGES.filter((l) => l !== first).map((second) => [first, second]),
  ),
)("leaves a %s-then-%s half-and-half email undetected", (first, second) => {
  const [opening, closing] = [email(first), email(second)];
  expect(opening.length).toBeGreaterThan(10);
  expect(closing.length).toBeGreaterThan(10);
  const mixed = [
    ...opening.slice(0, Math.ceil(opening.length / 2)),
    ...closing.slice(Math.ceil(closing.length / 2)),
  ].join(" ");
  expect(detectLanguage(mixed)).toBeUndefined();
});

test.each([
  ["Cyrillic", "Привет, я хотел спросить, когда ты будешь дома сегодня вечером"],
  ["Greek", "Γεια σου, θα ήθελα να ρωτήσω πότε θα είσαι σπίτι απόψε"],
  ["Cyrillic-quoting-English", "Я сказал ему, что the meeting is on Friday, но он не понял"],
])("leaves a %s sentence undetected", (_script, text) => {
  expect(detectLanguage(text)).toBeUndefined();
});

test.each([
  ["French", "Je pense que nous devons parler du projet demain matin"],
  ["French", "Est-ce que tu peux m'envoyer le document avant la réunion"],
  ["French", "On se voit jeudi à trois heures pour le meeting"],
  ["French", "Merci beaucoup pour ton aide, je te rappelle ce soir"],
  ["Italian", "Penso che dobbiamo parlare del progetto domani mattina"],
  ["Italian", "Puoi mandarmi il documento prima della riunione di giovedì"],
  ["Italian", "Ci vediamo giovedì alle tre per parlare del budget"],
  ["Portuguese", "Eu acho que precisamos falar sobre o projeto amanhã"],
  ["Portuguese", "Você pode me mandar o documento antes da reunião"],
  ["Portuguese", "A gente se vê na quinta às três da tarde"],
  ["Dutch", "Ik denk dat we morgen over het project moeten praten"],
  ["Dutch", "Kun je me het document sturen voor de vergadering"],
  ["Dutch", "We zien elkaar donderdag om drie uur op kantoor"],
])("leaves a %s sentence undetected: %s", (_language, text) => {
  expect(detectLanguage(text)).toBeUndefined();
});
