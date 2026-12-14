import type { Catalog } from "./catalog.ts";
import { flowBar } from "./it/flowBar.ts";
import { help } from "./it/help.ts";
import { home } from "./it/home.ts";
import { mainApp } from "./it/main-app.ts";
import { mainHub } from "./it/main-hub.ts";
import { mainMeetings } from "./it/main-meetings.ts";
import { meetingSpeakers } from "./it/meeting-speakers.ts";
import { meetingSummary } from "./it/meeting-summary.ts";
import { meetings } from "./it/meetings.ts";
import { onboarding } from "./it/onboarding.ts";
import { records } from "./it/records.ts";
import { account } from "./it/settings/account.ts";
import { general } from "./it/settings/general.ts";
import { meetingSettings } from "./it/settings/meetingSettings.ts";
import { models } from "./it/settings/models.ts";
import { parts } from "./it/settings/parts.ts";
import { people } from "./it/settings/people.ts";
import { privacy } from "./it/settings/privacy.ts";
import { shortcuts } from "./it/settings/shortcuts.ts";
import { system } from "./it/settings/system.ts";
import { shell } from "./it/shell.ts";
import { style } from "./it/style.ts";
import { transforms } from "./it/transforms.ts";
import { updates } from "./it/updates.ts";

export const it = {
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
  wordCount: {
    one: "{count} parola",
    many: "{count} di parole",
    other: "{count} parole",
  },
  uiLanguageSection: "Lingua dell'app",
  uiLanguageTitle: "Lingua dell'interfaccia",
  uiLanguageDetail:
    "Si applica a testi, date e numeri di Voice. “Predefinita” segue le tue lingue preferite e ora mostra: {language}.",
  uiLanguageSystem: "Predefinita",
  uiLanguageSaveFailed: "Impossibile salvare la lingua dell'app.",
  ...meetings,
  ...mainApp,
  ...mainHub,
  ...mainMeetings,
  ...meetingSpeakers,
  ...meetingSummary,
} as const satisfies Catalog;
