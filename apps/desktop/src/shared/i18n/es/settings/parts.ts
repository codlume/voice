import type { Messages } from "../../catalog.ts";
import type { parts as source } from "../../settings/parts.ts";

export const parts = {
  "settings.saveFailed": "No se pudieron guardar los ajustes.",
  "settings.globeHint":
    "Si la tecla 🌐 abre el selector de emojis, ve a Ajustes del Sistema > Teclado y, en “Pulsar la tecla 🌐 para”, elige “No hacer nada”.",
  "settings.resetLabel": "Restablecer valor predeterminado: {title}",
  "settings.resetTooltip": "Restablecer valor predeterminado",
} as const satisfies Messages<typeof source>;
