import type { Messages } from "../../catalog.ts";
import type { privacy as source } from "../../settings/privacy.ts";

export const privacy = {
  "privacy.retentionMemory": "Do zamknięcia aplikacji Voice",
  "privacy.retentionDay": "24 godziny",
  "privacy.retentionMonth": "30 dni",
  "privacy.retentionForever": "Zawsze",
  "privacy.olderLossTitle": "Przechowywać historię przez {period}?",
  "privacy.olderLossDescription": {
    one: "{count} starsza transkrypcja zostanie usunięta z historii. Tej czynności nie można cofnąć.",
    few: "{count} starsze transkrypcje zostaną usunięte z historii. Tej czynności nie można cofnąć.",
    many: "{count} starszych transkrypcji zostanie usuniętych z historii. Tej czynności nie można cofnąć.",
    other:
      "{count} starszej transkrypcji zostanie usunięte z historii. Tej czynności nie można cofnąć.",
  },
  "privacy.olderLossConfirm": "Usuń starsze",
  "privacy.savedLossTitle": "Przechowywać historię tylko do zamknięcia aplikacji Voice?",
  "privacy.savedLossDescription": {
    one: "{count} zapisana transkrypcja zostanie teraz usunięta z tego Maca. Do zamknięcia aplikacji Voice będzie nadal widoczna na ekranie Start. Tej czynności nie można cofnąć.",
    few: "{count} zapisane transkrypcje zostaną teraz usunięte z tego Maca. Do zamknięcia aplikacji Voice będą nadal widoczne na ekranie Start. Tej czynności nie można cofnąć.",
    many: "{count} zapisanych transkrypcji zostanie teraz usuniętych z tego Maca. Do zamknięcia aplikacji Voice będą nadal widoczne na ekranie Start. Tej czynności nie można cofnąć.",
    other:
      "{count} zapisanej transkrypcji zostanie teraz usunięte z tego Maca. Do zamknięcia aplikacji Voice będzie nadal widoczne na ekranie Start. Tej czynności nie można cofnąć.",
  },
  "privacy.savedLossConfirm": "Usuń z tego Maca",
  "privacy.diagnosticsSection": "Diagnostyka",
  "privacy.diagnosticsTitle": "Udostępniaj raporty awarii",
  "privacy.diagnosticsDetail":
    "Wysyła informacje o awariach, czasy dyktowania i zdarzenia aplikacji, takie jak ponowne uruchomienie procesu pomocniczego czy nieudana korekta. Nigdy nie wysyła wypowiedzianych słów, nagrań, zawartości schowka ani nazwy aplikacji, w której dyktujesz. Włączenie zacznie działać przy następnym otwarciu Voice. Wyłączenie od razu zatrzymuje wysyłanie.",
  "privacy.meetingsSection": "Spotkania",
  "privacy.keepMeetingsTitle": "Przechowywanie spotkań",
  "privacy.readingMeetings": "Wczytywanie spotkań…",
  "privacy.meetingSettingsButton": "Ustawienia spotkań…",
  "privacy.insightsSection": "Statystyki",
  "privacy.clearInsightsTitle": "Wyczyść statystyki",
  "privacy.clearInsightsDetail":
    "Usuwa z tego Maca liczbę słów, tempo, poprawki, serie i użycie aplikacji. Słownik i fragmenty pozostają.",
  "privacy.clearButton": "Wyczyść…",
  "privacy.clearInsightsConfirmTitle": "Wyczyścić statystyki?",
  "privacy.clearInsightsConfirmDescription":
    "Liczba słów, tempo, poprawki, serie i użycie aplikacji zaczną się liczyć od zera. Tej czynności nie można cofnąć.",
  "privacy.clearConfirm": "Wyczyść",
  "privacy.clearInsightsFailed": "Nie udało się wyczyścić statystyk.",
  "privacy.historySection": "Historia",
  "privacy.keepHistoryTitle": "Przechowywanie historii",
  "privacy.keepHistoryDetail":
    "Transkrypcje na ekranie Start. Zapisana historia pozostaje na tym Macu. Nagrania nigdy nie są zapisywane.",
  "privacy.changeRetentionFailed": "Nie udało się zmienić miejsca przechowywania historii.",
  "privacy.clearHistoryTitle": "Wyczyść historię",
  "privacy.clearHistoryDetail":
    "Usuwa wszystkie transkrypcje z historii, zarówno z pamięci, jak i z tego Maca.",
  "privacy.clearHistoryConfirmTitle": "Wyczyścić historię?",
  "privacy.clearHistoryConfirmDescription":
    "Wszystkie transkrypcje z historii zostaną usunięte. Tej czynności nie można cofnąć.",
  "privacy.clearHistoryFailed": "Nie udało się wyczyścić historii.",
} as const satisfies Messages<typeof source>;
