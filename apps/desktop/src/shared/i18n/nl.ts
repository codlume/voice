import type { Catalog } from "./catalog.ts";
import { flowBar } from "./nl/flowBar.ts";
import { help } from "./nl/help.ts";
import { home } from "./nl/home.ts";
import { mainApp } from "./nl/main-app.ts";
import { mainHub } from "./nl/main-hub.ts";
import { mainMeetings } from "./nl/main-meetings.ts";
import { meetingSpeakers } from "./nl/meeting-speakers.ts";
import { meetingSummary } from "./nl/meeting-summary.ts";
import { meetings } from "./nl/meetings.ts";
import { onboarding } from "./nl/onboarding.ts";
import { records } from "./nl/records.ts";
import { account } from "./nl/settings/account.ts";
import { general } from "./nl/settings/general.ts";
import { meetingSettings } from "./nl/settings/meetingSettings.ts";
import { models } from "./nl/settings/models.ts";
import { parts } from "./nl/settings/parts.ts";
import { people } from "./nl/settings/people.ts";
import { privacy } from "./nl/settings/privacy.ts";
import { shortcuts } from "./nl/settings/shortcuts.ts";
import { system } from "./nl/settings/system.ts";
import { shell } from "./nl/shell.ts";
import { style } from "./nl/style.ts";
import { transforms } from "./nl/transforms.ts";
import { updates } from "./nl/updates.ts";

export const nl = {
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
  wordCount: { one: "{count} woord", other: "{count} woorden" },
  uiLanguageSection: "Apptaal",
  uiLanguageTitle: "Weergavetaal",
  uiLanguageDetail:
    "Geldt voor de eigen teksten, datums en getallen van Voice. Standaard volgt je voorkeurstalen en toont nu {language}.",
  uiLanguageSystem: "Standaard",
  uiLanguageSaveFailed: "Kan apptaal niet bewaren.",
  ...meetings,
  ...mainApp,
  ...mainHub,
  ...mainMeetings,
  ...meetingSpeakers,
  ...meetingSummary,
} as const satisfies Catalog;
