import type { Headline } from "./headline.ts";

const dictation = [
  "English",
  "Bulgarian",
  "Croatian",
  "Czech",
  "Danish",
  "Dutch",
  "Estonian",
  "Finnish",
  "French",
  "German",
  "Greek",
  "Hungarian",
  "Italian",
  "Latvian",
  "Lithuanian",
  "Maltese",
  "Polish",
  "Portuguese",
  "Romanian",
  "Russian",
  "Slovak",
  "Slovenian",
  "Spanish",
  "Swedish",
  "Ukrainian",
];

export const languages = {
  eyebrow: "Languages",
  title: [
    { text: "Dictate in " },
    { text: `${dictation.length} languages.`, italic: true },
  ] satisfies Headline,
  body: "Pick one, or let Auto-detect recognize the language of each dictation on your Mac.",
  autoDetect: "Auto-detect",
  dictation,
  interface: {
    title: "The app speaks your language too",
    items: ["English", "Polish", "German", "Spanish", "French", "Italian", "Dutch", "Portuguese"],
  },
};
