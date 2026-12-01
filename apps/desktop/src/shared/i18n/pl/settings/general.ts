import type { Messages } from "../../catalog.ts";
import type { general as source } from "../../settings/general.ts";

export const general = {
  "general.inputSection": "Wejście",
  "general.microphoneTitle": "Mikrofon",
  "general.microphoneSystemDefault": "Domyślny w systemie",
  "general.microphoneUnavailable": "{name} (niedostępny)",
  "general.microphoneSaved": "{name} (zapisany)",
  "general.microphoneDetail": "Zmiany obowiązują od następnego dyktowania.",
  "general.microphoneLoading": "Szukanie mikrofonów…",
  "general.microphoneMissing": "Przed dyktowaniem podłącz ponownie ten mikrofon lub wybierz inny.",
  "general.microphoneNone": "Nie znaleziono mikrofonów. Podłącz mikrofon, aby dyktować.",
  "general.microphoneCurrent": "Obecnie: {name}. Zmiany obowiązują od następnego dyktowania.",
  "general.microphoneSaveFailed": "Nie udało się zapisać wyboru mikrofonu.",
  "general.microphoneTest": "Testuj",
  "general.microphoneTestStop": "Zatrzymaj",
  "general.microphoneTestLabel": "Przetestuj mikrofon",
  "general.microphoneTestStopLabel": "Zatrzymaj test mikrofonu",
  "general.microphoneTestStarting": "Uruchamianie mikrofonu…",
  "general.microphoneTestHeard": "Voice słyszy dźwięk z mikrofonu.",
  "general.microphoneTestQuiet": "Na razie cisza. Mów głośniej lub wybierz inny mikrofon.",
  "general.microphoneTestListening": "Nasłuchiwanie. Powiedz coś.",
  "general.microphoneTestNeedsAccess":
    "Voice potrzebuje dostępu do mikrofonu, aby go przetestować.",
  "general.microphoneTestStopFailed": "Nie udało się zatrzymać testu mikrofonu.",
  "general.microphoneAccessFailed": "Nie udało się poprosić o dostęp do mikrofonu.",
  "general.microphoneTestStartFailed": "Nie udało się uruchomić testu mikrofonu.",
  "general.dictationLanguageSection": "Język dyktowania",
  "general.dictationLanguageTitle": "Język mowy",
  "general.dictationLanguageDetail":
    "Wybrany język pomaga w rozpoznawaniu mowy od następnego dyktowania. Jeśli mówisz w kilku językach, wybierz „Wykryj automatycznie”. Korekta tekstu działa najdokładniej po angielsku.",
  "general.dictationLanguageAuto": "Wykryj automatycznie",
  "general.dictationLanguageSaveFailed": "Nie udało się zapisać języka dyktowania.",
  "general.afterDictationSection": "Po dyktowaniu",
  "general.clipboardTitle": "Kopiuj transkrypcję do schowka",
  "general.clipboardDetail":
    "Każda transkrypcja trafia też do schowka i zastępuje to, co było w nim wcześniej.",
  "general.aboutSection": "Informacje",
  "general.updateChannelTitle": "Kanał uaktualnień",
  "general.updateChannelDetail":
    "Stabilny to regularne wydania. Nightly to wczesne wersje testowe.",
  "general.updateChannelStable": "Stabilny",
  "general.updateChannelNightly": "Nightly",
  "general.updateChannelSaveFailed": "Nie udało się zmienić kanału uaktualnień.",
  "general.installedVersionTitle": "Zainstalowana wersja",
  "general.updateStatusTitle": "Stan uaktualnienia",
} as const satisfies Messages<typeof source>;
