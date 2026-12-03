import type { Messages } from "../../catalog.ts";
import type { models as source } from "../../settings/models.ts";

export const models = {
  "models.asrPurpose": "Spracherkennung",
  "models.cleanupPurpose": "Textbereinigung",
  "models.transformPurpose": "Umformungen",
  "models.asrKind": "Sprachmodell",
  "models.cleanupKind": "Bereinigungsmodell",
  "models.transformKind": "Umformungsmodell",
  "models.notInstalled": "Nicht installiert",
  "models.downloading": "Download läuft",
  "models.downloadingPercent": "Download läuft: {percent} %",
  "models.loading": "Wird geladen",
  "models.preparing": "Wird für diesen Mac vorbereitet, ca. 30 s",
  "models.installed": "Installiert",
  "models.installedLoadsOnTransform":
    "Installiert. Wird geladen, wenn du eine Umformung ausführst.",
  "models.installedLoadsOnEnglish":
    "Installiert. Wird geladen, wenn die Diktiersprache Englisch oder „Automatisch“ ist.",
  "models.installedLoadsWithCleanup":
    "Installiert. Wird geladen, wenn die Textbereinigung aktiviert ist.",
  "models.install": "Installieren",
  "models.retry": "Wiederholen",
  "models.uninstall": "Deinstallieren",
  "models.cancel": "Abbrechen",
  "models.installModel": "{name} installieren",
  "models.retryModel": "{name} erneut versuchen",
  "models.uninstallModel": "{name} deinstallieren",
  "models.cancelModel": "{name} abbrechen",
  "models.installFailed": "{name} konnte nicht installiert werden.",
  "models.retryFailed": "{name} konnte nicht erneut versucht werden.",
  "models.uninstallFailed": "{name} konnte nicht deinstalliert werden.",
  "models.cancelFailed": "{name} konnte nicht abgebrochen werden.",
  "models.asrUninstallTitle": "Sprachmodell deinstallieren?",
  "models.cleanupUninstallTitle": "Bereinigungsmodell deinstallieren?",
  "models.transformUninstallTitle": "Umformungsmodell deinstallieren?",
  "models.asrUninstallDescription":
    "Das Diktieren funktioniert erst wieder, wenn du es erneut installierst. Das ist ein Download von etwa {size}.",
  "models.cleanupUninstallDescription":
    "Die englische Textbereinigung ist aus, bis du es erneut installierst. Das ist ein Download von etwa {size}.",
  "models.transformUninstallDescription":
    "Umformungen funktionieren erst wieder, wenn du es erneut installierst. Das ist ein Download von etwa {size}.",
} as const satisfies Messages<typeof source>;
