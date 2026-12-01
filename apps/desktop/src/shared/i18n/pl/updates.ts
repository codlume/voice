import type { Messages } from "../catalog.ts";
import type { updates as source } from "../en/updates.ts";

export const updates = {
  updatesIdle: "Uaktualnienia są sprawdzane automatycznie",
  updatesChecking: "Sprawdzanie uaktualnień…",
  updatesCurrent: "Voice jest aktualny",
  updatesAvailable: "Dostępna jest wersja {version}",
  updatesDownloading: "Pobieranie {version} · {percent}%",
  updatesReady: "Wersja {version} jest gotowa do instalacji",
  updatesInstalling: "Instalowanie {version}…",
  updatesDownload: "Pobierz {version}",
  updatesRestartToInstall: "Uruchom ponownie, aby zainstalować {version}",
  updatesCheck: "Sprawdź uaktualnienia",
  updatesFinishDictation: "Zakończ dyktowanie przed ponownym uruchomieniem",
  updatesRestart: "Uruchom ponownie",
  updatesCopyAndRestart: "Kopiuj transkrypcję i uruchom ponownie",
  updatesRestartTitle: "Uruchomić ponownie Voice, aby zainstalować uaktualnienie?",
  updatesRestartDescription: "Voice zamknie się i otworzy ponownie w pobranej wersji.",
  updatesRestartHistorySaved:
    "Voice zamknie się i otworzy ponownie w pobranej wersji. Historia jest zapisana na tym Macu, więc twoje transkrypcje nadal tam będą.",
  updatesRestartHistoryInMemory:
    "Historia jest przechowywana tylko do zamknięcia Voice. Przed ponownym uruchomieniem skopiuj ostatnią transkrypcję do schowka. Zastąpi to bieżącą zawartość schowka.",
  updatesRestartHistoryUnsaved:
    "Nie udało się zapisać historii na tym Macu. Przed ponownym uruchomieniem skopiuj ostatnią transkrypcję do schowka. Zastąpi to bieżącą zawartość schowka.",
  updatesActionFailed: "Nie udało się wykonać akcji uaktualnienia. Spróbuj ponownie.",
  updatesFailed: "Uaktualnienie nie powiodło się",
  updatesWhatsChanged: "Co nowego",
  updatesEarlierReleases: "Oraz wcześniejsze wydania",
  updatesViewOnGitHub: "Zobacz wydanie na GitHubie",
} as const satisfies Messages<typeof source>;
