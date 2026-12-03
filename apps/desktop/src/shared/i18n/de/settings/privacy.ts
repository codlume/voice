import type { Messages } from "../../catalog.ts";
import type { privacy as source } from "../../settings/privacy.ts";

export const privacy = {
  "privacy.retentionMemory": "Bis zum Beenden",
  "privacy.retentionDay": "24 Stunden",
  "privacy.retentionMonth": "30 Tage",
  "privacy.retentionForever": "Unbegrenzt",
  "privacy.olderLossTitle": "Verlauf {period} aufbewahren?",
  "privacy.olderLossDescription": {
    one: "{count} älteres Transkript wird aus deinem Verlauf gelöscht. Das kann nicht rückgängig gemacht werden.",
    other:
      "{count} ältere Transkripte werden aus deinem Verlauf gelöscht. Das kann nicht rückgängig gemacht werden.",
  },
  "privacy.olderLossConfirm": "Ältere löschen",
  "privacy.savedLossTitle": "Verlauf nur aufbewahren, bis du Voice beendest?",
  "privacy.savedLossDescription": {
    one: "{count} gespeichertes Transkript wird jetzt von diesem Mac gelöscht. Die Startseite zeigt es noch, bis du Voice beendest. Das kann nicht rückgängig gemacht werden.",
    other:
      "{count} gespeicherte Transkripte werden jetzt von diesem Mac gelöscht. Die Startseite zeigt sie noch, bis du Voice beendest. Das kann nicht rückgängig gemacht werden.",
  },
  "privacy.savedLossConfirm": "Von diesem Mac löschen",
  "privacy.diagnosticsSection": "Diagnose",
  "privacy.diagnosticsTitle": "Absturzberichte teilen",
  "privacy.diagnosticsDetail":
    "Sendet Abstürze, Diktier-Zeitmessungen und App-Ereignisse, etwa einen Neustart des Hilfsprozesses oder eine fehlgeschlagene Bereinigung. Sendet nie deine Worte, Audiodaten, deine Zwischenablage oder die App, in die du diktierst. Das Einschalten wirkt ab dem nächsten Start von Voice. Das Ausschalten stoppt das Senden sofort.",
  "privacy.meetingsSection": "Meetings",
  "privacy.keepMeetingsTitle": "Meetings aufbewahren",
  "privacy.readingMeetings": "Deine Meetings werden gelesen …",
  "privacy.meetingSettingsButton": "Meeting-Einstellungen …",
  "privacy.insightsSection": "Statistik",
  "privacy.clearInsightsTitle": "Statistik löschen",
  "privacy.clearInsightsDetail":
    "Löscht Wortzahlen, Tempo, Korrekturen, Serien und App-Nutzung von diesem Mac. Dein Wörterbuch und deine Textbausteine bleiben erhalten.",
  "privacy.clearButton": "Löschen …",
  "privacy.clearInsightsConfirmTitle": "Statistik löschen?",
  "privacy.clearInsightsConfirmDescription":
    "Wörter, Tempo, Korrekturen, Serien und App-Nutzung beginnen wieder bei null. Das kann nicht rückgängig gemacht werden.",
  "privacy.clearConfirm": "Löschen",
  "privacy.clearInsightsFailed": "Die Statistik konnte nicht gelöscht werden.",
  "privacy.historySection": "Verlauf",
  "privacy.keepHistoryTitle": "Verlauf aufbewahren",
  "privacy.keepHistoryDetail":
    "Deine Transkripte auf der Startseite. Ein gespeicherter Verlauf bleibt auf diesem Mac. Audio wird nie gespeichert.",
  "privacy.changeRetentionFailed": "Die Aufbewahrung deines Verlaufs konnte nicht geändert werden.",
  "privacy.clearHistoryTitle": "Verlauf löschen",
  "privacy.clearHistoryDetail":
    "Löscht jedes Transkript in deinem Verlauf, im Arbeitsspeicher und auf diesem Mac.",
  "privacy.clearHistoryConfirmTitle": "Verlauf löschen?",
  "privacy.clearHistoryConfirmDescription":
    "Jedes Transkript in deinem Verlauf wird gelöscht. Das kann nicht rückgängig gemacht werden.",
  "privacy.clearHistoryFailed": "Der Verlauf konnte nicht gelöscht werden.",
} as const satisfies Messages<typeof source>;
