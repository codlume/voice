import type { Messages } from "../catalog.ts";
import type { mainApp as source } from "../en/main-app.ts";

export const mainApp = {
  menuView: "Présentation",
  menuActualSize: "Taille réelle",
  menuZoomIn: "Zoom avant",
  menuZoomOut: "Zoom arrière",
  trayAllowAccessibility: "Raccourci désactivé : autoriser Accessibilité…",
  trayAllowMicrophone: "Micro désactivé : autoriser l’accès…",
  traySignIn: "Se connecter à Voice…",
  trayOpenVoice: "Ouvrir Voice",
  trayCopyLastTranscript: "Copier la dernière transcription",
  trayDownloadUpdate: "Télécharger la mise à jour…",
  trayRestartToUpdate: "Redémarrer pour mettre à jour…",
  trayCheckForUpdates: "Rechercher des mises à jour…",
  trayQuit: "Quitter",
  updateFailedTitle: "Mise à jour de Voice",
  updateFailedReopening:
    "La mise à jour n’a pas pu être installée. Voice va rouvrir sa version actuelle pour que vous puissiez continuer à dicter et réessayer.",
  updateStillStopping:
    "Voice est encore en cours d’arrêt. Quittez et rouvrez Voice avant la mise à jour.",
  updateStopFailed:
    "Voice n’a pas pu s’arrêter correctement. Quittez et rouvrez Voice avant la mise à jour.",
  appRestarting: "Voice redémarre.",
  appClosing: "Voice se ferme.",
  microphonesReconnecting: "Les micros sont indisponibles pendant la reconnexion de Voice.",
  microphonesListFailed: "Impossible de lister les micros. Rouvrez Voice pour réessayer.",
  settingSaveFailed: "Impossible d’enregistrer ce réglage. Réessayez.",
  modelUninstallLoadingAsr: "Attendez la fin du chargement du modèle vocal.",
  modelUninstallLoadingCleanup: "Attendez la fin du chargement du modèle de nettoyage.",
  modelUninstallLoadingTransform: "Attendez la fin du chargement du modèle de transformation.",
  modelUninstallWhileDictating: "Terminez la dictée, puis désinstallez le modèle vocal.",
  modelUninstallWhileTransforming:
    "Terminez la transformation, puis désinstallez le modèle de transformation.",
  updatesDisabledDevelopment:
    "Les mises à jour sont désactivées dans les versions de développement.",
  updatesUnavailable: "Les mises à jour ne sont pas disponibles dans cette version.",
  asrLoadFailed: "Échec du chargement du modèle vocal",
  cleanupLoadFailed: "Échec du chargement du modèle de nettoyage",
  sessionAsrMissing: "Configurez d’abord le modèle vocal dans Voice",
  sessionAsrDownloading: "Le modèle vocal est encore en cours de téléchargement",
  sessionHelperStopped: "Le module auxiliaire de Voice s’est arrêté",
  sessionHelperTimeout: "Le module auxiliaire de Voice n’a pas répondu",
  sessionTranscribeGaveUp: "La transcription n’a pas abouti",
  sessionMicrophoneFailed: "Impossible d’utiliser le micro",
  sessionCaptureFailed: "La dictée n’a pas pu démarrer",
} as const satisfies Messages<typeof source>;
