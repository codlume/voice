import type { Messages } from "../../catalog.ts";
import type { meetingSettings as source } from "../../settings/meetingSettings.ts";

export const meetingSettings = {
  "meetingSettings.title": "Impostazioni riunioni",
  "meetingSettings.close": "Chiudi impostazioni riunioni",
  "meetingSettings.saveFailed": "Impossibile salvare le impostazioni delle riunioni.",
  "meetingSettings.maxLengthTitle": "Durata massima",
  "meetingSettings.maxLengthDetail":
    "La registrazione si ferma a questa durata. Ricevi un avviso 5 minuti prima.",
  "meetingSettings.silencePromptTitle": "Chiedi dopo 10 minuti di silenzio",
  "meetingSettings.silencePromptDetail":
    "Verifica se la riunione è finita quando nessuno parla da 10 minuti.",
  "meetingSettings.openSummaryTitle": "Apri il riassunto quando è pronto",
  "meetingSettings.openSummaryDetail":
    "Mostra qui la riunione non appena il suo riassunto è scritto.",
  "meetingSettings.retentionTitle": "Conserva le riunioni",
  "meetingSettings.autoFoldersTitle": "Cartelle automatiche",
  "meetingSettings.autoFoldersDetail":
    "Aggiunge una riunione a ogni cartella automatica la cui parola compare nel titolo.",
  "meetingSettings.recognizeVoicesTitle": "Riconosci le voci",
  "meetingSettings.recognizeVoicesDetail":
    "Ricorda le voci delle persone a cui dai un nome, così le riunioni successive possono riconoscerle. Le impronte vocali restano su questo Mac e vengono dimenticate se disattivi l'opzione.",
  "meetingSettings.shortenTitle": "Conservare le riunioni per {period}?",
  "meetingSettings.shortenDescription": {
    one: "{count} riunione meno recente viene eliminata con trascrizione, riassunti e le tue note. Questa azione non può essere annullata.",
    many: "{count} di riunioni meno recenti vengono eliminate con trascrizioni, riassunti e le tue note. Questa azione non può essere annullata.",
    other:
      "{count} riunioni meno recenti vengono eliminate con trascrizioni, riassunti e le tue note. Questa azione non può essere annullata.",
  },
  "meetingSettings.shortenConfirm": "Elimina meno recenti",
} as const satisfies Messages<typeof source>;
