import { enMeetings } from "./en-meetings.ts";
import { home } from "./en/home.ts";
import { settings } from "./settings.ts";

export const en = {
  ...settings,
  ...home,
  wordCount: { one: "{count} word", other: "{count} words" },
  uiLanguageSection: "App language",
  uiLanguageTitle: "Display language",
  uiLanguageDetail:
    "Used for Voice's own text, dates, and numbers. System default follows your preferred languages and shows {language} now.",
  uiLanguageSystem: "System default",
  uiLanguageSaveFailed: "Could not save app language.",
  ...enMeetings,
} as const;
