import type { Messages } from "../../catalog.ts";
import type { privacy as source } from "../../settings/privacy.ts";

export const privacy = {
  "privacy.retentionMemory": "Session en cours",
  "privacy.retentionDay": "24 heures",
  "privacy.retentionMonth": "30 jours",
  "privacy.retentionForever": "Toujours",
  "privacy.olderLossTitle": "Conserver l’historique pendant {period} ?",
  "privacy.olderLossDescription": {
    one: "{count} transcription plus ancienne sera supprimée de votre historique. Cette action est irréversible.",
    many: "{count} de transcriptions plus anciennes seront supprimées de votre historique. Cette action est irréversible.",
    other:
      "{count} transcriptions plus anciennes seront supprimées de votre historique. Cette action est irréversible.",
  },
  "privacy.olderLossConfirm": "Supprimer les anciennes",
  "privacy.savedLossTitle":
    "Conserver l’historique uniquement jusqu’à ce que vous quittiez Voice ?",
  "privacy.savedLossDescription": {
    one: "{count} transcription enregistrée sera supprimée de ce Mac dès maintenant. L’Accueil l’affiche jusqu’à ce que vous quittiez Voice. Cette action est irréversible.",
    many: "{count} de transcriptions enregistrées seront supprimées de ce Mac dès maintenant. L’Accueil les affiche jusqu’à ce que vous quittiez Voice. Cette action est irréversible.",
    other:
      "{count} transcriptions enregistrées seront supprimées de ce Mac dès maintenant. L’Accueil les affiche jusqu’à ce que vous quittiez Voice. Cette action est irréversible.",
  },
  "privacy.savedLossConfirm": "Supprimer de ce Mac",
  "privacy.diagnosticsSection": "Diagnostic",
  "privacy.diagnosticsTitle": "Partager les rapports de plantage",
  "privacy.diagnosticsDetail":
    "Envoie les plantages, les durées des dictées et les événements de l’app, comme le redémarrage d’un module auxiliaire ou l’échec d’un nettoyage. N’envoie jamais vos mots, votre audio, votre presse-papiers ni l’app dans laquelle vous dictez. L’activation prend effet à la prochaine ouverture de Voice. La désactivation arrête l’envoi immédiatement.",
  "privacy.meetingsSection": "Réunions",
  "privacy.keepMeetingsTitle": "Conserver les réunions",
  "privacy.readingMeetings": "Lecture de vos réunions…",
  "privacy.meetingSettingsButton": "Réglages des réunions…",
  "privacy.insightsSection": "Statistiques",
  "privacy.clearInsightsTitle": "Effacer les statistiques",
  "privacy.clearInsightsDetail":
    "Supprime de ce Mac vos nombres de mots, votre débit, vos corrections, vos séries et votre utilisation des apps. Votre dictionnaire et vos extraits sont conservés.",
  "privacy.clearButton": "Effacer…",
  "privacy.clearInsightsConfirmTitle": "Effacer les statistiques ?",
  "privacy.clearInsightsConfirmDescription":
    "Vos mots, votre débit, vos corrections, vos séries et votre utilisation des apps repartent de zéro. Cette action est irréversible.",
  "privacy.clearConfirm": "Effacer",
  "privacy.clearInsightsFailed": "Impossible d’effacer les statistiques.",
  "privacy.historySection": "Historique",
  "privacy.keepHistoryTitle": "Conserver l’historique",
  "privacy.keepHistoryDetail":
    "Vos transcriptions sur l’Accueil. L’historique enregistré reste sur ce Mac. L’audio n’est jamais enregistré.",
  "privacy.changeRetentionFailed":
    "Impossible de modifier l’emplacement de conservation de votre historique.",
  "privacy.clearHistoryTitle": "Effacer l’historique",
  "privacy.clearHistoryDetail":
    "Supprime toutes les transcriptions de votre historique, en mémoire et sur ce Mac.",
  "privacy.clearHistoryConfirmTitle": "Effacer l’historique ?",
  "privacy.clearHistoryConfirmDescription":
    "Toutes les transcriptions de votre historique seront supprimées. Cette action est irréversible.",
  "privacy.clearHistoryFailed": "Impossible d’effacer l’historique.",
} as const satisfies Messages<typeof source>;
