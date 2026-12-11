import type { Messages } from "../../catalog.ts";
import type { meetingSettings as source } from "../../settings/meetingSettings.ts";

export const meetingSettings = {
  "meetingSettings.title": "Réglages des réunions",
  "meetingSettings.close": "Fermer les réglages des réunions",
  "meetingSettings.saveFailed": "Impossible d’enregistrer les réglages des réunions.",
  "meetingSettings.maxLengthTitle": "Durée maximale",
  "meetingSettings.maxLengthDetail":
    "L’enregistrement s’arrête à cette durée. Un avertissement s’affiche 5 minutes avant.",
  "meetingSettings.silencePromptTitle": "Demander après 10 minutes de silence",
  "meetingSettings.silencePromptDetail":
    "Vérifie si la réunion est terminée quand personne n’a parlé pendant 10 minutes.",
  "meetingSettings.openSummaryTitle": "Ouvrir le résumé quand il est prêt",
  "meetingSettings.openSummaryDetail": "Affiche la réunion ici dès que son résumé est rédigé.",
  "meetingSettings.retentionTitle": "Conserver les réunions",
  "meetingSettings.autoFoldersTitle": "Dossiers automatiques",
  "meetingSettings.autoFoldersDetail":
    "Ajoute une réunion à chaque dossier automatique dont le mot figure dans son titre.",
  "meetingSettings.speakerNamesTitle": "Noms des intervenants",
  "meetingSettings.nameFromCalendarTitle": "Nommer les intervenants depuis mon calendrier",
  "meetingSettings.nameFromCalendarDetail":
    "Quand vous arrêtez une réunion, Voice lit la liste des invités de l’événement du calendrier auquel vous participiez et s’en sert pour nommer les intervenants. Si vous désactivez cette option, Voice ne lit plus votre calendrier.",
  "meetingSettings.calendarNeedsAccess":
    "Voice a besoin d’accéder à vos calendriers pour lire la liste des invités.",
  "meetingSettings.calendarAllow": "Autoriser l’accès",
  "meetingSettings.calendarGranted": "Voice lit les invités de l’événement que vous enregistrez.",
  "meetingSettings.calendarDenied":
    "L’accès au calendrier est désactivé pour Voice. Activez-le dans Réglages Système.",
  "meetingSettings.calendarOpenSettings": "Ouvrir Réglages Système",
  "meetingSettings.calendarUnavailable":
    "Votre organisation ou Temps d’écran gère l’accès au calendrier sur ce Mac.",
  "meetingSettings.calendarAccessFailed": "Impossible de demander l’accès au calendrier.",
  "meetingSettings.peopleDetail":
    "Renommez les personnes que Voice connaît, ou oubliez leur voix ou supprimez-les.",
  "meetingSettings.peopleManage": "Gérer les personnes",
  "meetingSettings.recognizeVoicesTitle": "Reconnaître les voix",
  "meetingSettings.recognizeVoicesDetail":
    "Mémorise la voix des personnes que vous nommez, pour que les réunions suivantes puissent les nommer. Les empreintes vocales restent sur ce Mac et sont oubliées si vous désactivez cette option.",
  "meetingSettings.shortenTitle": "Conserver les réunions pendant {period} ?",
  "meetingSettings.shortenDescription": {
    one: "{count} réunion plus ancienne sera supprimée avec sa transcription, ses résumés et vos réflexions. Cette action est irréversible.",
    many: "{count} de réunions plus anciennes seront supprimées avec leurs transcriptions, leurs résumés et vos réflexions. Cette action est irréversible.",
    other:
      "{count} réunions plus anciennes seront supprimées avec leurs transcriptions, leurs résumés et vos réflexions. Cette action est irréversible.",
  },
  "meetingSettings.shortenConfirm": "Supprimer les anciennes",
} as const satisfies Messages<typeof source>;
