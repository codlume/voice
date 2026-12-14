import type { Catalog } from "./catalog.ts";
import { flowBar } from "./pt/flowBar.ts";
import { help } from "./pt/help.ts";
import { home } from "./pt/home.ts";
import { mainApp } from "./pt/main-app.ts";
import { mainHub } from "./pt/main-hub.ts";
import { mainMeetings } from "./pt/main-meetings.ts";
import { meetingSpeakers } from "./pt/meeting-speakers.ts";
import { meetingSummary } from "./pt/meeting-summary.ts";
import { meetings } from "./pt/meetings.ts";
import { onboarding } from "./pt/onboarding.ts";
import { records } from "./pt/records.ts";
import { account } from "./pt/settings/account.ts";
import { general } from "./pt/settings/general.ts";
import { meetingSettings } from "./pt/settings/meetingSettings.ts";
import { models } from "./pt/settings/models.ts";
import { parts } from "./pt/settings/parts.ts";
import { people } from "./pt/settings/people.ts";
import { privacy } from "./pt/settings/privacy.ts";
import { shortcuts } from "./pt/settings/shortcuts.ts";
import { system } from "./pt/settings/system.ts";
import { shell } from "./pt/shell.ts";
import { style } from "./pt/style.ts";
import { transforms } from "./pt/transforms.ts";
import { updates } from "./pt/updates.ts";

export const pt = {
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
    one: "{count} palavra",
    many: "{count} de palavras",
    other: "{count} palavras",
  },
  uiLanguageSection: "Idioma do app",
  uiLanguageTitle: "Idioma da interface",
  uiLanguageDetail:
    "Usado nos textos, datas e números do Voice. A opção “Padrão” segue seus idiomas preferidos e agora usa {language}.",
  uiLanguageSystem: "Padrão",
  uiLanguageSaveFailed: "Não foi possível salvar o idioma do app.",
  ...meetings,
  ...mainApp,
  ...mainHub,
  ...mainMeetings,
  ...meetingSpeakers,
  ...meetingSummary,
} as const satisfies Catalog;
