import type { Messages } from "../../catalog.ts";
import type { privacy as source } from "../../settings/privacy.ts";

export const privacy = {
  "privacy.retentionMemory": "Tot ik Voice stop",
  "privacy.retentionDay": "24 uur",
  "privacy.retentionMonth": "30 dagen",
  "privacy.retentionForever": "Altijd",
  "privacy.olderLossTitle": "Geschiedenis {period} bewaren?",
  "privacy.olderLossDescription": {
    one: "{count} oudere transcriptie wordt uit je geschiedenis verwijderd. Dit kan niet ongedaan worden gemaakt.",
    other:
      "{count} oudere transcripties worden uit je geschiedenis verwijderd. Dit kan niet ongedaan worden gemaakt.",
  },
  "privacy.olderLossConfirm": "Verwijder oudere",
  "privacy.savedLossTitle": "Geschiedenis alleen bewaren tot je Voice stopt?",
  "privacy.savedLossDescription": {
    one: "{count} bewaarde transcriptie wordt nu van deze Mac verwijderd. Start toont ze tot je Voice stopt. Dit kan niet ongedaan worden gemaakt.",
    other:
      "{count} bewaarde transcripties worden nu van deze Mac verwijderd. Start toont ze tot je Voice stopt. Dit kan niet ongedaan worden gemaakt.",
  },
  "privacy.savedLossConfirm": "Verwijder van deze Mac",
  "privacy.diagnosticsSection": "Diagnose",
  "privacy.diagnosticsTitle": "Deel crashrapporten",
  "privacy.diagnosticsDetail":
    "Stuurt crashes, dicteertijden en app-gebeurtenissen, zoals een herstart van de helper of mislukt opschonen. Stuurt nooit je woorden, audio, klembord of de app waarin je dicteert. Aanzetten werkt vanaf de volgende keer dat Voice opent. Uitzetten stopt het versturen meteen.",
  "privacy.meetingsSection": "Vergaderingen",
  "privacy.keepMeetingsTitle": "Bewaar vergaderingen",
  "privacy.readingMeetings": "Je vergaderingen worden gelezen…",
  "privacy.meetingSettingsButton": "Vergaderinstellingen…",
  "privacy.insightsSection": "Inzichten",
  "privacy.clearInsightsTitle": "Wis inzichten",
  "privacy.clearInsightsDetail":
    "Verwijdert je woordaantallen, tempo, correcties, reeksen en app-gebruik van deze Mac. Je woordenboek en fragmenten blijven.",
  "privacy.clearButton": "Wis…",
  "privacy.clearInsightsConfirmTitle": "Inzichten wissen?",
  "privacy.clearInsightsConfirmDescription":
    "Je woorden, tempo, correcties, reeksen en app-gebruik beginnen weer bij nul. Dit kan niet ongedaan worden gemaakt.",
  "privacy.clearConfirm": "Wis",
  "privacy.clearInsightsFailed": "Kan inzichten niet wissen.",
  "privacy.historySection": "Geschiedenis",
  "privacy.keepHistoryTitle": "Bewaar geschiedenis",
  "privacy.keepHistoryDetail":
    "Je transcripties op Start. Bewaarde geschiedenis blijft op deze Mac. Audio wordt nooit bewaard.",
  "privacy.changeRetentionFailed": "Kan niet wijzigen waar je geschiedenis wordt bewaard.",
  "privacy.clearHistoryTitle": "Wis geschiedenis",
  "privacy.clearHistoryDetail":
    "Verwijdert elke transcriptie uit je geschiedenis, in het geheugen en op deze Mac.",
  "privacy.clearHistoryConfirmTitle": "Geschiedenis wissen?",
  "privacy.clearHistoryConfirmDescription":
    "Elke transcriptie in je geschiedenis wordt verwijderd. Dit kan niet ongedaan worden gemaakt.",
  "privacy.clearHistoryFailed": "Kan geschiedenis niet wissen.",
} as const satisfies Messages<typeof source>;
