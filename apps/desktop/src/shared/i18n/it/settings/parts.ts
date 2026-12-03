import type { Messages } from "../../catalog.ts";
import type { parts as source } from "../../settings/parts.ts";

export const parts = {
  "settings.saveFailed": "Impossibile salvare le impostazioni.",
  "settings.globeHint":
    "Se il tasto Globo apre il selettore di emoji, imposta Impostazioni di Sistema > Tastiera > “Premi il tasto 🌐 per” su “Non fare nulla”.",
  "settings.resetLabel": "Ripristina {title} al valore predefinito",
  "settings.resetTooltip": "Ripristina valore predefinito",
} as const satisfies Messages<typeof source>;
