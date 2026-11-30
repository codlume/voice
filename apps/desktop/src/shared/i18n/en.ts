import { mainApp } from "./en/main-app.ts";
import { mainHub } from "./en/main-hub.ts";
import { mainMeetings } from "./en/main-meetings.ts";

export const en = {
  wordCount: { one: "{count} word", other: "{count} words" },
  uiLanguageSection: "App language",
  uiLanguageTitle: "Display language",
  uiLanguageDetail:
    "Used for Voice's own text, dates, and numbers. System default follows your preferred languages and shows {language} now.",
  uiLanguageSystem: "System default",
  uiLanguageSaveFailed: "Could not save app language.",
  ...mainApp,
  ...mainHub,
  ...mainMeetings,
} as const;
