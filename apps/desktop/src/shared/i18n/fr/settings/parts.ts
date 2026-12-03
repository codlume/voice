import type { Messages } from "../../catalog.ts";
import type { parts as source } from "../../settings/parts.ts";

export const parts = {
  "settings.saveFailed": "Impossible d’enregistrer les réglages.",
  "settings.globeHint":
    "Si la touche Globe ouvre le sélecteur d’emojis, dans Réglages Système > Clavier, réglez « Appuyer sur la touche 🌐 pour » sur « Ne rien faire ».",
  "settings.resetLabel": "Rétablir la valeur par défaut : {title}",
  "settings.resetTooltip": "Rétablir la valeur par défaut",
} as const satisfies Messages<typeof source>;
