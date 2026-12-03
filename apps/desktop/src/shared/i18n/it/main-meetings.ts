import type { Messages } from "../catalog.ts";
import type { mainMeetings as source } from "../en/main-meetings.ts";

export const mainMeetings = {
  meetingGone: "Questa riunione non è più su questo Mac.",
  meetingNotRecording: "La riunione non è in registrazione.",
  meetingCannotResume: "Questa riunione non può essere ripresa ora.",
  meetingNoLongerKeepable: "Questa riunione non chiede più di essere conservata.",
  meetingNoLongerDiscardable: "Questa riunione non può più essere scartata.",
  meetingSummaryNotNow: "Ora non è possibile scrivere un riassunto.",
  meetingNoAudioToRetranscribe: "Non c'è audio conservato da trascrivere di nuovo.",
  meetingNoAudioToDelete: "Non c'è audio conservato da eliminare.",
  meetingAudioDeleteFailed: "Impossibile eliminare l'audio. Riprova.",
  meetingStartFailed: "Impossibile avviare la registrazione. Controlla il microfono e riprova.",
  meetingReconnecting: "Voice si sta riconnettendo. Riprova.",
  meetingStopOtherFirst: "Prima termina l'altra riunione.",
  meetingOldAudioClearFailed:
    "Voice non è riuscito a cancellare il vecchio audio di questa riunione. Riprova.",
  meetingCannotNow: "Ora non è possibile farlo.",
  meetingAlreadyLive: "Una riunione è già in registrazione o in pausa.",
  meetingDidNotStart: "La registrazione non è partita.",
  meetingStillStarting: "La riunione si sta ancora avviando.",
  meetingMicNotAllowed: "Voice non è autorizzato a registrare il microfono.",
  meetingSystemAudioNotAllowed: "Voice non è autorizzato a registrare l'audio di sistema.",
  meetingMicStopped: "Il microfono si è fermato.",
  meetingSystemAudioStopped: "L'audio di sistema si è fermato.",
  meetingDidNotStartRetry: "La registrazione non è partita. Riprova.",
  meetingHelperStopped: "L'helper audio di Voice si è fermato. Riprova.",
  summaryTooShort: "La riunione era troppo breve per un riassunto.",
  summaryNoTranscript: "Non c'è nessuna trascrizione da riassumere.",
  summaryModelUnavailable: "Scarica il modello per i riassunti, poi riprova.",
  summaryTimedOut: "Il riassunto ha richiesto troppo tempo.",
  summaryRejected: "Il modello per i riassunti non ha prodotto un riassunto utilizzabile.",
  summaryModelStopped: "Il modello per i riassunti si è fermato.",
  transformSelectionFailed: "Impossibile leggere la selezione",
  transformTimedOut: "La trasformazione ha richiesto troppo tempo. Testo invariato",
  transformRejected: "La trasformazione non ha dato un risultato utilizzabile. Testo invariato",
  transformModelStopped: "Il modello di trasformazione si è fermato. Testo invariato",
  transformNoLast: "Non c'è un'ultima trasformazione da copiare.",
  transformFallbackName: "Trasformazione",
  transformClosing: "Voice si sta chiudendo.",
  transformModelNotInstalled: "Il modello di trasformazione non è installato.",
  cleanupEngineStopped: "Il modello di pulizia si è fermato inaspettatamente.",
  transformEngineStopped: "Il modello di trasformazione si è fermato inaspettatamente.",
  noticeAudioStopped:
    "L'audio ha smesso di arrivare, quindi la riunione è in pausa. Riprendi per continuare a registrare.",
  noticeMicNotAllowed:
    "Voice non è più autorizzato a registrare il microfono, quindi la riunione è in pausa. Riprendi per continuare a registrare.",
  noticeSystemAudioNotAllowed:
    "Voice non è più autorizzato a registrare l'audio di sistema, quindi la riunione è in pausa. Riprendi per continuare a registrare.",
  noticeMicStopped:
    "Il microfono si è fermato, quindi la riunione è in pausa. Riprendi per continuare a registrare.",
  noticeSystemAudioStopped:
    "L'audio di sistema si è fermato, quindi la riunione è in pausa. Riprendi per continuare a registrare.",
  noticeSystemAudioDenied:
    "Voice non è autorizzato a registrare l'audio di sistema, quindi questa riunione registra solo il tuo microfono.",
  noticeSystemAudioFailed:
    "Impossibile registrare l'audio di sistema, quindi questa riunione registra solo il tuo microfono.",
  noticeRestartBlocked:
    "C'è una riunione in corso, quindi Voice non si è riavviato. Termina la riunione, poi riavvia per installare l'aggiornamento.",
  noticeMaxLengthReached: "La registrazione si è fermata alla durata massima.",
  noticeSilenceStopped: "La registrazione si è fermata dopo 10 minuti senza parlato.",
  noticeAtMaxLength: "Questa riunione ha raggiunto la durata massima e non può registrare oltre.",
  noticeFinalPassNoSpeakerModels:
    "Il riconoscimento degli interlocutori non è scaricato, quindi non è stato possibile creare la trascrizione finale. Scaricalo in Configura Riunioni, poi riprova. La trascrizione in tempo reale e l'audio vengono conservati.",
  noticeFinalPassFailed:
    "Impossibile creare la trascrizione finale. La trascrizione in tempo reale viene conservata, e così l'audio finché non riprovi o lo elimini.",
  noticeAudioDeleteFailed:
    "Voice non è riuscito a eliminare l'audio di questa riunione. Usa Elimina audio per riprovare. Voice riprova anche ogni volta che si apre.",
  noticeSummaryFailed: "Impossibile scrivere il riassunto.",
  noticeSummaryReady: "Il tuo riassunto è pronto.",
} as const satisfies Messages<typeof source>;
