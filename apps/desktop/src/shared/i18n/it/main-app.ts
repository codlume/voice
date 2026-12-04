import type { Messages } from "../catalog.ts";
import type { mainApp as source } from "../en/main-app.ts";

export const mainApp = {
  menuView: "Vista",
  menuActualSize: "Dimensioni reali",
  menuZoomIn: "Ingrandisci",
  menuZoomOut: "Riduci",
  trayAllowAccessibility: "Abbreviazione disattivata: consenti Accessibilità…",
  trayAllowMicrophone: "Microfono disattivato: consenti l'accesso…",
  traySignIn: "Accedi a Voice…",
  trayOpenVoice: "Apri Voice",
  trayCopyLastTranscript: "Copia ultima trascrizione",
  trayDownloadUpdate: "Scarica aggiornamento…",
  trayRestartToUpdate: "Riavvia per aggiornare…",
  trayCheckForUpdates: "Verifica aggiornamenti…",
  trayQuit: "Esci",
  updateFailedTitle: "Aggiornamento di Voice",
  updateFailedReopening:
    "Impossibile installare l'aggiornamento. Voice riaprirà la versione attuale così puoi continuare a dettare e riprovare.",
  updateStillStopping: "Voice si sta ancora chiudendo. Esci e riapri Voice prima di aggiornare.",
  updateStopFailed:
    "Voice non è riuscito a chiudersi in sicurezza. Esci e riapri Voice prima di aggiornare.",
  appRestarting: "Voice si sta riavviando.",
  appClosing: "Voice si sta chiudendo.",
  microphonesReconnecting: "I microfoni non sono disponibili mentre Voice si riconnette.",
  settingSaveFailed: "Impossibile salvare questa impostazione. Riprova.",
  modelUninstallLoadingAsr: "Attendi il caricamento completo del modello vocale.",
  modelUninstallLoadingCleanup: "Attendi il caricamento completo del modello di pulizia.",
  modelUninstallLoadingTransform: "Attendi il caricamento completo del modello di trasformazione.",
  modelUninstallWhileDictating: "Termina la dettatura, poi disinstalla il modello vocale.",
  modelUninstallWhileTransforming:
    "Termina la trasformazione, poi disinstalla il modello di trasformazione.",
  updatesDisabledDevelopment: "Gli aggiornamenti sono disattivati nelle build di sviluppo.",
  updatesUnavailable: "Gli aggiornamenti non sono disponibili in questa build.",
  asrLoadFailed: "Impossibile caricare il modello vocale",
  sessionAsrMissing: "Prima configura il modello vocale in Voice",
  sessionAsrDownloading: "Il modello vocale è ancora in download",
  sessionHelperStopped: "L'helper di Voice si è fermato",
  sessionHelperTimeout: "L'helper di Voice non ha risposto",
  sessionTranscribeGaveUp: "La trascrizione non è stata completata",
} as const satisfies Messages<typeof source>;
