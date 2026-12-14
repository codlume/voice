import type { Catalog } from "./catalog.ts";
import { flowBar } from "./es/flowBar.ts";
import { help } from "./es/help.ts";
import { home } from "./es/home.ts";
import { mainApp } from "./es/main-app.ts";
import { mainHub } from "./es/main-hub.ts";
import { mainMeetings } from "./es/main-meetings.ts";
import { meetingSpeakers } from "./es/meeting-speakers.ts";
import { meetingSummary } from "./es/meeting-summary.ts";
import { meetings } from "./es/meetings.ts";
import { onboarding } from "./es/onboarding.ts";
import { records } from "./es/records.ts";
import { account } from "./es/settings/account.ts";
import { general } from "./es/settings/general.ts";
import { meetingSettings } from "./es/settings/meetingSettings.ts";
import { models } from "./es/settings/models.ts";
import { parts } from "./es/settings/parts.ts";
import { people } from "./es/settings/people.ts";
import { privacy } from "./es/settings/privacy.ts";
import { shortcuts } from "./es/settings/shortcuts.ts";
import { system } from "./es/settings/system.ts";
import { shell } from "./es/shell.ts";
import { style } from "./es/style.ts";
import { transforms } from "./es/transforms.ts";
import { updates } from "./es/updates.ts";

export const es = {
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
    one: "{count} palabra",
    many: "{count} de palabras",
    other: "{count} palabras",
  },
  uiLanguageSection: "Idioma de la app",
  uiLanguageTitle: "Idioma de la interfaz",
  uiLanguageDetail:
    "Se usa para los textos, las fechas y los números de Voice. “Predeterminado” sigue tus idiomas preferidos y ahora muestra {language}.",
  uiLanguageSystem: "Predeterminado",
  uiLanguageSaveFailed: "No se pudo guardar el idioma de la app.",
  ...meetings,
  ...mainApp,
  ...mainHub,
  ...mainMeetings,
  ...meetingSpeakers,
  ...meetingSummary,
} as const satisfies Catalog;
