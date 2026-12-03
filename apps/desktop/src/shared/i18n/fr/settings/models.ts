import type { Messages } from "../../catalog.ts";
import type { models as source } from "../../settings/models.ts";

export const models = {
  "models.asrPurpose": "Reconnaissance vocale",
  "models.cleanupPurpose": "Nettoyage du texte",
  "models.transformPurpose": "Transformations",
  "models.asrKind": "Modèle vocal",
  "models.cleanupKind": "Modèle de nettoyage",
  "models.transformKind": "Modèle de transformation",
  "models.notInstalled": "Non installé",
  "models.downloading": "Téléchargement",
  "models.downloadingPercent": "Téléchargement : {percent} %",
  "models.loading": "Chargement",
  "models.preparing": "Préparation pour ce Mac, environ 30 s",
  "models.installed": "Installé",
  "models.installedLoadsOnTransform": "Installé. Se charge quand vous lancez une transformation.",
  "models.installedLoadsOnEnglish":
    "Installé. Se charge quand la langue de dictée est l’anglais ou Automatique.",
  "models.installedLoadsWithCleanup": "Installé. Se charge quand le nettoyage du texte est activé.",
  "models.install": "Installer",
  "models.retry": "Réessayer",
  "models.uninstall": "Désinstaller",
  "models.cancel": "Annuler",
  "models.installModel": "Installer {name}",
  "models.retryModel": "Réessayer : {name}",
  "models.uninstallModel": "Désinstaller {name}",
  "models.cancelModel": "Annuler : {name}",
  "models.installFailed": "Impossible d’installer {name}.",
  "models.retryFailed": "Impossible de réessayer : {name}.",
  "models.uninstallFailed": "Impossible de désinstaller {name}.",
  "models.cancelFailed": "Impossible d’annuler : {name}.",
  "models.asrUninstallTitle": "Désinstaller le modèle vocal ?",
  "models.cleanupUninstallTitle": "Désinstaller le modèle de nettoyage ?",
  "models.transformUninstallTitle": "Désinstaller le modèle de transformation ?",
  "models.asrUninstallDescription":
    "La dictée ne fonctionnera plus jusqu’à ce que vous le réinstalliez, soit un téléchargement d’environ {size}.",
  "models.cleanupUninstallDescription":
    "Le nettoyage du texte en anglais sera indisponible jusqu’à ce que vous le réinstalliez, soit un téléchargement d’environ {size}.",
  "models.transformUninstallDescription":
    "Les transformations ne fonctionneront plus jusqu’à ce que vous le réinstalliez, soit un téléchargement d’environ {size}.",
} as const satisfies Messages<typeof source>;
