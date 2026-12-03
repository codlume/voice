import type { Messages } from "../catalog.ts";
import type { help as source } from "../en/help.ts";

export const help = {
  helpClose: "Fermer l’aide",
  helpShowMe: "Me montrer",
  helpShowMeLabel: "Me montrer : {title}",
  helpAllTips: "Tous les conseils",
  helpStepCount: "{index} sur {total}",
  helpStepStatus: "{title}, {index} sur {total}. {body}",
  helpTryIt: "Essayer",
  helpBack: "Retour",
  helpDone: "Terminé",
  helpNext: "Suivant",
  helpMeetingsHeading: "Fonctionnement des réunions",
  helpMeetingsOverview:
    "Voice transcrit ce que vous et les autres dites pendant une réunion, sur ce Mac, et en fait un résumé quand vous l’arrêtez.",
  helpMeetingsStartTitle: "Démarrer une réunion",
  helpMeetingsStartBody:
    "Enregistre votre micro et l’audio de vos interlocuteurs. Arrêtez-la ici, depuis la barre des menus ou avec votre raccourci de réunion.",
  helpMeetingsSettingsTitle: "Réglages des réunions",
  helpMeetingsSettingsBody:
    "Définissez la durée maximale, la durée de conservation des réunions, les dossiers automatiques et le moment où le résumé s’ouvre.",
  helpMeetingsTabsTitle: "Notes précédentes et Dossiers",
  helpMeetingsTabsBody:
    "Notes précédentes liste toutes les réunions par jour. Dossiers affiche les réunions que vous avez regroupées.",
  helpMeetingsSearchTitle: "Recherche",
  helpMeetingsSearchBody:
    "Trouve une réunion par son titre, son résumé, vos réflexions ou tout ce qui y a été dit.",
  helpMeetingsListTitle: "Vos réunions",
  helpMeetingsListBody:
    "Cliquez sur une réunion pour lire sa transcription et son résumé. « Ajouter au dossier » la classe.",
  helpMeetingsOverviewTitle: "Vue d’ensemble",
  helpMeetingsOverviewBody:
    "Le résumé de la réunion que vous pointez. Les réunions courtes n’en ont un que si vous le demandez.",
  helpInsightsHeading: "Fonctionnement des statistiques",
  helpInsightsOverview:
    "Calculées sur ce Mac à partir de vos dictées. Voice conserve les chiffres et les apps, jamais vos mots.",
  helpInsightsPaceTitle: "Débit",
  helpInsightsPaceBody: "Votre vitesse de parole en mots par minute, comparée à la frappe.",
  helpInsightsWordsTitle: "Mots",
  helpInsightsWordsBody: "Tous les mots que vous avez dictés avec Voice.",
  helpInsightsFixesTitle: "Corrections de Voice",
  helpInsightsFixesBody: "Les mots que le nettoyage et votre dictionnaire ont corrigés pour vous.",
  helpInsightsStreakTitle: "Série",
  helpInsightsStreakBody:
    "Jours consécutifs de dictée. Chaque carré est un jour ; plus il est foncé, plus il y a de mots.",
  helpInsightsWhereTitle: "Où vous dictez",
  helpInsightsWhereBody:
    "Les types d’apps qui reçoivent vos mots. Changez la catégorie d’une app dans Style.",
} as const satisfies Messages<typeof source>;
