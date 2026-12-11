import type { Messages } from "../catalog.ts";
import type { mainHub as source } from "../en/main-hub.ts";

export const mainHub = {
  historyEntryGone: "Cette transcription n’est plus dans votre historique.",
  historySavedDeleteFailed:
    "Impossible de supprimer cette transcription de l’historique enregistré. Réessayez.",
  historyClearFailed: "Impossible d’effacer l’historique enregistré. Réessayez.",
  historyRetentionFailed:
    "Impossible de modifier l’emplacement de conservation de votre historique. Réessayez.",
  insightsClearFailed: "Impossible d’effacer les statistiques. Réessayez.",
  meetingNotesSaveFailed: "Impossible d’enregistrer vos réflexions. Réessayez.",
  meetingRenameFailed: "Impossible de renommer cette réunion. Réessayez.",
  meetingSpeakerRenameFailed: "Impossible de renommer cet intervenant. Réessayez.",
  meetingDeleteFailed: "Impossible de supprimer cette réunion. Réessayez.",
  meetingFoldersChangeFailed: "Impossible de modifier les dossiers de cette réunion. Réessayez.",
  meetingSettingsSaveFailed: "Impossible d’enregistrer les réglages des réunions. Réessayez.",
  meetingExportFailed: "Impossible d’enregistrer le fichier. Essayez un autre emplacement.",
  personChangeFailed: "Impossible de modifier cette personne. Réessayez.",
  meetingToggleStart: "Démarrer la réunion",
  meetingToggleStop: "Arrêter la réunion",
  meetingToggleWait: "Démarrage de la réunion…",
  folderNameRequired: "Nommez d’abord le dossier.",
  folderCreateFailed: "Impossible de créer ce dossier. Réessayez.",
  folderChangeFailed: "Impossible de modifier ce dossier. Réessayez.",
  folderDeleteFailed: "Impossible de supprimer ce dossier. Réessayez.",
  accountUnavailable: "Les comptes ne sont pas disponibles dans cette version.",
  accountUnavailableDevelopment:
    "Définissez VOICE_API_URL pour vous connecter depuis une version de développement.",
  accountPasteCode: "Collez le code complet affiché dans le navigateur.",
  accountSignInBrowserFailed: "Impossible d’ouvrir votre navigateur pour la connexion.",
  accountSignInOffline: "Impossible de joindre le serveur Voice. Vérifiez votre connexion.",
  accountSignInRejected: "Le serveur Voice n’a pas accepté cette connexion.",
  accountStaleCode:
    "Ce code provient d’une connexion précédente. Collez le code actuellement affiché dans le navigateur.",
  accountSessionEnded: "Votre connexion a expiré ou a été révoquée.",
  accountDeleteFailed: "Impossible de supprimer votre compte. Réessayez.",
  accountDeleteOffline:
    "Impossible de joindre Voice. Vérifiez votre connexion et relancez la suppression de votre compte.",
  accountDeleteReauth: "Reconnectez-vous avant de supprimer votre compte.",
  accountDeleteCapturing: "Arrêtez l’enregistrement avant de supprimer votre compte.",
  accountRevokeFailed:
    "Impossible de mettre fin à votre connexion précédente. Réessayez avant de supprimer votre compte.",
  accountSignedInAsOther:
    "Vous avez utilisé {email} pour vous connecter, donc Voice n’a pas supprimé {otherEmail}.",
  accountStillSignedInAs: "Voice est connecté avec {email}, il n’a donc pas supprimé {otherEmail}.",
  accountNameShape: "Le nom n’est pas au format attendu.",
  accountFirstNameRequired: "Saisissez un prénom.",
  accountNameTooLong: "Un nom ne peut pas dépasser {max} caractères.",
  accountNameSignedOut: "Connectez-vous pour modifier votre nom.",
  accountNameDeleting: "Votre nom ne peut pas être modifié pendant la suppression du compte.",
  accountNameSaving: "Votre nom est encore en cours d’enregistrement.",
  accountNameSaveFailed: "Impossible d’enregistrer votre nom. Réessayez.",
  accountNameOffline:
    "Impossible de joindre Voice. Vérifiez votre connexion et enregistrez à nouveau votre nom.",
  updateNewTranscript: "Une nouvelle transcription est arrivée. Vérifiez-la, puis redémarrez.",
  updateTranscriptUnsaved:
    "Votre dernière transcription n’est enregistrée nulle part. Copiez-la, puis redémarrez.",
  updateCheckFailed:
    "Impossible de rechercher des mises à jour. Vérifiez votre connexion et réessayez.",
  updateDownloadFailed:
    "La mise à jour n’a pas pu être téléchargée. Vérifiez votre connexion et réessayez.",
  updateInstallFailed:
    "La mise à jour n’a pas pu être installée. Quittez et rouvrez Voice, puis réessayez.",
  updateRestartFailed:
    "Voice n’a pas pu redémarrer pour la mise à jour. Quittez et rouvrez Voice, puis réessayez.",
  updateNotReady: "Aucune mise à jour n’est prête à être installée.",
  updateFinishDictation: "Terminez la dictée avant de redémarrer Voice.",
  updateRestarting: "Voice redémarre pour une mise à jour.",
  microphonePermissionDenied:
    "Voice n’a pas accès au micro. Activez-le dans Réglages Système > Confidentialité et sécurité > Micro, puis testez à nouveau.",
  microphoneDeviceFailed:
    "Voice n’a pas pu ouvrir ce micro. Choisissez-en un autre ou vérifiez qu’il est connecté.",
  microphoneBusy: "Terminez la dictée, puis testez à nouveau.",
  microphoneTestFailed: "Le test du micro a échoué. Testez à nouveau ou choisissez un autre micro.",
  microphoneStartFailed: "Voice n’a pas pu démarrer le micro. Testez à nouveau.",
  microphoneTestReconnected:
    "Le test du micro s’est arrêté pendant la reconnexion de Voice. Testez à nouveau.",
  settingsAssignmentsSaveFailed: "Impossible d’enregistrer ces attributions d’apps.",
  settingsSaveRejected: "Impossible d’enregistrer ces réglages.",
  settingsInstalledAppsFailed: "Le module auxiliaire n’a pas fourni la liste des apps installées.",
  notepadWindowTitle: "Bloc-notes de réunion",
} as const satisfies Messages<typeof source>;
