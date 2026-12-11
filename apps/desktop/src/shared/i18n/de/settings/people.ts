import type { Messages } from "../../catalog.ts";
import type { people as source } from "../../settings/people.ts";

export const people = {
  "people.section": "Von dir benannte Personen",
  "people.voiceNotRemembered": "Stimme nicht gemerkt",
  "people.voiceNoSamples": "Stimme gemerkt, noch keine Stimmprofile",
  "people.voiceSamples": {
    one: "Stimme gemerkt, {count} Stimmprofil",
    other: "Stimme gemerkt, {count} Stimmprofile",
  },
  "people.recognizeOffTitle": "„Stimmen erkennen“ ist aus",
  "people.recognizeOffDetail":
    "Stimmen werden erst gemerkt und erkannt, wenn du „Stimmen erkennen“ in den Meeting-Einstellungen einschaltest.",
  "people.meetingSettingsButton": "Meeting-Einstellungen …",
  "people.emptyTitle": "Noch niemand",
  "people.emptyDescription": "Personen, die du in einem Meeting benennst, erscheinen hier.",
  "people.readFailed": "Die von dir benannten Personen konnten nicht gelesen werden.",
  "people.retry": "Erneut versuchen",
  "people.changeFailed": "Diese Person konnte nicht geändert werden.",
  "people.rename": "Umbenennen",
  "people.nameLabel": "Name",
  "people.save": "Speichern",
  "people.cancel": "Abbrechen",
  "people.rememberButton": "Stimme merken …",
  "people.rememberTitle": "Stimme von {name} merken?",
  "people.rememberDescription":
    "Jedes Mal, wenn du {name} in einem Meeting benennst, speichert Voice ein Stimmprofil, also ein paar Zahlen, die beschreiben, wie die Person klingt. So können spätere Meetings sie benennen. Voice behält höchstens 8, nur auf diesem Mac.",
  "people.rememberConsent": "{name} hat zugestimmt, dass Voice sich die Stimme merkt",
  "people.rememberConfirm": "Stimme merken",
  "people.forgetButton": "Stimme vergessen …",
  "people.forgetTitle": "Stimme von {name} vergessen?",
  "people.forgetDescription":
    "Alle Stimmprofile von {name} werden gelöscht, und spätere Meetings benennen die Person nicht mehr anhand der Stimme. Der Name bleibt. Das kann nicht rückgängig gemacht werden.",
  "people.forgetConfirm": "Stimme vergessen",
  "people.deleteButton": "Löschen …",
  "people.deleteTitle": "{name} löschen?",
  "people.deleteDescription":
    "{name} und alle Stimmprofile werden von diesem Mac gelöscht. Namen in früheren Meetings bleiben. Das kann nicht rückgängig gemacht werden.",
  "people.deleteConfirm": "Löschen",
} as const satisfies Messages<typeof source>;
