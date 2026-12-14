import type { Catalog } from "./catalog.ts";
import { flowBar } from "./fr/flowBar.ts";
import { help } from "./fr/help.ts";
import { home } from "./fr/home.ts";
import { mainApp } from "./fr/main-app.ts";
import { mainHub } from "./fr/main-hub.ts";
import { mainMeetings } from "./fr/main-meetings.ts";
import { meetingSpeakers } from "./fr/meeting-speakers.ts";
import { meetingSummary } from "./fr/meeting-summary.ts";
import { meetings } from "./fr/meetings.ts";
import { onboarding } from "./fr/onboarding.ts";
import { records } from "./fr/records.ts";
import { account } from "./fr/settings/account.ts";
import { general } from "./fr/settings/general.ts";
import { meetingSettings } from "./fr/settings/meetingSettings.ts";
import { models } from "./fr/settings/models.ts";
import { parts } from "./fr/settings/parts.ts";
import { people } from "./fr/settings/people.ts";
import { privacy } from "./fr/settings/privacy.ts";
import { shortcuts } from "./fr/settings/shortcuts.ts";
import { system } from "./fr/settings/system.ts";
import { shell } from "./fr/shell.ts";
import { style } from "./fr/style.ts";
import { transforms } from "./fr/transforms.ts";
import { updates } from "./fr/updates.ts";

export const fr = {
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
    one: "{count} mot",
    many: "{count} de mots",
    other: "{count} mots",
  },
  uiLanguageSection: "Langue de l’app",
  uiLanguageTitle: "Langue d’affichage",
  uiLanguageDetail:
    "S’applique aux textes, dates et nombres de Voice. L’option « Par défaut » suit vos langues préférées et utilise actuellement : {language}.",
  uiLanguageSystem: "Par défaut",
  uiLanguageSaveFailed: "Impossible d’enregistrer la langue de l’app.",
  ...meetings,
  ...mainApp,
  ...mainHub,
  ...mainMeetings,
  ...meetingSpeakers,
  ...meetingSummary,
} as const satisfies Catalog;
