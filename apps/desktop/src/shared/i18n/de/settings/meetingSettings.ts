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
  "meetingSettings.speakerNamesTitle": "Namen der Sprechenden",
  "meetingSettings.nameFromCalendarTitle": "Sprechende aus meinem Kalender benennen",
  "meetingSettings.nameFromCalendarDetail":
    "Wenn du ein Meeting stoppst, liest Voice die Gästeliste des Kalenderereignisses, in dem du warst, und benennt damit die Sprechenden. Wenn du dies ausschaltest, liest Voice deinen Kalender nicht mehr.",
  "meetingSettings.calendarNeedsAccess":
    "Voice braucht Zugriff auf deine Kalender, um die Gästeliste zu lesen.",
  "meetingSettings.calendarAllow": "Zugriff erlauben",
  "meetingSettings.calendarGranted": "Voice liest die Gäste des Ereignisses, das du aufnimmst.",
  "meetingSettings.calendarDenied":
    "Der Kalenderzugriff ist für Voice aus. Schalte ihn in den Systemeinstellungen ein.",
  "meetingSettings.calendarOpenSettings": "Systemeinstellungen öffnen",
  "meetingSettings.calendarUnavailable":
    "Deine Organisation oder die Bildschirmzeit verwaltet den Kalenderzugriff auf diesem Mac.",
  "meetingSettings.calendarAccessFailed": "Der Kalenderzugriff konnte nicht angefragt werden.",
  "meetingSettings.peopleDetail":
    "Benenne Personen um, die Voice kennt, oder lösche ihre Stimme oder sie selbst.",
  "meetingSettings.peopleManage": "Personen verwalten",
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
