import { flowBar } from "./en/flowBar.ts";
import { onboarding } from "./en/onboarding.ts";

export const en = {
  ...flowBar,
  ...onboarding,
  wordCount: { one: "{count} word", other: "{count} words" },
  uiLanguageSection: "App language",
  uiLanguageTitle: "Display language",
  uiLanguageDetail:
    "Used for Voice's own text, dates, and numbers. System default follows your preferred languages and shows {language} now.",
  uiLanguageSystem: "System default",
  uiLanguageSaveFailed: "Could not save app language.",
} as const;
