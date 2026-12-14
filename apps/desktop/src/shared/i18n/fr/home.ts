import type { Messages } from "../catalog.ts";
import type { home as source } from "../en/home.ts";

export const home = {
  homeGreetingLate: "Vous travaillez tard",
  homeGreetingMorning: "Bonjour",
  homeGreetingAfternoon: "Bon après-midi",
  homeGreetingEvening: "Bonsoir",
  homeSetUpTitle: "Configurer Voice",
  homeLede:
    "Maintenez {hold}, parlez, puis relâchez. Voice écrit le texte là où se trouve votre curseur.",
  homeLedeWithToggle:
    "Maintenez {hold}, parlez, puis relâchez, ou appuyez sur {toggle} pour démarrer, puis à nouveau pour arrêter. Voice écrit le texte là où se trouve votre curseur.",
  homeTryIt: "Essayer",
  homeTryItPlaceholder: "Cliquez ici, maintenez {hotkey} et dites quelque chose.",
  homeTryItLinePlaceholder: "Cliquez ici pour essayer",
  homeTryItLineHint: "Maintenez {hold} et parlez",
  homeStatsLabel: "Vos statistiques",
  homeStatsOpenInsights: "Ouvrir les statistiques.",
  homeStatsWords: { one: "mot", many: "de mots", other: "mots" },
  homeStatsStreak: {
    one: "jour d’affilée",
    many: "de jours d’affilée",
    other: "jours d’affilée",
  },
  homeStatsAppsUsed: {
    one: "{count} app utilisée",
    many: "{count} d’apps utilisées",
    other: "{count} apps utilisées",
  },

  historyTitle: "Historique",
  historyStorageMemory: "Conservé en mémoire jusqu’à ce que vous quittiez Voice",
  historyStorageDay: "Enregistré sur ce Mac pendant 24 heures",
  historyStorageMonth: "Enregistré sur ce Mac pendant 30 jours",
  historyStorageForever: "Enregistré sur ce Mac",
  historySaveFailed:
    "Enregistrement impossible sur ce Mac, conservé jusqu’à ce que vous quittiez Voice",
  historyCopied: "Copié",
  historyCopiedRaw: "Transcription brute copiée",
  historyNotInserted: "Non inséré",
  historyNotConfirmed: "Non confirmé",
  historyCopy: "Copier",
  historyCopyRaw: "Copier la transcription brute",
  historyDelete: "Supprimer",
  historyCopyDictationLabel: "Copier la dictée de {time} : {excerpt}",
  historyCopyRawLabel: "Copier la transcription brute de {time} : {excerpt}",
  historyDeleteDictationLabel: "Supprimer la dictée de {time} : {excerpt}",
  historyCopyFailed: "Impossible de copier la transcription.",
  historyDeleteFailed: "Impossible de supprimer la transcription.",
  historySearch: "Rechercher",
  historySearchLabel: "Rechercher dans l’historique",
  historyEmptyTitle: "Aucune dictée pour l’instant",
  historyEmptyDetail:
    "Vos dictées s’affichent ici, pour que vous puissiez en copier une si elle n’a pas été insérée.",
  historyNoMatchTitle: "Aucune dictée ne correspond à « {query} »",
  historyNoMatchDetail: "La recherche porte sur le texte et sur la transcription brute.",
  historyShowMore: "Afficher {count} de plus",

  insightsTitle: "Statistiques",
  insightsLede:
    "Calculées sur ce Mac à partir de vos dictées. Voice conserve les chiffres et les apps, jamais vos mots.",
  insightsLoadFailed: "Impossible de charger vos statistiques.",
  insightsEmptyLede:
    "Dictez dans n’importe quelle app, ou dans « Essayer » sur l’Accueil, pour lancer le décompte.",
  insightsAbout: "Infos : {label}",
  insightsPace: "Débit",
  insightsPaceInfo:
    "Votre débit sur vos dernières dictées ({dictations}), sans compter les silences avant et après la parole. Une personne tape en moyenne {wpm} mots/min.",
  insightsPaceEmpty: "Dictez pour voir à quelle vitesse vous parlez.",
  insightsWpm: "mots/min",
  insightsFasterThanTyping: "{times}× plus rapide que la frappe",
  insightsWords: "Mots",
  insightsWordsDictated: { one: "mot dicté", many: "de mots dictés", other: "mots dictés" },
  insightsFixes: "Corrections de Voice",
  insightsFixesNone: "Aucune pour l’instant",
  insightsWordsCorrected: "Mots corrigés",
  insightsWordsCorrectedAbout: "mots corrigés",
  insightsWordsCorrectedInfo:
    "Mots de remplissage comme « euh », faux départs et autres mots corrigés par le nettoyage",
  insightsDictionaryFixes: "Corrections du dictionnaire",
  insightsDictionaryFixesAbout: "corrections du dictionnaire",
  insightsDictionaryFixesInfo: "Corrections issues de votre dictionnaire",
  insightsStreak: "Série",
  insightsStreakCurrent: {
    one: "jour (série en cours)",
    many: "de jours (série en cours)",
    other: "jours (série en cours)",
  },
  insightsStreakLongest: {
    one: "jour (record)",
    many: "de jours (record)",
    other: "jours (record)",
  },
  insightsWordsPerDay: "Mots par jour",
  insightsLess: "Moins",
  insightsMore: "Plus",
  insightsCellLabel: {
    one: "{count} mot le {date}",
    many: "{count} de mots le {date}",
    other: "{count} mots le {date}",
  },
  insightsWhere: "Où vous dictez",
  insightsWhereInfo:
    "Les parts sont calculées en mots, à partir des dictées pour lesquelles Voice connaissait l’app. Chaque dictée compte dans la catégorie qu’elle avait au moment où vous avez dicté : un site comme Gmail peut donc compter dans E-mail tandis que son navigateur apparaît dans Apps principales. Les sites web ne sont pas conservés.",
  insightsWhereEmpty: "Dictez dans une app pour voir où vont vos mots.",
  insightsAppsUsed: { one: "app utilisée", many: "d’apps utilisées", other: "apps utilisées" },
  insightsDictationCount: {
    one: "{count} dictée",
    many: "{count} de dictées",
    other: "{count} dictées",
  },
  insightsTopApps: "Apps principales",
} as const satisfies Messages<typeof source>;
