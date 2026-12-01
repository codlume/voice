import type { Messages } from "../catalog.ts";
import type { help as source } from "../en/help.ts";

export const help = {
  helpClose: "Zamknij pomoc",
  helpShowMe: "Pokaż",
  helpShowMeLabel: "Pokaż: {title}",
  helpAllTips: "Wszystkie wskazówki",
  helpStepCount: "{index} z {total}",
  helpStepStatus: "{title}, {index} z {total}. {body}",
  helpTryIt: "Wypróbuj",
  helpBack: "Wstecz",
  helpDone: "Gotowe",
  helpNext: "Dalej",
  helpMeetingsHeading: "Jak działają Spotkania",
  helpMeetingsOverview:
    "Voice zapisuje na tym Macu, co mówisz ty i inni uczestnicy spotkania, a po zatrzymaniu tworzy podsumowanie.",
  helpMeetingsStartTitle: "Rozpocznij spotkanie",
  helpMeetingsStartBody:
    "Nagrywa twój mikrofon i dźwięk drugiej strony. Zatrzymasz je tutaj, na pasku menu lub skrótem spotkania.",
  helpMeetingsSettingsTitle: "Ustawienia spotkań",
  helpMeetingsSettingsBody:
    "Ustaw maksymalną długość, czas przechowywania spotkań, foldery automatyczne i moment otwierania podsumowania.",
  helpMeetingsTabsTitle: "Wcześniejsze notatki i Foldery",
  helpMeetingsTabsBody:
    "Wcześniejsze notatki pokazują wszystkie spotkania według dni. Foldery pokazują spotkania zebrane razem.",
  helpMeetingsSearchTitle: "Szukaj",
  helpMeetingsSearchBody:
    "Znajduje spotkanie po tytule, podsumowaniu, twoich uwagach lub czymkolwiek, co w nim padło.",
  helpMeetingsListTitle: "Twoje spotkania",
  helpMeetingsListBody:
    "Kliknij spotkanie, aby przeczytać transkrypcję i podsumowanie. „Dodaj do folderu” umieszcza je w folderze.",
  helpMeetingsOverviewTitle: "Przegląd",
  helpMeetingsOverviewBody:
    "Podsumowanie spotkania, na które wskazujesz. Krótkie spotkania otrzymują je tylko na żądanie.",
  helpInsightsHeading: "Jak działają Statystyki",
  helpInsightsOverview:
    "Liczone na tym Macu na podstawie dyktowania. Voice zachowuje liczby i aplikacje, nigdy twoje słowa.",
  helpInsightsPaceTitle: "Tempo",
  helpInsightsPaceBody: "Jak szybko mówisz, w słowach na minutę, w porównaniu z pisaniem.",
  helpInsightsWordsTitle: "Słowa",
  helpInsightsWordsBody: "Wszystkie słowa podyktowane w Voice.",
  helpInsightsFixesTitle: "Poprawki wprowadzone przez Voice",
  helpInsightsFixesBody: "Słowa poprawione przez korektę i twój słownik.",
  helpInsightsStreakTitle: "Seria",
  helpInsightsStreakBody:
    "Kolejne dni z dyktowaniem. Każdy kwadrat to jeden dzień; ciemniejszy oznacza więcej słów.",
  helpInsightsWhereTitle: "Gdzie dyktujesz",
  helpInsightsWhereBody:
    "Jakie rodzaje aplikacji dostają twoje słowa. Kategorię aplikacji zmienisz w sekcji Styl.",
} as const satisfies Messages<typeof source>;
