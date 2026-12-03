import type { Messages } from "../../catalog.ts";
import type { parts as source } from "../../settings/parts.ts";

export const parts = {
  "settings.saveFailed": "Kan instellingen niet bewaren.",
  "settings.globeHint":
    "Als de 🌐-toets de emojikiezer opent, zet dan in Systeeminstellingen > Toetsenbord “Druk op 🌐-toets om” op “Doe niets”.",
  "settings.resetLabel": "Zet {title} terug naar standaard",
  "settings.resetTooltip": "Zet terug naar standaard",
} as const satisfies Messages<typeof source>;
