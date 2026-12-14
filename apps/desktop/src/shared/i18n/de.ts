import type { Catalog } from "./catalog.ts";
import { flowBar } from "./de/flowBar.ts";
import { help } from "./de/help.ts";
import { home } from "./de/home.ts";
import { mainApp } from "./de/main-app.ts";
import { mainHub } from "./de/main-hub.ts";
import { mainMeetings } from "./de/main-meetings.ts";
import { meetingSpeakers } from "./de/meeting-speakers.ts";
import { meetingSummary } from "./de/meeting-summary.ts";
import { meetings } from "./de/meetings.ts";
import { onboarding } from "./de/onboarding.ts";
import { records } from "./de/records.ts";
import { account } from "./de/settings/account.ts";
import { general } from "./de/settings/general.ts";
import { meetingSettings } from "./de/settings/meetingSettings.ts";
import { models } from "./de/settings/models.ts";
import { parts } from "./de/settings/parts.ts";
import { people } from "./de/settings/people.ts";
import { privacy } from "./de/settings/privacy.ts";
import { shortcuts } from "./de/settings/shortcuts.ts";
import { system } from "./de/settings/system.ts";
import { shell } from "./de/shell.ts";
import { style } from "./de/style.ts";
import { transforms } from "./de/transforms.ts";
import { updates } from "./de/updates.ts";

export const de = {
  ...parts,
  ...general,
  ...system,
  ...models,
  ...shortcuts,
  ...account,
  ...privacy,
  ...people,
  ...meetingSettings,
  ...home,
  ...flowBar,
  ...onboarding,
  ...transforms,
  ...style,
  ...shell,
  ...help,
  ...records,
  ...updates,
  wordCount: { one: "{count} Wort", other: "{count} Wörter" },
  uiLanguageSection: "App-Sprache",
  uiLanguageTitle: "Anzeigesprache",
  uiLanguageDetail:
    "Gilt für Texte, Datumsangaben und Zahlen in Voice. „Systemstandard“ folgt deinen bevorzugten Sprachen und zeigt gerade {language}.",
  uiLanguageSystem: "Systemstandard",
  uiLanguageSaveFailed: "App-Sprache konnte nicht gespeichert werden.",
  ...meetings,
  ...mainApp,
  ...mainHub,
  ...mainMeetings,
  ...meetingSpeakers,
  ...meetingSummary,
} as const satisfies Catalog;
