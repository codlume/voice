import type { Messages } from "../../catalog.ts";
import type { shortcuts as source } from "../../settings/shortcuts.ts";

export const shortcuts = {
  "shortcuts.dictationSection": "Diktat",
  "shortcuts.holdToTalkTitle": "Halten zum Sprechen",
  "shortcuts.holdToTalkDetail": "Halte die Taste gedrückt, während du sprichst.",
  "shortcuts.toggleDictationTitle": "Diktat ein/aus",
  "shortcuts.toggleDictationDetail":
    "Einmal drücken zum Starten, erneut drücken zum Stoppen und Einfügen.",
  "shortcuts.toggleOff": "Aus",
  "shortcuts.cancelDictationTitle": "Diktat abbrechen",
  "shortcuts.cancelDictationDetail":
    "Drücke ihn beim Diktieren oder Transkribieren, um ohne Einfügen zu stoppen.",
  "shortcuts.meetingsSection": "Meetings",
  "shortcuts.meetingHint":
    "Drücke ihn in einer beliebigen App, um ein Meeting zu starten, und erneut, um es zu beenden.",
  "shortcuts.transformsSection": "Umformungen",
  "shortcuts.openTransforms": "Umformungen öffnen",
  "shortcuts.voiceWindowSection": "Voice-Fenster",
  "shortcuts.toggleSidebarTitle": "Seitenleiste ein-/ausblenden",
  "shortcuts.openSettingsTitle": "Einstellungen öffnen",
  "shortcuts.closeSettingsTitle": "Einstellungen schließen",
  "shortcuts.closeSettingsDetail": "Oder erneut ⌘,.",
  "shortcuts.searchHistoryTitle": "Verlauf durchsuchen",
  "shortcuts.searchHistoryDetail": "Auf der Startseite.",
  "shortcuts.goToSidebarItemTitle": "Zu Eintrag in der Seitenleiste",
  "shortcuts.goToSidebarItemDetail":
    "Springt zu einem Eintrag in der Seitenleiste oder, wenn sie geöffnet sind, in den Einstellungen, von oben nach unten.",
  "shortcuts.zoomInTitle": "Vergrößern",
  "shortcuts.zoomOutTitle": "Verkleinern",
  "shortcuts.actualSizeTitle": "Originalgröße",
  "shortcuts.pickerLabel": "Kurzbefehl",
  "shortcuts.pickerRecordingPlaceholder": "Kurzbefehl drücken",
  "shortcuts.pickerEmpty": "Keiner",
  "shortcuts.pickerRemove": "Entfernen",
  "shortcuts.pickerRecordingHint":
    "Halte die Control-, Option- oder Command-Taste und drücke eine Taste. Die Rückschritttaste entfernt den Kurzbefehl. Mit esc beendest du die Aufnahme.",
  "shortcuts.pickerIdleHint": "Klicken, um einen Kurzbefehl aufzunehmen.",
  "shortcuts.rightOption": "Option rechts",
  "shortcuts.rightCommand": "Command rechts",
  "shortcuts.keySpace": "Leertaste",
  "shortcuts.keyNumbered": "Taste {keycode}",
  "shortcuts.meetingShortcutTitle": "Meeting starten oder beenden",
  "shortcuts.keyUnsupported": "Diese Taste kann nicht Teil eines Kurzbefehls sein.",
  "shortcuts.needsModifier":
    "Halte die Control-, Option- oder Command-Taste zusammen mit der Taste.",
  "shortcuts.systemShortcut": "{shortcut} ist ein Systemkurzbefehl. Wähle einen anderen.",
  "shortcuts.alreadyUsed": "{name} verwendet bereits {shortcut}.",
  "shortcuts.rightOptionDictates":
    "Die rechte Option-Taste startet das Diktat. Dieser Kurzbefehl wird mit der linken Option-Taste ausgelöst.",
  "shortcuts.rightCommandDictates":
    "Die rechte Command-Taste startet das Diktat. Dieser Kurzbefehl wird mit der linken Command-Taste ausgelöst.",
  "shortcuts.optionReplacesCharacter":
    "Kurzbefehle mit der Option-Taste ersetzen das Zeichen, das diese Kombination in anderen Apps tippt.",
  "shortcuts.optionTypesCharacter":
    "{shortcut} tippt mit deiner Tastaturbelegung {character}. Dieser Kurzbefehl ersetzt es in anderen Apps.",
  "shortcuts.rightOptionNote":
    "Die rechte Option-Taste mit einem Buchstaben tippt mit deiner Tastaturbelegung Sonderzeichen. Jede dieser Kombinationen startet das Diktat und bricht es wieder ab. Tippe diese Zeichen mit der linken Option-Taste.",
  "shortcuts.rightOptionNoteExamples":
    "Die rechte Option-Taste mit einem Buchstaben tippt mit deiner Tastaturbelegung Zeichen wie {examples}. Jede dieser Kombinationen startet das Diktat und bricht es wieder ab. Tippe diese Zeichen mit der linken Option-Taste.",
  "shortcuts.listAnd": "{items} und {last}",
} as const satisfies Messages<typeof source>;
