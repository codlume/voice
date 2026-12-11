import type { Messages } from "../../catalog.ts";
import type { meetingSettings as source } from "../../settings/meetingSettings.ts";

export const meetingSettings = {
  "meetingSettings.title": "Meeting-Einstellungen",
  "meetingSettings.close": "Meeting-Einstellungen schließen",
  "meetingSettings.saveFailed": "Die Meeting-Einstellungen konnten nicht gespeichert werden.",
  "meetingSettings.maxLengthTitle": "Maximale Länge",
  "meetingSettings.maxLengthDetail":
    "Die Aufnahme stoppt bei dieser Länge. Du wirst 5 Minuten vorher gewarnt.",
  "meetingSettings.silencePromptTitle": "Nach 10 Minuten Stille nachfragen",
  "meetingSettings.silencePromptDetail":
    "Prüft, ob das Meeting vorbei ist, wenn 10 Minuten lang niemand gesprochen hat.",
  "meetingSettings.openSummaryTitle": "Zusammenfassung öffnen, wenn fertig",
  "meetingSettings.openSummaryDetail":
    "Zeigt das Meeting hier, sobald seine Zusammenfassung erstellt ist.",
  "meetingSettings.retentionTitle": "Meetings aufbewahren",
  "meetingSettings.autoFoldersTitle": "Automatische Ordner",
  "meetingSettings.autoFoldersDetail":
    "Fügt ein Meeting jedem automatischen Ordner hinzu, dessen Wort in seinem Titel vorkommt.",
  "meetingSettings.recognizeVoicesTitle": "Stimmen erkennen",
  "meetingSettings.recognizeVoicesDetail":
    "Merkt sich die Stimmen der Personen, die du benennst, damit spätere Meetings sie benennen können. Stimmprofile bleiben auf diesem Mac und werden gelöscht, wenn du dies ausschaltest.",
  "meetingSettings.shortenTitle": "Meetings {period} aufbewahren?",
  "meetingSettings.shortenDescription": {
    one: "{count} älteres Meeting wird mit Transkript, Zusammenfassungen und deinen Gedanken gelöscht. Das kann nicht rückgängig gemacht werden.",
    other:
      "{count} ältere Meetings werden mit ihren Transkripten, Zusammenfassungen und deinen Gedanken gelöscht. Das kann nicht rückgängig gemacht werden.",
  },
  "meetingSettings.shortenConfirm": "Ältere löschen",
} as const satisfies Messages<typeof source>;
