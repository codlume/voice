import { expect, test } from "vite-plus/test";

import { cleanWithRules } from "./rules.ts";

test.each([
  ["Polish hums", "yyy wyślij eee mamie wiadomość", "formal", "pl", "wyślij mamie wiadomość"],
  [
    "a capitalized opening hum",
    "Yyy, wyślij mamie wiadomość.",
    "formal",
    "pl",
    "Wyślij mamie wiadomość.",
  ],
  ["long hums", "Yyyyy, eeee, mmm wyślij to.", "formal", "pl", "Wyślij to."],
  [
    "a hum that ends a sentence",
    "Wyślij to eee. Potem zadzwoń.",
    "formal",
    "pl",
    "Wyślij to. Potem zadzwoń.",
  ],
  [
    "a hum after a comma that ends a sentence",
    "Wyślij to, eee. Potem zadzwoń.",
    "formal",
    "pl",
    "Wyślij to. Potem zadzwoń.",
  ],
  [
    "a hum that opens the next sentence",
    "Wyślij to. Eee, potem zadzwoń.",
    "formal",
    "pl",
    "Wyślij to. Potem zadzwoń.",
  ],
  [
    "commas on real words",
    "Wyślij, yyy, mamie wiadomość.",
    "formal",
    "pl",
    "Wyślij, mamie wiadomość.",
  ],
  [
    "Polish words that sound like fillers",
    "No więc eh, idziemy.",
    "formal",
    "pl",
    "No więc eh, idziemy.",
  ],
  ["a unit after a number", "Śruba ma 5 mm.", "formal", "pl", "Śruba ma 5 mm."],
  ["German hums", "Ähm, also ich komme äh morgen.", "formal", "de", "Also ich komme morgen."],
  ["Spanish hums", "¿Ehm, vienes mañana, mmm?", "formal", "es", "¿Vienes mañana?"],
  [
    "Spanish words that sound like fillers",
    "Este, pues no sé.",
    "formal",
    "es",
    "Este, pues no sé.",
  ],
  ["English hums", "Um, I think, uh, we should go.", "formal", "en", "I think, we should go."],
  [
    "English words that sound like fillers",
    "Like, so I said no.",
    "formal",
    "en",
    "Like, so I said no.",
  ],
  ["an unprofiled language", "Euh, je pense que oui.", "formal", "fr", "Euh, je pense que oui."],
  ["auto-detect", "Yyy, eee.", "formal", "auto", "Yyy, eee."],
  ["only hums", "Yyy... eee.", "formal", "pl", ""],
  [
    "a line of only hums",
    "Pierwsza linia.\nyyy\nDruga linia.",
    "formal",
    "pl",
    "Pierwsza linia.\nDruga linia.",
  ],
] as const)("removes %s", (_, raw, style, language, expected) => {
  expect(cleanWithRules(raw, style, language)).toBe(expected);
});

test.each([
  ["formal", "pl", "Yyy, wyślij mamie wiadomość.", "Wyślij mamie wiadomość."],
  ["casual", "pl", "Yyy, wyślij mamie wiadomość.", "Wyślij mamie wiadomość"],
  ["veryCasual", "pl", "Yyy, wyślij mamie wiadomość.", "wyślij mamie wiadomość"],
  ["casual", "pl", "Spotkajmy się o 10 itd.", "Spotkajmy się o 10 itd."],
  ["casual", "de", "Wir treffen uns am 3.", "Wir treffen uns am 3."],
  ["casual", "fr", "Rendez-vous à midi.", "Rendez-vous à midi"],
  ["casual", "fr", "Il vit aux U.S.", "Il vit aux U.S."],
  ["casual", "fr", "Rendez-vous chez Dr.", "Rendez-vous chez Dr"],
  ["veryCasual", "fr", "Rendez-vous à Paris.", "rendez-vous à paris"],
] as const)("finishes %s %s text", (style, language, raw, expected) => {
  expect(cleanWithRules(raw, style, language)).toBe(expected);
});
