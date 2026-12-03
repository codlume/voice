import type { Messages } from "../../catalog.ts";
import type { general as source } from "../../settings/general.ts";

export const general = {
  "general.inputSection": "Entrée",
  "general.microphoneTitle": "Micro",
  "general.microphoneSystemDefault": "Par défaut",
  "general.microphoneUnavailable": "{name} (indisponible)",
  "general.microphoneSaved": "{name} (enregistré)",
  "general.microphoneDetail": "Les modifications s’appliquent à votre prochaine dictée.",
  "general.microphoneLoading": "Recherche de micros…",
  "general.microphoneMissing": "Reconnectez ce micro ou choisissez-en un autre avant de dicter.",
  "general.microphoneNone": "Aucun micro trouvé. Connectez un micro pour dicter.",
  "general.microphoneCurrent":
    "Actuellement : {name}. Les modifications s’appliquent à votre prochaine dictée.",
  "general.microphoneSaveFailed": "Impossible d’enregistrer le micro.",
  "general.microphoneTest": "Tester",
  "general.microphoneTestStop": "Arrêter",
  "general.microphoneTestLabel": "Tester le micro",
  "general.microphoneTestStopLabel": "Arrêter le test du micro",
  "general.microphoneTestStarting": "Démarrage du micro…",
  "general.microphoneTestHeard": "Voice vous entend.",
  "general.microphoneTestQuiet":
    "Aucun son pour l’instant. Parlez plus fort ou choisissez un autre micro.",
  "general.microphoneTestListening": "À l’écoute. Dites quelque chose.",
  "general.microphoneTestNeedsAccess": "Voice a besoin d’accéder au micro pour le test.",
  "general.microphoneTestStopFailed": "Impossible d’arrêter le test du micro.",
  "general.microphoneAccessFailed": "Impossible de demander l’accès au micro.",
  "general.microphoneTestStartFailed": "Impossible de lancer le test du micro.",
  "general.dictationLanguageSection": "Langue de dictée",
  "general.dictationLanguageTitle": "Langue parlée",
  "general.dictationLanguageDetail":
    "Votre choix guide la reconnaissance vocale pour votre prochaine dictée. Choisissez Automatique si vous parlez plusieurs langues. Le nettoyage du texte est plus poussé en anglais.",
  "general.dictationLanguageAuto": "Automatique",
  "general.dictationLanguageSaveFailed": "Impossible d’enregistrer la langue de dictée.",
  "general.afterDictationSection": "Après la dictée",
  "general.clipboardTitle": "Copier la transcription dans le presse-papiers",
  "general.clipboardDetail":
    "Place aussi chaque transcription dans votre presse-papiers, en remplaçant ce que vous aviez copié.",
  "general.aboutSection": "À propos",
  "general.updateChannelTitle": "Canal de mise à jour",
  "general.updateChannelDetail":
    "Stable reçoit les versions régulières. Nightly reçoit les versions préliminaires.",
  "general.updateChannelStable": "Stable",
  "general.updateChannelNightly": "Nightly",
  "general.updateChannelSaveFailed": "Impossible de modifier le canal de mise à jour.",
  "general.installedVersionTitle": "Version installée",
  "general.updateStatusTitle": "État des mises à jour",
} as const satisfies Messages<typeof source>;
