import type { Messages } from "../catalog.ts";
import type { mainApp as source } from "../en/main-app.ts";

export const mainApp = {
  menuView: "Widok",
  menuActualSize: "Rzeczywisty rozmiar",
  menuZoomIn: "Powiększ",
  menuZoomOut: "Pomniejsz",
  trayAllowAccessibility: "Skrót nie działa: zezwól w Dostępności…",
  trayAllowMicrophone: "Mikrofon wyłączony: zezwól na dostęp…",
  traySignIn: "Zaloguj się do Voice…",
  trayOpenVoice: "Otwórz Voice",
  trayCopyLastTranscript: "Kopiuj ostatnią transkrypcję",
  trayDownloadUpdate: "Pobierz uaktualnienie…",
  trayRestartToUpdate: "Uruchom ponownie, aby uaktualnić…",
  trayCheckForUpdates: "Sprawdź uaktualnienia…",
  trayQuit: "Zakończ",
  updateFailedTitle: "Uaktualnienie aplikacji Voice",
  updateFailedReopening:
    "Nie udało się zainstalować uaktualnienia. Voice otworzy ponownie bieżącą wersję, aby można było dalej dyktować i spróbować jeszcze raz.",
  updateStillStopping:
    "Voice wciąż się zatrzymuje. Przed uaktualnieniem zakończ aplikację Voice i otwórz ją ponownie.",
  updateStopFailed:
    "Nie udało się bezpiecznie zatrzymać aplikacji Voice. Przed uaktualnieniem zakończ ją i otwórz ponownie.",
  appRestarting: "Voice uruchamia się ponownie.",
  appClosing: "Voice się zamyka.",
  microphonesReconnecting: "Mikrofony są niedostępne, dopóki Voice ponownie się łączy.",
  microphonesListFailed:
    "Nie udało się pobrać listy mikrofonów. Otwórz Voice ponownie, aby spróbować jeszcze raz.",
  settingSaveFailed: "Nie udało się zapisać tego ustawienia. Spróbuj ponownie.",
  modelUninstallLoadingAsr: "Poczekaj, aż model mowy się wczyta.",
  modelUninstallLoadingCleanup: "Poczekaj, aż model korekty się wczyta.",
  modelUninstallLoadingTransform: "Poczekaj, aż model przekształceń się wczyta.",
  modelUninstallWhileDictating: "Dokończ dyktowanie, a potem odinstaluj model mowy.",
  modelUninstallWhileTransforming:
    "Dokończ przekształcenie, a potem odinstaluj model przekształceń.",
  updatesDisabledDevelopment: "Uaktualnienia są wyłączone w wersjach deweloperskich.",
  updatesUnavailable: "Uaktualnienia są niedostępne w tej wersji.",
  asrLoadFailed: "Nie udało się wczytać modelu mowy",
  cleanupLoadFailed: "Nie udało się wczytać modelu korekty",
  sessionAsrMissing: "Najpierw skonfiguruj model mowy w Voice",
  sessionAsrDownloading: "Model mowy jest jeszcze pobierany",
  sessionHelperStopped: "Proces pomocniczy Voice przestał działać",
  sessionHelperTimeout: "Proces pomocniczy Voice nie odpowiada",
  sessionTranscribeGaveUp: "Transkrypcja nie została ukończona",
  sessionMicrophoneFailed: "Nie udało się użyć mikrofonu",
  sessionCaptureFailed: "Nie udało się rozpocząć dyktowania",
} as const satisfies Messages<typeof source>;
