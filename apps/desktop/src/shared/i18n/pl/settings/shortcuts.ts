import type { Messages } from "../../catalog.ts";
import type { shortcuts as source } from "../../settings/shortcuts.ts";

export const shortcuts = {
  "shortcuts.dictationSection": "Dyktowanie",
  "shortcuts.holdToTalkTitle": "Przytrzymaj, aby mówić",
  "shortcuts.holdToTalkDetail": "Przytrzymaj klawisz, gdy mówisz.",
  "shortcuts.toggleDictationTitle": "Włącz/wyłącz dyktowanie",
  "shortcuts.toggleDictationDetail":
    "Naciśnij raz, aby zacząć, i jeszcze raz, aby zakończyć i wstawić tekst.",
  "shortcuts.toggleOff": "Wyłączony",
  "shortcuts.cancelDictationTitle": "Anuluj dyktowanie",
  "shortcuts.cancelDictationDetail":
    "Naciśnij podczas dyktowania lub transkrypcji, aby przerwać bez wstawiania.",
  "shortcuts.meetingsSection": "Spotkania",
  "shortcuts.meetingHint":
    "Naciśnij ten skrót w dowolnej aplikacji, aby rozpocząć spotkanie, i jeszcze raz, aby je zakończyć.",
  "shortcuts.transformsSection": "Przekształcenia",
  "shortcuts.openTransforms": "Otwórz Przekształcenia",
  "shortcuts.voiceWindowSection": "Okno Voice",
  "shortcuts.toggleSidebarTitle": "Pokaż/ukryj pasek boczny",
  "shortcuts.openSettingsTitle": "Otwórz Ustawienia",
  "shortcuts.closeSettingsTitle": "Zamknij Ustawienia",
  "shortcuts.closeSettingsDetail": "Albo naciśnij ponownie ⌘,.",
  "shortcuts.searchHistoryTitle": "Szukaj w historii",
  "shortcuts.searchHistoryDetail": "Na ekranie Start.",
  "shortcuts.goToSidebarItemTitle": "Przejdź do elementu paska bocznego",
  "shortcuts.goToSidebarItemDetail":
    "Przechodzi do elementu na pasku bocznym lub, gdy są otwarte, w Ustawieniach, licząc od góry.",
  "shortcuts.zoomInTitle": "Powiększ",
  "shortcuts.zoomOutTitle": "Pomniejsz",
  "shortcuts.actualSizeTitle": "Rzeczywisty rozmiar",
  "shortcuts.pickerLabel": "Skrót",
  "shortcuts.pickerRecordingPlaceholder": "Naciśnij skrót",
  "shortcuts.pickerEmpty": "Brak",
  "shortcuts.pickerRemove": "Usuń",
  "shortcuts.pickerRecordingHint":
    "Przytrzymaj Control, Option lub Command i naciśnij klawisz. Backspace usuwa skrót. Escape przerywa nagrywanie skrótu.",
  "shortcuts.pickerIdleHint": "Kliknij, aby nagrać skrót.",
  "shortcuts.rightOption": "Prawy Option",
  "shortcuts.rightCommand": "Prawy Command",
  "shortcuts.keySpace": "Spacja",
  "shortcuts.keyNumbered": "Klawisz {keycode}",
  "shortcuts.meetingShortcutTitle": "Rozpocznij lub zatrzymaj spotkanie",
  "shortcuts.keyUnsupported": "Tego klawisza nie można użyć w skrócie.",
  "shortcuts.needsModifier": "Przytrzymaj Control, Option lub Command razem z klawiszem.",
  "shortcuts.systemShortcut": "{shortcut} to skrót systemowy. Wybierz inny.",
  "shortcuts.alreadyUsed": "Skrót {shortcut} jest już używany przez: {name}.",
  "shortcuts.rightOptionDictates":
    "Prawy Option rozpoczyna dyktowanie. Ten skrót działa z lewym klawiszem Option.",
  "shortcuts.rightCommandDictates":
    "Prawy Command rozpoczyna dyktowanie. Ten skrót działa z lewym klawiszem Command.",
  "shortcuts.optionReplacesCharacter":
    "Skróty z Option zastępują znak, który ta kombinacja wpisuje w innych aplikacjach.",
  "shortcuts.optionTypesCharacter":
    "{shortcut} wpisuje {character} w twoim układzie klawiatury. Ten skrót zastąpi go w innych aplikacjach.",
  "shortcuts.rightOptionNote":
    "Prawy Option z literą wpisuje znaki w twoim układzie klawiatury. Każdy z nich rozpoczyna i anuluje dyktowanie. Wpisuj je lewym klawiszem Option.",
  "shortcuts.rightOptionNoteExamples":
    "Prawy Option z literą wpisuje znaki, takie jak {examples}, w twoim układzie klawiatury. Każdy z nich rozpoczyna i anuluje dyktowanie. Wpisuj je lewym klawiszem Option.",
  "shortcuts.listAnd": "{items} i {last}",
} as const satisfies Messages<typeof source>;
