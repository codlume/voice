import type { Catalog } from "./catalog.ts";
import { flowBar } from "./pl/flowBar.ts";
import { help } from "./pl/help.ts";
import { home } from "./pl/home.ts";
import { mainApp } from "./pl/main-app.ts";
import { mainHub } from "./pl/main-hub.ts";
import { mainMeetings } from "./pl/main-meetings.ts";
import { meetingSpeakers } from "./pl/meeting-speakers.ts";
import { meetingSummary } from "./pl/meeting-summary.ts";
import { meetings } from "./pl/meetings.ts";
import { onboarding } from "./pl/onboarding.ts";
import { records } from "./pl/records.ts";
import { account } from "./pl/settings/account.ts";
import { general } from "./pl/settings/general.ts";
import { meetingSettings } from "./pl/settings/meetingSettings.ts";
import { models } from "./pl/settings/models.ts";
import { parts } from "./pl/settings/parts.ts";
import { people } from "./pl/settings/people.ts";
import { privacy } from "./pl/settings/privacy.ts";
import { shortcuts } from "./pl/settings/shortcuts.ts";
import { system } from "./pl/settings/system.ts";
import { shell } from "./pl/shell.ts";
import { style } from "./pl/style.ts";
import { transforms } from "./pl/transforms.ts";
import { updates } from "./pl/updates.ts";

export const pl = {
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
    one: "{count} słowo",
    few: "{count} słowa",
    many: "{count} słów",
    other: "{count} słowa",
  },
  uiLanguageSection: "Język aplikacji",
  uiLanguageTitle: "Język interfejsu",
  uiLanguageDetail:
    "Dotyczy tekstów, dat i liczb w Voice. Opcja „Jak w systemie” korzysta z preferowanych języków i teraz wybiera: {language}.",
  uiLanguageSystem: "Jak w systemie",
  uiLanguageSaveFailed: "Nie udało się zapisać języka aplikacji.",
  ...meetings,
  ...mainApp,
  ...mainHub,
  ...mainMeetings,
  ...meetingSpeakers,
  ...meetingSummary,
} as const satisfies Catalog;
