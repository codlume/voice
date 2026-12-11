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
