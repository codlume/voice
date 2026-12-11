import type { Messages } from "../catalog.ts";
import type { mainHub as source } from "../en/main-hub.ts";

export const mainHub = {
  historyEntryGone: "Tej transkrypcji nie ma już w historii.",
  historySavedDeleteFailed:
    "Nie udało się usunąć tej transkrypcji z zapisanej historii. Spróbuj ponownie.",
  historyClearFailed: "Nie udało się wyczyścić zapisanej historii. Spróbuj ponownie.",
  historyRetentionFailed:
    "Nie udało się zmienić miejsca przechowywania historii. Spróbuj ponownie.",
  insightsClearFailed: "Nie udało się wyczyścić statystyk. Spróbuj ponownie.",
  meetingNotesSaveFailed: "Nie udało się zapisać uwag. Spróbuj ponownie.",
  meetingRenameFailed: "Nie udało się zmienić nazwy spotkania. Spróbuj ponownie.",
  meetingSpeakerRenameFailed: "Nie udało się zmienić nazwy mówcy. Spróbuj ponownie.",
  meetingDeleteFailed: "Nie udało się usunąć spotkania. Spróbuj ponownie.",
  meetingFoldersChangeFailed: "Nie udało się zmienić folderów tego spotkania. Spróbuj ponownie.",
  meetingSettingsSaveFailed: "Nie udało się zapisać ustawień spotkań. Spróbuj ponownie.",
  meetingExportFailed: "Nie udało się zapisać pliku. Wybierz inne miejsce.",
  personChangeFailed: "Nie udało się zmienić tej osoby. Spróbuj ponownie.",
  meetingToggleStart: "Rozpocznij spotkanie",
  meetingToggleStop: "Zakończ spotkanie",
  meetingToggleWait: "Rozpoczynanie spotkania…",
  folderNameRequired: "Najpierw podaj nazwę folderu.",
  folderCreateFailed: "Nie udało się utworzyć folderu. Spróbuj ponownie.",
  folderChangeFailed: "Nie udało się zmienić folderu. Spróbuj ponownie.",
  folderDeleteFailed: "Nie udało się usunąć folderu. Spróbuj ponownie.",
  accountUnavailable: "Konta nie są dostępne w tej wersji aplikacji.",
  accountUnavailableDevelopment: "Ustaw VOICE_API_URL, aby zalogować się w wersji deweloperskiej.",
  accountPasteCode: "Wklej cały kod wyświetlony w przeglądarce.",
  accountSignInBrowserFailed: "Nie udało się otworzyć przeglądarki, aby się zalogować.",
  accountSignInOffline: "Nie udało się połączyć z serwerem Voice. Sprawdź połączenie.",
  accountSignInRejected: "Serwer Voice nie zaakceptował tego logowania.",
  accountStaleCode:
    "Ten kod pochodzi z wcześniejszego logowania. Wklej kod, który przeglądarka wyświetla teraz.",
  accountSessionEnded: "Logowanie wygasło lub zostało cofnięte.",
  accountDeleteFailed: "Nie udało się usunąć konta. Spróbuj ponownie.",
  accountDeleteOffline:
    "Nie udało się połączyć z Voice. Sprawdź połączenie i ponów usuwanie konta.",
  accountDeleteReauth: "Zaloguj się ponownie, zanim usuniesz konto.",
  accountDeleteCapturing: "Zatrzymaj nagrywanie, zanim usuniesz konto.",
  accountRevokeFailed:
    "Nie udało się zakończyć poprzedniego logowania. Spróbuj ponownie przed usunięciem konta.",
  accountSignedInAsOther:
    "Zalogowano się jako {email}, więc konto {otherEmail} nie zostało usunięte.",
  accountStillSignedInAs:
    "W Voice zalogowano konto {email}, więc konto {otherEmail} nie zostało usunięte.",
  accountNameShape: "Imię i nazwisko mają nieoczekiwany format.",
  accountFirstNameRequired: "Podaj imię.",
  accountNameTooLong: "Imię i nazwisko mogą mieć najwyżej {max} znaków.",
  accountNameSignedOut: "Zaloguj się, aby zmienić imię i nazwisko.",
  accountNameDeleting: "Nie można zmienić imienia i nazwiska podczas usuwania konta.",
  accountNameSaving: "Imię i nazwisko są jeszcze zapisywane.",
  accountNameSaveFailed: "Nie udało się zapisać imienia i nazwiska. Spróbuj ponownie.",
  accountNameOffline:
    "Nie udało się połączyć z Voice. Sprawdź połączenie i ponownie zapisz imię i nazwisko.",
  updateNewTranscript: "Pojawiła się nowa transkrypcja. Sprawdź ją, a następnie uruchom ponownie.",
  updateTranscriptUnsaved:
    "Ostatnia transkrypcja nie jest nigdzie zapisana. Skopiuj ją, a następnie uruchom ponownie.",
  updateCheckFailed: "Nie udało się sprawdzić uaktualnień. Sprawdź połączenie i spróbuj ponownie.",
  updateDownloadFailed:
    "Nie udało się pobrać uaktualnienia. Sprawdź połączenie i spróbuj ponownie.",
  updateInstallFailed:
    "Nie udało się zainstalować uaktualnienia. Zakończ Voice, otwórz aplikację ponownie i spróbuj jeszcze raz.",
  updateRestartFailed:
    "Nie udało się ponownie uruchomić Voice w celu uaktualnienia. Zakończ Voice, otwórz aplikację ponownie i spróbuj jeszcze raz.",
  updateNotReady: "Brak uaktualnienia gotowego do zainstalowania.",
  updateFinishDictation: "Zakończ dyktowanie przed ponownym uruchomieniem Voice.",
  updateRestarting: "Voice uruchamia się ponownie, aby zainstalować uaktualnienie.",
  microphonePermissionDenied:
    "Voice nie ma dostępu do mikrofonu. Włącz go w obszarze Ustawienia systemowe > Prywatność i ochrona > Mikrofon, a następnie przetestuj ponownie.",
  microphoneDeviceFailed:
    "Voice nie może otworzyć tego mikrofonu. Wybierz inny mikrofon lub sprawdź, czy jest podłączony.",
  microphoneBusy: "Zakończ dyktowanie, a następnie przetestuj ponownie.",
  microphoneTestFailed:
    "Test mikrofonu nie powiódł się. Przetestuj ponownie lub wybierz inny mikrofon.",
  microphoneStartFailed: "Voice nie może uruchomić mikrofonu. Przetestuj ponownie.",
  microphoneTestReconnected:
    "Test mikrofonu został przerwany podczas ponownego łączenia Voice. Przetestuj ponownie.",
  settingsAssignmentsSaveFailed: "Nie udało się zapisać przypisań aplikacji.",
  settingsSaveRejected: "Nie udało się zapisać tych ustawień.",
  settingsInstalledAppsFailed: "Program pomocniczy nie zwrócił listy zainstalowanych aplikacji.",
  notepadWindowTitle: "Notatnik spotkania",
} as const satisfies Messages<typeof source>;
