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
  "meetingSettings.speakerNamesTitle": "Nomi di chi parla",
  "meetingSettings.nameFromCalendarTitle": "Prendi i nomi di chi parla dal mio calendario",
  "meetingSettings.nameFromCalendarDetail":
    "Quando interrompi una riunione, Voice legge l'elenco degli invitati dell'evento del calendario in cui eri e lo usa per dare un nome a chi parla. Se disattivi l'opzione, Voice smette di leggere il tuo calendario.",
  "meetingSettings.calendarNeedsAccess":
    "Voice ha bisogno di accedere ai tuoi calendari per leggere l'elenco degli invitati.",
  "meetingSettings.calendarAllow": "Consenti accesso",
  "meetingSettings.calendarGranted": "Voice legge gli invitati dell'evento che registri.",
  "meetingSettings.calendarDenied":
    "L'accesso al calendario è disattivato per Voice. Attivalo in Impostazioni di Sistema.",
  "meetingSettings.calendarOpenSettings": "Apri Impostazioni di Sistema",
  "meetingSettings.calendarUnavailable":
    "La tua organizzazione o Tempo di utilizzo gestisce l'accesso al calendario su questo Mac.",
  "meetingSettings.calendarAccessFailed": "Impossibile chiedere l'accesso al calendario.",
  "meetingSettings.peopleDetail":
    "Rinomina le persone che Voice conosce, oppure dimentica la loro voce o eliminale.",
  "meetingSettings.peopleManage": "Gestisci persone",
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
