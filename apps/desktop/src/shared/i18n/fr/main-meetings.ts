import type { Messages } from "../catalog.ts";
import type { mainMeetings as source } from "../en/main-meetings.ts";

export const mainMeetings = {
  meetingGone: "Cette réunion n’est plus sur ce Mac.",
  meetingNotRecording: "La réunion n’est pas en cours d’enregistrement.",
  meetingCannotResume: "Cette réunion ne peut pas être reprise maintenant.",
  meetingNoLongerKeepable: "Cette réunion ne demande plus à être conservée.",
  meetingNoLongerDiscardable: "Cette réunion ne peut plus être abandonnée.",
  meetingSummaryNotNow: "Impossible de rédiger un résumé pour le moment.",
  meetingNoAudioToRetranscribe: "Aucun audio conservé à transcrire de nouveau.",
  meetingNoAudioToDelete: "Aucun audio conservé à supprimer.",
  meetingAudioDeleteFailed: "L’audio n’a pas pu être supprimé. Réessayez.",
  meetingStartFailed: "L’enregistrement n’a pas pu démarrer. Vérifiez votre micro, puis réessayez.",
  meetingReconnecting: "Voice se reconnecte. Réessayez.",
  meetingStopOtherFirst: "Arrêtez d’abord l’autre réunion.",
  meetingOldAudioClearFailed:
    "Voice n’a pas pu effacer l’ancien audio de cette réunion. Réessayez.",
  meetingCannotNow: "Impossible pour le moment.",
  meetingAlreadyLive: "Une réunion est déjà en cours d’enregistrement ou en pause.",
  meetingDidNotStart: "L’enregistrement n’a pas démarré.",
  meetingStillStarting: "La réunion est encore en train de démarrer.",
  meetingMicNotAllowed: "Voice n’est pas autorisé à enregistrer le micro.",
  meetingSystemAudioNotAllowed: "Voice n’est pas autorisé à enregistrer l’audio du système.",
  meetingMicStopped: "Le micro s’est arrêté.",
  meetingSystemAudioStopped: "L’audio du système s’est arrêté.",
  meetingDidNotStartRetry: "L’enregistrement n’a pas démarré. Réessayez.",
  meetingHelperStopped: "Le module audio de Voice s’est arrêté. Réessayez.",
  summaryTooShort: "La réunion était trop courte pour être résumée.",
  summaryNoTranscript: "Il n’y a aucune transcription à résumer.",
  summaryModelUnavailable: "Téléchargez le modèle de résumé, puis réessayez.",
  summaryTimedOut: "Le résumé a pris trop de temps.",
  summaryRejected: "Le modèle de résumé n’a fourni aucun résumé exploitable.",
  summaryModelStopped: "Le modèle de résumé s’est arrêté.",
  transformSelectionFailed: "Impossible de lire la sélection",
  transformTimedOut: "La transformation a pris trop de temps. Texte inchangé",
  transformRejected: "La transformation n’a donné aucun résultat exploitable. Texte inchangé",
  transformModelStopped: "Le modèle de transformation s’est arrêté. Texte inchangé",
  transformNoLast: "Il n’y a aucune dernière transformation à copier.",
  transformFallbackName: "Transformation",
  transformClosing: "Voice se ferme.",
  transformModelNotInstalled: "Le modèle de transformation n’est pas installé.",
  cleanupEngineStopped: "Le modèle de nettoyage s’est arrêté de façon inattendue.",
  transformEngineStopped: "Le modèle de transformation s’est arrêté de façon inattendue.",
  noticeAudioStopped:
    "L’audio ne parvient plus, la réunion est donc en pause. Reprenez pour continuer l’enregistrement.",
  noticeMicNotAllowed:
    "Voice n’est plus autorisé à enregistrer le micro, la réunion est donc en pause. Reprenez pour continuer l’enregistrement.",
  noticeSystemAudioNotAllowed:
    "Voice n’est plus autorisé à enregistrer l’audio du système, la réunion est donc en pause. Reprenez pour continuer l’enregistrement.",
  noticeMicStopped:
    "Le micro s’est arrêté, la réunion est donc en pause. Reprenez pour continuer l’enregistrement.",
  noticeSystemAudioStopped:
    "L’audio du système s’est arrêté, la réunion est donc en pause. Reprenez pour continuer l’enregistrement.",
  noticeSystemAudioDenied:
    "Voice n’est pas autorisé à enregistrer l’audio du système, cette réunion n’enregistre donc que votre micro.",
  noticeSystemAudioFailed:
    "L’audio du système n’a pas pu être enregistré, cette réunion n’enregistre donc que votre micro.",
  noticeRestartBlocked:
    "Une réunion est en cours, Voice n’a donc pas redémarré. Arrêtez la réunion, puis redémarrez pour installer la mise à jour.",
  noticeMaxLengthReached: "L’enregistrement s’est arrêté à la durée maximale.",
  noticeSilenceStopped: "L’enregistrement s’est arrêté après 10 minutes sans parole.",
  noticeAtMaxLength:
    "Cette réunion a atteint sa durée maximale, l’enregistrement ne peut pas continuer.",
  noticeFinalPassNoSpeakerModels:
    "La détection des intervenants n’est pas téléchargée, la transcription finale n’a donc pas pu être générée. Téléchargez-la dans Configurer les réunions, puis réessayez. La transcription en direct et l’audio sont conservés.",
  noticeFinalPassFailed:
    "La transcription finale n’a pas pu être générée. La transcription en direct est conservée, ainsi que l’audio jusqu’à ce que vous réessayiez ou le supprimiez.",
  noticeAudioDeleteFailed:
    "Voice n’a pas pu supprimer l’audio de cette réunion. Utilisez Supprimer l’audio pour réessayer. Voice réessaie aussi à chaque ouverture.",
  noticeSummaryFailed: "Le résumé n’a pas pu être rédigé.",
  noticeSummaryReady: "Votre résumé est prêt.",
} as const satisfies Messages<typeof source>;
