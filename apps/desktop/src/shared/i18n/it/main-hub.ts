import type { Messages } from "../catalog.ts";
import type { mainHub as source } from "../en/main-hub.ts";

export const mainHub = {
  historyEntryGone: "Questa trascrizione non è più nella tua cronologia.",
  historySavedDeleteFailed:
    "Impossibile eliminare questa trascrizione dalla cronologia salvata. Riprova.",
  historyClearFailed: "Impossibile cancellare la cronologia salvata. Riprova.",
  historyRetentionFailed: "Impossibile cambiare dove viene conservata la cronologia. Riprova.",
  insightsClearFailed: "Impossibile cancellare le statistiche. Riprova.",
  meetingNotesSaveFailed: "Impossibile salvare le tue note. Riprova.",
  meetingRenameFailed: "Impossibile rinominare questa riunione. Riprova.",
  meetingSpeakerRenameFailed: "Impossibile rinominare questo interlocutore. Riprova.",
  meetingDeleteFailed: "Impossibile eliminare questa riunione. Riprova.",
  meetingFoldersChangeFailed: "Impossibile cambiare le cartelle di questa riunione. Riprova.",
  meetingSettingsSaveFailed: "Impossibile salvare le impostazioni delle riunioni. Riprova.",
  meetingExportFailed: "Impossibile salvare il file. Prova un'altra posizione.",
  personChangeFailed: "Impossibile modificare questa persona. Riprova.",
  meetingToggleStart: "Avvia riunione",
  meetingToggleStop: "Termina riunione",
  meetingToggleWait: "Avvio riunione…",
  folderNameRequired: "Prima dai un nome alla cartella.",
  folderCreateFailed: "Impossibile creare questa cartella. Riprova.",
  folderChangeFailed: "Impossibile modificare questa cartella. Riprova.",
  folderDeleteFailed: "Impossibile eliminare questa cartella. Riprova.",
  accountUnavailable: "Gli account non sono disponibili in questa build.",
  accountUnavailableDevelopment: "Imposta VOICE_API_URL per accedere da una build di sviluppo.",
  accountPasteCode: "Incolla l'intero codice mostrato nel browser.",
  accountSignInBrowserFailed: "Impossibile aprire il browser per accedere.",
  accountSignInOffline: "Impossibile raggiungere il server di Voice. Controlla la connessione.",
  accountSignInRejected: "Il server di Voice non ha accettato questo accesso.",
  accountStaleCode:
    "Questo codice appartiene a un accesso precedente. Incolla il codice mostrato ora nel browser.",
  accountSessionEnded: "Il tuo accesso è scaduto o è stato revocato.",
  accountDeleteFailed: "Impossibile eliminare il tuo account. Riprova.",
  accountDeleteOffline:
    "Impossibile raggiungere Voice. Controlla la connessione e riprova a eliminare l'account.",
  accountDeleteReauth: "Accedi di nuovo prima di eliminare l'account.",
  accountDeleteCapturing: "Interrompi la registrazione prima di eliminare l'account.",
  accountRevokeFailed:
    "Impossibile terminare l'accesso precedente. Riprova prima di eliminare l'account.",
  accountSignedInAsOther:
    "Hai effettuato l'accesso come {email}, quindi Voice non ha eliminato {otherEmail}.",
  accountStillSignedInAs:
    "Voice ha effettuato l'accesso come {email}, quindi non ha eliminato {otherEmail}.",
  accountNameShape: "Il nome non era nel formato previsto.",
  accountFirstNameRequired: "Inserisci un nome.",
  accountNameTooLong: "Un nome può contenere al massimo {max} caratteri.",
  accountNameSignedOut: "Accedi per cambiare il tuo nome.",
  accountNameDeleting: "Non puoi cambiare il nome durante l'eliminazione dell'account.",
  accountNameSaving: "Il tuo nome è ancora in fase di salvataggio.",
  accountNameSaveFailed: "Impossibile salvare il tuo nome. Riprova.",
  accountNameOffline:
    "Impossibile raggiungere Voice. Controlla la connessione e salva di nuovo il tuo nome.",
  updateNewTranscript: "È arrivata una nuova trascrizione. Controllala, poi riavvia.",
  updateTranscriptUnsaved:
    "La tua ultima trascrizione non è salvata da nessuna parte. Copiala, poi riavvia.",
  updateCheckFailed:
    "Impossibile verificare gli aggiornamenti. Controlla la connessione e riprova.",
  updateDownloadFailed:
    "Impossibile scaricare l'aggiornamento. Controlla la connessione e riprova.",
  updateInstallFailed: "Impossibile installare l'aggiornamento. Esci e riapri Voice, poi riprova.",
  updateRestartFailed:
    "Voice non è riuscito a riavviarsi per l'aggiornamento. Esci e riapri Voice, poi riprova.",
  updateNotReady: "Nessun aggiornamento pronto da installare.",
  updateFinishDictation: "Termina la dettatura prima di riavviare Voice.",
  updateRestarting: "Voice si sta riavviando per un aggiornamento.",
  microphonePermissionDenied:
    "Voice non ha accesso al microfono. Attivalo in Impostazioni di Sistema > Privacy e sicurezza > Microfono, poi prova di nuovo.",
  microphoneDeviceFailed:
    "Voice non è riuscito ad aprire questo microfono. Scegline un altro o verifica che sia collegato.",
  microphoneBusy: "Termina la dettatura, poi prova di nuovo.",
  microphoneTestFailed:
    "Il test del microfono non è riuscito. Riprova o scegli un altro microfono.",
  microphoneStartFailed: "Voice non è riuscito ad avviare il microfono. Prova di nuovo.",
  microphoneTestReconnected:
    "Il test del microfono si è interrotto mentre Voice si riconnetteva. Prova di nuovo.",
  settingsAssignmentsSaveFailed: "Impossibile salvare queste assegnazioni delle app.",
  settingsSaveRejected: "Impossibile salvare queste impostazioni.",
  settingsInstalledAppsFailed: "L'helper non ha elencato le app installate.",
  notepadWindowTitle: "Blocco note della riunione",
} as const satisfies Messages<typeof source>;
