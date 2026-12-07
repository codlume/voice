import type { Messages } from "../catalog.ts";
import type { mainApp as source } from "../en/main-app.ts";

export const mainApp = {
  menuView: "Darstellung",
  menuActualSize: "Originalgröße",
  menuZoomIn: "Vergrößern",
  menuZoomOut: "Verkleinern",
  trayAllowAccessibility: "Kurzbefehl aus: Bedienungshilfen erlauben …",
  trayAllowMicrophone: "Mikrofon aus: Zugriff erlauben …",
  traySignIn: "Bei Voice anmelden…",
  trayOpenVoice: "Voice öffnen",
  trayCopyLastTranscript: "Letztes Transkript kopieren",
  trayDownloadUpdate: "Update laden …",
  trayRestartToUpdate: "Für Update neu starten …",
  trayCheckForUpdates: "Nach Updates suchen …",
  trayQuit: "Beenden",
  updateFailedTitle: "Voice-Update",
  updateFailedReopening:
    "Das Update konnte nicht installiert werden. Voice öffnet wieder die aktuelle Version, damit du weiter diktieren und es erneut versuchen kannst.",
  updateStillStopping:
    "Voice wird noch beendet. Beende Voice und öffne es erneut, bevor du aktualisierst.",
  updateStopFailed:
    "Voice konnte nicht sicher beendet werden. Beende Voice und öffne es erneut, bevor du aktualisierst.",
  appRestarting: "Voice wird neu gestartet.",
  appClosing: "Voice wird beendet.",
  microphonesReconnecting:
    "Mikrofone sind nicht verfügbar, während Voice die Verbindung wiederherstellt.",
  microphonesListFailed:
    "Mikrofone konnten nicht aufgelistet werden. Öffne Voice erneut, um es noch einmal zu versuchen.",
  settingSaveFailed: "Diese Einstellung konnte nicht gespeichert werden. Versuche es erneut.",
  modelUninstallLoadingAsr: "Warte, bis das Sprachmodell fertig geladen ist.",
  modelUninstallLoadingCleanup: "Warte, bis das Bereinigungsmodell fertig geladen ist.",
  modelUninstallLoadingTransform: "Warte, bis das Umformungsmodell fertig geladen ist.",
  modelUninstallWhileDictating: "Beende das Diktat und deinstalliere dann das Sprachmodell.",
  modelUninstallWhileTransforming:
    "Schließe die Umformung ab und deinstalliere dann das Umformungsmodell.",
  updatesDisabledDevelopment: "Updates sind in Entwicklungs-Builds deaktiviert.",
  updatesUnavailable: "Updates sind in diesem Build nicht verfügbar.",
  asrLoadFailed: "Sprachmodell konnte nicht geladen werden",
  cleanupLoadFailed: "Bereinigungsmodell konnte nicht geladen werden",
  sessionAsrMissing: "Richte zuerst das Sprachmodell in Voice ein",
  sessionAsrDownloading: "Das Sprachmodell wird noch heruntergeladen",
  sessionHelperStopped: "Voice-Hilfsprozess wurde beendet",
  sessionHelperTimeout: "Voice-Hilfsprozess antwortet nicht",
  sessionTranscribeGaveUp: "Transkription wurde nicht abgeschlossen",
  sessionMicrophoneFailed: "Mikrofon konnte nicht verwendet werden",
  sessionCaptureFailed: "Diktat konnte nicht gestartet werden",
} as const satisfies Messages<typeof source>;
