/** ASR often drops Polish diacritics, so names are compared without them. */
export const fold = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");

/** Each line is a full first name followed by the diminutives people use for it. */
const GROUPS = [
  "Anna Ania Anka Anusia",
  "Katarzyna Kasia Kaśka",
  "Małgorzata Gosia Małgosia Gośka",
  "Agnieszka Aga Agusia",
  "Aleksandra Ola Olka Oleńka",
  "Joanna Asia Aśka Joasia",
  "Magdalena Magda Madzia Magdusia",
  "Monika Monia",
  "Barbara Basia Baśka",
  "Ewa Ewka Ewunia",
  "Elżbieta Ela Elka",
  "Krystyna Krysia Kryśka",
  "Maria Marysia Maryśka",
  "Zofia Zosia Zośka",
  "Dorota Dorotka Dorka",
  "Beata Beatka",
  "Iwona Iwonka",
  "Jolanta Jola Jolka",
  "Teresa Tereska Terenia",
  "Halina Hala Halinka",
  "Grażyna Grażynka",
  "Renata Renia Renatka",
  "Urszula Ula Urszulka",
  "Justyna Justynka",
  "Paulina Paula Paulinka",
  "Marta Martusia",
  "Karolina Karolinka",
  "Natalia Natalka",
  "Weronika Wera Weronka",
  "Julia Julka Jula",
  "Zuzanna Zuzia Zuza",
  "Wiktoria Wika",
  "Patrycja Patka Pati",
  "Dominika Domi",
  "Sylwia Sylwka",
  "Kinga Kingusia",
  "Emilia Emilka",
  "Gabriela Gabrysia Gabi",
  "Izabela Iza Izka",
  "Alicja Ala Alka",
  "Alina Ala Alinka",
  "Klaudia Klaudka",
  "Ewelina Ewelinka",
  "Edyta Edytka",
  "Agata Agatka",
  "Lucyna Lucynka",
  "Wanda Wandzia",
  "Danuta Danka Danusia",
  "Jadwiga Jadzia",
  "Bożena Bożenka",
  "Lidia Lidka",
  "Marzena Marzenka",
  "Hanna Hania Hanka",
  "Maja Majka",
  "Oliwia Oliwka",
  "Amelia Amelka",
  "Nina Ninka",
  "Lena Lenka",
  "Milena Milenka",
  "Daria Darka",
  "Martyna Martynka",
  "Karina Karinka",
  "Wioletta Wiola Wioletka",
  "Angelika Angela Andzia",
  "Kamila Kamilka",
  "Aneta Anetka",
  "Adrianna Ada",
  "Ilona Ilonka",
  "Sabina Sabinka",
  "Helena Hela Helenka",
  "Irena Irka Irenka",
  "Michalina Misia",
  "Antonina Tosia",
  "Liliana Lila",
  "Olga Ola Olgusia",
  "Kornelia Nela",
  "Sandra",
  "Laura",
  "Tomasz Tomek Tomuś Tomcio",
  "Piotr Piotrek Piotruś",
  "Krzysztof Krzysiek Krzyś Krzysio",
  "Andrzej Andrzejek Jędrek",
  "Jędrzej Jędrek",
  "Jan Janek Jaś Jasiek",
  "Stanisław Staszek Staś Stasiek",
  "Paweł Pawełek Pawcio",
  "Michał Michałek Misiek",
  "Marcin Marcinek",
  "Marek",
  "Grzegorz Grzesiek Grześ Grzesio",
  "Józef Józek Józio",
  "Łukasz",
  "Adam Adaś Adasiek",
  "Zbigniew Zbyszek Zbysio",
  "Jerzy Jurek Jerzyk",
  "Tadeusz Tadek Tadzio",
  "Mateusz Mati",
  "Dariusz Darek",
  "Mariusz",
  "Wojciech Wojtek Wojtuś",
  "Ryszard Rysiek Rysio",
  "Jakub Kuba Kubuś",
  "Kazimierz Kazio Kazik",
  "Robert",
  "Rafał",
  "Jacek",
  "Janusz",
  "Mirosław Mirek",
  "Maciej Maciek Maciuś",
  "Sławomir Sławek",
  "Jarosław Jarek",
  "Kamil",
  "Wiesław Wiesiek",
  "Roman Romek",
  "Władysław Władek Władzio",
  "Zdzisław Zdzisiek",
  "Edward Edek Edzio",
  "Mieczysław Mietek",
  "Damian",
  "Przemysław Przemek",
  "Sebastian Seba Sebek",
  "Czesław Czesiek",
  "Leszek",
  "Daniel",
  "Waldemar Waldek",
  "Dawid",
  "Henryk Heniek Henio",
  "Bogdan",
  "Ireneusz Irek",
  "Adrian",
  "Arkadiusz Arek",
  "Artur",
  "Bartłomiej Bartek Bartuś",
  "Bartosz Bartek Bartuś",
  "Konrad",
  "Szymon Szymek",
  "Patryk",
  "Kacper",
  "Filip Filipek",
  "Mikołaj Mikołajek Miki",
  "Igor",
  "Hubert",
  "Oskar",
  "Dominik",
  "Antoni Antek Antoś",
  "Franciszek Franek Franio",
  "Aleksander Olek Alek",
  "Wiktor",
  "Leon Leoś",
  "Ignacy Ignaś",
  "Tymon Tymek",
  "Tymoteusz Tymek",
  "Karol Karolek",
  "Norbert",
  "Emil",
  "Radosław Radek",
  "Witold Witek",
  "Bolesław Bolek",
  "Zenon Zenek",
  "Eugeniusz Gienek",
  "Julian Julek",
  "Juliusz Julek",
  "Ludwik",
  "Marian Maniek",
  "Stefan",
  "Sylwester Sylwek",
  "Gabriel Gabryś",
  "Maksymilian Maks Maksio",
  "Oliwer",
  "Cezary Czarek",
  "Remigiusz Remek",
  "Krystian",
  "Marcel",
  "Nikodem",
  "Ernest",
  "Albert",
  "Gustaw Gucio",
].map((line) => line.split(" "));

const IRREGULAR_VOCATIVES: Record<string, string> = {
  Aleksander: "Aleksandrze",
  Kacper: "Kacprze",
  Sylwester: "Sylwestrze",
  Paula: "Paulo",
};

/** Ordered: the first ending that fits decides. */
const VOCATIVE_ENDINGS: readonly (readonly [RegExp, string])[] = [
  [/(dz|[szcn])ia$/u, "$1iu"],
  [/([aeiouy])ja$/u, "$1ju"],
  [/^(\p{L}{1,3})la$/u, "$1lu"],
  [/a$/u, "o"],
  [/io$/u, "iu"],
  [/ś$/u, "siu"],
  [/dziek$/u, "dźku"],
  [/siek$/u, "śku"],
  [/ciek$/u, "ćku"],
  [/ziek$/u, "źku"],
  [/niek$/u, "ńku"],
  [/ek$/u, "ku"],
  [/eł$/u, "le"],
  [/ł$/u, "le"],
  [/st$/u, "ście"],
  [/t$/u, "cie"],
  [/d$/u, "dzie"],
  [/r$/u, "rze"],
  [/([nmwbfps])$/u, "$1ie"],
  [/(sz|rz|cz|ż|ch|[kgjl])$/u, "$1u"],
];

/** The form used to call someone by `name`. */
export function vocative(name: string): string {
  const irregular = IRREGULAR_VOCATIVES[name];
  if (irregular) return irregular;
  const rule = VOCATIVE_ENDINGS.find(([ending]) => ending.test(name));
  return rule ? name.replace(rule[0], rule[1]) : name;
}

/**
 * The instrumental said after "jestem": "jestem Tomkiem". Feminine forms fold to the nominative
 * ("Anną" is "anna"), so only masculine endings need a rule. Ordered: the first ending that fits
 * decides.
 */
const INSTRUMENTAL_ENDINGS: readonly (readonly [RegExp, string])[] = [
  [/a$/u, "a"],
  [/dziek$/u, "dźkiem"],
  [/siek$/u, "śkiem"],
  [/ciek$/u, "ćkiem"],
  [/ziek$/u, "źkiem"],
  [/ek$/u, "kiem"],
  [/([kg])$/u, "$1iem"],
  [/eł$/u, "łem"],
  [/([^aeiouy])er$/u, "$1rem"],
  [/ś$/u, "siem"],
  [/[iy]$/u, "$&m"],
  [/[^aeiouyąęó]$/u, "$&em"],
];

export function instrumental(name: string): string {
  const rule = INSTRUMENTAL_ENDINGS.find(([ending]) => ending.test(name));
  return rule ? name.replace(rule[0], rule[1]) : name;
}

const byForm = new Map<string, string[][]>();
for (const group of GROUPS)
  for (const name of group) byForm.set(fold(name), [...(byForm.get(fold(name)) ?? []), group]);

const nominatives = new Set(GROUPS.flat().map(fold));
const vocatives = new Set(GROUPS.flat().map((name) => fold(vocative(name))));
const allForms = new Set([
  ...nominatives,
  ...vocatives,
  ...GROUPS.flat().map((name) => fold(instrumental(name))),
]);

export const isPolishName = (word: string) => allForms.has(word);

/** Whether a folded word is only ever said to someone ("tomku", "kasiu"), never about them. */
export const isVocativeOnly = (word: string) => vocatives.has(word) && !nominatives.has(word);

/**
 * Every folded form that can name the person called `name`: the full name, its diminutives, and
 * the vocative and instrumental of each.
 */
export function givenForms(name: string): readonly string[] {
  const groups = byForm.get(fold(name));
  if (!groups) return [fold(name)];
  const names = groups.flat();
  return [...new Set([...names, ...names.map(vocative), ...names.map(instrumental)].map(fold))];
}
