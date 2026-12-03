import type { Messages } from "../../catalog.ts";
import type { privacy as source } from "../../settings/privacy.ts";

export const privacy = {
  "privacy.retentionMemory": "Fino alla chiusura",
  "privacy.retentionDay": "24 ore",
  "privacy.retentionMonth": "30 giorni",
  "privacy.retentionForever": "Per sempre",
  "privacy.olderLossTitle": "Conservare la cronologia per {period}?",
  "privacy.olderLossDescription": {
    one: "{count} trascrizione meno recente viene eliminata dalla cronologia. Questa azione non può essere annullata.",
    many: "{count} di trascrizioni meno recenti vengono eliminate dalla cronologia. Questa azione non può essere annullata.",
    other:
      "{count} trascrizioni meno recenti vengono eliminate dalla cronologia. Questa azione non può essere annullata.",
  },
  "privacy.olderLossConfirm": "Elimina meno recenti",
  "privacy.savedLossTitle": "Conservare la cronologia solo finché non chiudi Voice?",
  "privacy.savedLossDescription": {
    one: "{count} trascrizione salvata viene eliminata ora da questo Mac. La Home la mostra finché non chiudi Voice. Questa azione non può essere annullata.",
    many: "{count} di trascrizioni salvate vengono eliminate ora da questo Mac. La Home le mostra finché non chiudi Voice. Questa azione non può essere annullata.",
    other:
      "{count} trascrizioni salvate vengono eliminate ora da questo Mac. La Home le mostra finché non chiudi Voice. Questa azione non può essere annullata.",
  },
  "privacy.savedLossConfirm": "Elimina da questo Mac",
  "privacy.diagnosticsSection": "Diagnostica",
  "privacy.diagnosticsTitle": "Condividi i rapporti sugli arresti anomali",
  "privacy.diagnosticsDetail":
    "Invia arresti anomali, tempi di dettatura ed eventi dell'app, come il riavvio di un helper o una pulizia del testo non riuscita. Non invia mai le tue parole, l'audio, gli appunti o l'app in cui detti. L'attivazione ha effetto alla prossima apertura di Voice. La disattivazione interrompe subito l'invio.",
  "privacy.meetingsSection": "Riunioni",
  "privacy.keepMeetingsTitle": "Conserva le riunioni",
  "privacy.readingMeetings": "Lettura delle riunioni…",
  "privacy.meetingSettingsButton": "Impostazioni riunioni…",
  "privacy.insightsSection": "Statistiche",
  "privacy.clearInsightsTitle": "Cancella statistiche",
  "privacy.clearInsightsDetail":
    "Elimina da questo Mac conteggi delle parole, ritmo, correzioni, serie e uso delle app. Dizionario e snippet restano.",
  "privacy.clearButton": "Cancella…",
  "privacy.clearInsightsConfirmTitle": "Cancellare le statistiche?",
  "privacy.clearInsightsConfirmDescription":
    "Parole, ritmo, correzioni, serie e uso delle app ripartono da zero. Questa azione non può essere annullata.",
  "privacy.clearConfirm": "Cancella",
  "privacy.clearInsightsFailed": "Impossibile cancellare le statistiche.",
  "privacy.historySection": "Cronologia",
  "privacy.keepHistoryTitle": "Conserva la cronologia",
  "privacy.keepHistoryDetail":
    "Le tue trascrizioni nella Home. La cronologia salvata resta su questo Mac. L'audio non viene mai salvato.",
  "privacy.changeRetentionFailed": "Impossibile cambiare dove viene conservata la cronologia.",
  "privacy.clearHistoryTitle": "Cancella cronologia",
  "privacy.clearHistoryDetail":
    "Elimina tutte le trascrizioni della cronologia, in memoria e su questo Mac.",
  "privacy.clearHistoryConfirmTitle": "Cancellare la cronologia?",
  "privacy.clearHistoryConfirmDescription":
    "Tutte le trascrizioni della cronologia vengono eliminate. Questa azione non può essere annullata.",
  "privacy.clearHistoryFailed": "Impossibile cancellare la cronologia.",
} as const satisfies Messages<typeof source>;
