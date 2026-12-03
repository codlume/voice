import type { Messages } from "../../catalog.ts";
import type { parts as source } from "../../settings/parts.ts";

export const parts = {
  "settings.saveFailed": "Einstellungen konnten nicht gespeichert werden.",
  "settings.globeHint":
    "Wenn die Globus-Taste die Emoji-Auswahl öffnet, stelle unter Systemeinstellungen > Tastatur die Option „Beim Drücken der 🌐-Taste“ auf „Keine Aktion“.",
  "settings.resetLabel": "{title} auf Standard zurücksetzen",
  "settings.resetTooltip": "Auf Standard zurücksetzen",
} as const satisfies Messages<typeof source>;
