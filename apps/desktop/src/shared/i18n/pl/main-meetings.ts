import type { Messages } from "../catalog.ts";
import type { mainMeetings as source } from "../en/main-meetings.ts";

export const mainMeetings = {
  meetingGone: "Tego spotkania nie ma już na tym Macu.",
  meetingNotRecording: "Spotkanie nie jest nagrywane.",
  meetingCannotResume: "Nie można teraz wznowić tego spotkania.",
  meetingNoLongerKeepable: "To spotkanie nie czeka już na decyzję o zachowaniu.",
  meetingNoLongerDiscardable: "Tego spotkania nie można już odrzucić.",
  meetingSummaryNotNow: "Nie można teraz utworzyć podsumowania.",
  meetingNoAudioToRetranscribe: "Brak zachowanego nagrania do ponownej transkrypcji.",
  meetingNoAudioToDelete: "Brak zachowanego nagrania do usunięcia.",
  meetingAudioDeleteFailed: "Nie udało się usunąć nagrania. Spróbuj ponownie.",
  meetingStartFailed: "Nie udało się rozpocząć nagrywania. Sprawdź mikrofon i spróbuj ponownie.",
  meetingReconnecting: "Voice łączy się ponownie. Spróbuj jeszcze raz.",
  meetingStopOtherFirst: "Najpierw zatrzymaj drugie spotkanie.",
  meetingOldAudioClearFailed:
    "Nie udało się usunąć starego nagrania tego spotkania. Spróbuj ponownie.",
  meetingCannotNow: "Nie można tego teraz zrobić.",
  meetingAlreadyLive: "Spotkanie jest już nagrywane lub wstrzymane.",
  meetingDidNotStart: "Nagrywanie się nie rozpoczęło.",
  meetingStillStarting: "Spotkanie jeszcze się rozpoczyna.",
  meetingMicNotAllowed: "Voice nie ma pozwolenia na nagrywanie z mikrofonu.",
  meetingSystemAudioNotAllowed: "Voice nie ma pozwolenia na nagrywanie dźwięku systemowego.",
  meetingMicStopped: "Mikrofon przestał działać.",
  meetingSystemAudioStopped: "Nagrywanie dźwięku systemowego zostało przerwane.",
  meetingDidNotStartRetry: "Nagrywanie się nie rozpoczęło. Spróbuj ponownie.",
  meetingHelperStopped: "Proces audio aplikacji Voice przestał działać. Spróbuj ponownie.",
  summaryTooShort: "Spotkanie było za krótkie, by je podsumować.",
  summaryNoTranscript: "Brak transkrypcji do podsumowania.",
  summaryModelUnavailable: "Pobierz model podsumowań, a następnie spróbuj ponownie.",
  summaryTimedOut: "Tworzenie podsumowania trwało za długo.",
  summaryRejected: "Model podsumowań nie zwrócił użytecznego podsumowania.",
  summaryModelStopped: "Model podsumowań przestał działać.",
  transformSelectionFailed: "Nie udało się odczytać zaznaczenia",
  transformTimedOut: "Przekształcenie trwało za długo. Tekst bez zmian",
  transformRejected: "Przekształcenie nie dało użytecznego wyniku. Tekst bez zmian",
  transformModelStopped: "Model przekształceń przestał działać. Tekst bez zmian",
  transformNoLast: "Brak ostatniego przekształcenia do skopiowania.",
  transformFallbackName: "Przekształcenie",
  transformClosing: "Aplikacja Voice jest zamykana.",
  transformModelNotInstalled: "Model przekształceń nie jest zainstalowany.",
  cleanupEngineStopped: "Model korekty nieoczekiwanie przestał działać.",
  transformEngineStopped: "Model przekształceń nieoczekiwanie przestał działać.",
  noticeAudioStopped:
    "Dźwięk przestał docierać, więc spotkanie jest wstrzymane. Wznów, aby nagrywać dalej.",
  noticeMicNotAllowed:
    "Voice nie ma już pozwolenia na nagrywanie z mikrofonu, więc spotkanie jest wstrzymane. Wznów, aby nagrywać dalej.",
  noticeSystemAudioNotAllowed:
    "Voice nie ma już pozwolenia na nagrywanie dźwięku systemowego, więc spotkanie jest wstrzymane. Wznów, aby nagrywać dalej.",
  noticeMicStopped:
    "Mikrofon przestał działać, więc spotkanie jest wstrzymane. Wznów, aby nagrywać dalej.",
  noticeSystemAudioStopped:
    "Nagrywanie dźwięku systemowego zostało przerwane, więc spotkanie jest wstrzymane. Wznów, aby nagrywać dalej.",
  noticeSystemAudioDenied:
    "Voice nie ma pozwolenia na nagrywanie dźwięku systemowego, więc to spotkanie nagrywa tylko twój mikrofon.",
  noticeSystemAudioFailed:
    "Nie udało się nagrać dźwięku systemowego, więc to spotkanie nagrywa tylko twój mikrofon.",
  noticeRestartBlocked:
    "Trwa spotkanie, więc Voice nie uruchomił się ponownie. Zatrzymaj spotkanie, a potem uruchom ponownie, aby zainstalować uaktualnienie.",
  noticeMaxLengthReached: "Nagrywanie zatrzymało się po osiągnięciu maksymalnej długości.",
  noticeSilenceStopped: "Nagrywanie zatrzymało się po 10 minutach bez mowy.",
  noticeAtMaxLength: "To spotkanie osiągnęło maksymalną długość i nie można nagrać więcej.",
  noticeFinalPassNoSpeakerModels:
    "Rozpoznawanie mówców nie jest pobrane, więc nie udało się utworzyć ostatecznej transkrypcji. Pobierz je w sekcji Skonfiguruj Spotkania i spróbuj ponownie. Transkrypcja na żywo i nagranie zostają zachowane.",
  noticeFinalPassFailed:
    "Nie udało się utworzyć ostatecznej transkrypcji. Transkrypcja na żywo zostaje zachowana, a nagranie do czasu ponownej próby lub usunięcia.",
  noticeAudioDeleteFailed:
    "Nie udało się usunąć nagrania tego spotkania. Kliknij „Usuń nagranie”, aby spróbować ponownie. Voice ponawia też próbę przy każdym uruchomieniu.",
  noticeSummaryFailed: "Nie udało się utworzyć podsumowania.",
  noticeSummaryReady: "Podsumowanie jest gotowe.",
} as const satisfies Messages<typeof source>;
