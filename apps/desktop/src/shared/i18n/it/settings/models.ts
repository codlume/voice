import type { Messages } from "../../catalog.ts";
import type { models as source } from "../../settings/models.ts";

export const models = {
  "models.asrPurpose": "Riconoscimento vocale",
  "models.cleanupPurpose": "Pulizia del testo",
  "models.transformPurpose": "Trasformazioni",
  "models.asrKind": "Modello vocale",
  "models.cleanupKind": "Modello di pulizia",
  "models.transformKind": "Modello di trasformazione",
  "models.notInstalled": "Non installato",
  "models.downloading": "Download in corso",
  "models.downloadingPercent": "Download {percent}%",
  "models.loading": "Caricamento",
  "models.preparing": "Preparazione per questo Mac, circa 30 s",
  "models.installed": "Installato",
  "models.installedLoadsOnTransform":
    "Installato. Viene caricato quando esegui una trasformazione.",
  "models.installedLoadsOnEnglish":
    "Installato. Viene caricato quando la lingua di dettatura è inglese o Automatico.",
  "models.installedLoadsWithCleanup":
    "Installato. Viene caricato quando la pulizia del testo è attiva.",
  "models.install": "Installa",
  "models.retry": "Riprova",
  "models.uninstall": "Disinstalla",
  "models.cancel": "Annulla",
  "models.installModel": "Installa {name}",
  "models.retryModel": "Riprova {name}",
  "models.uninstallModel": "Disinstalla {name}",
  "models.cancelModel": "Annulla {name}",
  "models.installFailed": "Impossibile installare {name}.",
  "models.retryFailed": "Impossibile riprovare {name}.",
  "models.uninstallFailed": "Impossibile disinstallare {name}.",
  "models.cancelFailed": "Impossibile annullare {name}.",
  "models.asrUninstallTitle": "Disinstallare il modello vocale?",
  "models.cleanupUninstallTitle": "Disinstallare il modello di pulizia?",
  "models.transformUninstallTitle": "Disinstallare il modello di trasformazione?",
  "models.asrUninstallDescription":
    "La dettatura smette di funzionare finché non lo reinstalli, con un download di circa {size}.",
  "models.cleanupUninstallDescription":
    "La pulizia del testo in inglese si interrompe finché non lo reinstalli, con un download di circa {size}.",
  "models.transformUninstallDescription":
    "Le trasformazioni smettono di funzionare finché non lo reinstalli, con un download di circa {size}.",
} as const satisfies Messages<typeof source>;
