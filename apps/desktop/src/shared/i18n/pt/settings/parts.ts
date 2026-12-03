import type { Messages } from "../../catalog.ts";
import type { parts as source } from "../../settings/parts.ts";

export const parts = {
  "settings.saveFailed": "Não foi possível salvar os ajustes.",
  "settings.globeHint":
    "Se a tecla 🌐 abrir o seletor de emojis, vá em Ajustes do Sistema > Teclado e defina “Pressionar a tecla 🌐 para” como “Não Fazer Nada”.",
  "settings.resetLabel": "Redefinir {title} para o padrão",
  "settings.resetTooltip": "Redefinir para o padrão",
} as const satisfies Messages<typeof source>;
