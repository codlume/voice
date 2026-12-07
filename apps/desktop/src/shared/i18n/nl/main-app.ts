import type { Messages } from "../catalog.ts";
import type { mainApp as source } from "../en/main-app.ts";

export const mainApp = {
  menuView: "Weergave",
  menuActualSize: "Werkelijke grootte",
  menuZoomIn: "Zoom in",
  menuZoomOut: "Zoom uit",
  trayAllowAccessibility: "Sneltoets uit: sta Toegankelijkheid toe…",
  trayAllowMicrophone: "Microfoon uit: sta toegang toe…",
  traySignIn: "Inloggen bij Voice…",
  trayOpenVoice: "Open Voice",
  trayCopyLastTranscript: "Kopieer laatste transcriptie",
  trayDownloadUpdate: "Download update…",
  trayRestartToUpdate: "Herstart om bij te werken…",
  trayCheckForUpdates: "Zoek naar updates…",
  trayQuit: "Stop",
  updateFailedTitle: "Voice-update",
  updateFailedReopening:
    "De update kan niet worden geïnstalleerd. Voice opent de huidige versie opnieuw, zodat je kunt blijven dicteren en het nog eens kunt proberen.",
  updateStillStopping:
    "Voice is nog aan het stoppen. Stop Voice en open het opnieuw voordat je bijwerkt.",
  updateStopFailed:
    "Voice kan niet veilig stoppen. Stop Voice en open het opnieuw voordat je bijwerkt.",
  appRestarting: "Voice wordt herstart.",
  appClosing: "Voice wordt gesloten.",
  microphonesReconnecting: "Microfoons zijn niet beschikbaar terwijl Voice opnieuw verbindt.",
  microphonesListFailed:
    "Kan microfoons niet weergeven. Open Voice opnieuw om het nog eens te proberen.",
  settingSaveFailed: "Kan deze instelling niet bewaren. Probeer het opnieuw.",
  modelUninstallLoadingAsr: "Wacht tot het spraakmodel klaar is met laden.",
  modelUninstallLoadingCleanup: "Wacht tot het opschoonmodel klaar is met laden.",
  modelUninstallLoadingTransform: "Wacht tot het transformatiemodel klaar is met laden.",
  modelUninstallWhileDictating: "Rond het dicteren af en verwijder daarna het spraakmodel.",
  modelUninstallWhileTransforming:
    "Rond de transformatie af en verwijder daarna het transformatiemodel.",
  updatesDisabledDevelopment: "Updates zijn uitgeschakeld in ontwikkelversies.",
  updatesUnavailable: "Updates zijn niet beschikbaar in deze versie.",
  asrLoadFailed: "Spraakmodel kan niet worden geladen",
  cleanupLoadFailed: "Opschoonmodel kan niet worden geladen",
  sessionAsrMissing: "Stel eerst het spraakmodel in in Voice",
  sessionAsrDownloading: "Het spraakmodel wordt nog gedownload",
  sessionHelperStopped: "Voice-helper is gestopt",
  sessionHelperTimeout: "Voice-helper reageert niet",
  sessionTranscribeGaveUp: "Transcriptie is niet voltooid",
  sessionMicrophoneFailed: "Kan de microfoon niet gebruiken",
  sessionCaptureFailed: "Dicteren kan niet starten",
} as const satisfies Messages<typeof source>;
