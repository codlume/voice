import type { Messages } from "../catalog.ts";
import type { updates as source } from "../en/updates.ts";

export const updates = {
  updatesIdle: "Les mises à jour sont recherchées automatiquement",
  updatesChecking: "Recherche de mises à jour…",
  updatesCurrent: "Voice est à jour",
  updatesAvailable: "La version {version} est disponible",
  updatesDownloading: "Téléchargement de {version} · {percent} %",
  updatesReady: "La version {version} est prête à être installée",
  updatesInstalling: "Installation de {version}…",
  updatesDownload: "Télécharger {version}",
  updatesRestartToInstall: "Redémarrer pour installer {version}",
  updatesCheck: "Rechercher des mises à jour",
  updatesFinishDictation: "Terminez la dictée avant de redémarrer",
  updatesRestart: "Redémarrer",
  updatesCopyAndRestart: "Copier la transcription et redémarrer",
  updatesRestartTitle: "Redémarrer Voice pour installer la mise à jour ?",
  updatesRestartDescription: "Voice va se fermer puis se rouvrir avec la version téléchargée.",
  updatesRestartHistorySaved:
    "Voice va se fermer puis se rouvrir avec la version téléchargée. Votre historique est enregistré sur ce Mac, vos transcriptions seront donc toujours là.",
  updatesRestartHistoryInMemory:
    "Votre historique n’est conservé que jusqu’à la fermeture de Voice. Copiez votre dernière transcription dans le presse-papiers avant de redémarrer. Cela remplace le contenu actuel du presse-papiers.",
  updatesRestartHistoryUnsaved:
    "Votre historique n’a pas pu être enregistré sur ce Mac. Copiez votre dernière transcription dans le presse-papiers avant de redémarrer. Cela remplace le contenu actuel du presse-papiers.",
  updatesActionFailed: "L’action de mise à jour a échoué. Réessayez.",
  updatesFailed: "Échec de la mise à jour",
  updatesWhatsChanged: "Nouveautés",
  updatesEarlierReleases: "Et versions précédentes",
  updatesViewOnGitHub: "Voir la version sur GitHub",
} as const satisfies Messages<typeof source>;
