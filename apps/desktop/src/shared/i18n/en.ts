import { enMeetings } from "./en-meetings.ts";
import { flowBar } from "./en/flowBar.ts";
import { help } from "./en/help.ts";
import { home } from "./en/home.ts";
import { mainApp } from "./en/main-app.ts";
import { mainHub } from "./en/main-hub.ts";
import { mainMeetings } from "./en/main-meetings.ts";
import { meetingSpeakers } from "./en/meeting-speakers.ts";
import { meetingSummary } from "./en/meeting-summary.ts";
import { onboarding } from "./en/onboarding.ts";
import { records } from "./en/records.ts";
import { settings } from "./settings.ts";
import { shell } from "./en/shell.ts";
import { style } from "./en/style.ts";
import { transforms } from "./en/transforms.ts";
import { updates } from "./en/updates.ts";

export const en = {
  ...settings,
  ...home,
  ...flowBar,
  ...onboarding,
  ...transforms,
  ...style,
  ...shell,
  ...help,
  ...records,
  ...updates,
  wordCount: { one: "{count} word", other: "{count} words" },
  uiLanguageSection: "App language",
  uiLanguageTitle: "Display language",
  uiLanguageDetail:
    "Used for Voice's own text, dates, and numbers. System default follows your preferred languages and shows {language} now.",
  uiLanguageSystem: "System default",
  uiLanguageSaveFailed: "Could not save app language.",
  ...enMeetings,
  ...mainApp,
  ...mainHub,
  ...mainMeetings,
  ...meetingSpeakers,
  ...meetingSummary,
} as const;
