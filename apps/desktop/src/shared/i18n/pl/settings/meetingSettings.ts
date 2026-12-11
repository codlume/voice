import type { Messages } from "../../catalog.ts";
import type { meetingSettings as source } from "../../settings/meetingSettings.ts";

export const meetingSettings = {
  "meetingSettings.title": "Ustawienia spotkań",
  "meetingSettings.close": "Zamknij ustawienia spotkań",
  "meetingSettings.saveFailed": "Nie udało się zapisać ustawień spotkań.",
  "meetingSettings.maxLengthTitle": "Maksymalna długość",
  "meetingSettings.maxLengthDetail":
    "Nagrywanie kończy się po osiągnięciu tej długości. Ostrzeżenie pojawia się 5 minut wcześniej.",
  "meetingSettings.silencePromptTitle": "Pytaj po 10 minutach ciszy",
  "meetingSettings.silencePromptDetail":
    "Sprawdza, czy spotkanie się skończyło, gdy nikt nie mówi przez 10 minut.",
  "meetingSettings.openSummaryTitle": "Otwieraj gotowe podsumowanie",
  "meetingSettings.openSummaryDetail":
    "Pokazuje tu spotkanie, gdy tylko powstanie jego podsumowanie.",
  "meetingSettings.retentionTitle": "Przechowywanie spotkań",
  "meetingSettings.autoFoldersTitle": "Foldery automatyczne",
  "meetingSettings.autoFoldersDetail":
    "Dodaje spotkanie do każdego folderu automatycznego, którego słowo występuje w tytule spotkania.",
  "meetingSettings.recognizeVoicesTitle": "Rozpoznawanie głosów",
  "meetingSettings.recognizeVoicesDetail":
    "Zapamiętuje głosy osób, którym nadasz imię, aby rozpoznawać je w kolejnych spotkaniach. Odciski głosu zostają na tym Macu, a wyłączenie tej opcji je usuwa.",
  "meetingSettings.shortenTitle": "Przechowywać spotkania przez {period}?",
  "meetingSettings.shortenDescription": {
    one: "{count} starsze spotkanie zostanie usunięte wraz z transkrypcją, podsumowaniami i przemyśleniami. Tej czynności nie można cofnąć.",
    few: "{count} starsze spotkania zostaną usunięte wraz z transkrypcjami, podsumowaniami i przemyśleniami. Tej czynności nie można cofnąć.",
    many: "{count} starszych spotkań zostanie usuniętych wraz z transkrypcjami, podsumowaniami i przemyśleniami. Tej czynności nie można cofnąć.",
    other:
      "{count} starszego spotkania zostanie usunięte wraz z transkrypcjami, podsumowaniami i przemyśleniami. Tej czynności nie można cofnąć.",
  },
  "meetingSettings.shortenConfirm": "Usuń starsze",
} as const satisfies Messages<typeof source>;
