import type { Messages } from "../../catalog.ts";
import type { parts as source } from "../../settings/parts.ts";

export const parts = {
  "settings.saveFailed": "Nie udało się zapisać ustawień.",
  "settings.globeHint":
    "Jeśli klawisz 🌐 otwiera okno emoji, przejdź do Ustawienia systemowe > Klawiatura i w menu „Efekt naciśnięcia 🌐” wybierz „Brak efektu”.",
  "settings.resetLabel": "Przywróć domyślne: {title}",
  "settings.resetTooltip": "Przywróć domyślne",
} as const satisfies Messages<typeof source>;
