import type { Messages } from "../../catalog.ts";
import type { shortcuts as source } from "../../settings/shortcuts.ts";

export const shortcuts = {
  "shortcuts.dictationSection": "Dicteren",
  "shortcuts.holdToTalkTitle": "Houd ingedrukt om te praten",
  "shortcuts.holdToTalkDetail": "Houd de toets ingedrukt terwijl je spreekt.",
  "shortcuts.toggleDictationTitle": "Dicteren aan/uit",
  "shortcuts.toggleDictationDetail":
    "Tik één keer om te starten en nog een keer om te stoppen en in te voegen.",
  "shortcuts.toggleOff": "Uit",
  "shortcuts.cancelDictationTitle": "Annuleer dicteren",
  "shortcuts.cancelDictationDetail":
    "Druk tijdens het dicteren of transcriberen om te stoppen zonder in te voegen.",
  "shortcuts.meetingsSection": "Vergaderingen",
  "shortcuts.meetingHint":
    "Druk erop in een willekeurige app om een vergadering te starten, en nogmaals om te stoppen.",
  "shortcuts.transformsSection": "Transformaties",
  "shortcuts.openTransforms": "Open Transformaties",
  "shortcuts.voiceWindowSection": "Voice-venster",
  "shortcuts.toggleSidebarTitle": "Navigatiekolom aan/uit",
  "shortcuts.openSettingsTitle": "Open Instellingen",
  "shortcuts.closeSettingsTitle": "Sluit Instellingen",
  "shortcuts.closeSettingsDetail": "Of nogmaals ⌘,.",
  "shortcuts.searchHistoryTitle": "Zoek in geschiedenis",
  "shortcuts.searchHistoryDetail": "Op Start.",
  "shortcuts.goToSidebarItemTitle": "Ga naar onderdeel in navigatiekolom",
  "shortcuts.goToSidebarItemDetail":
    "Spring naar een onderdeel in de navigatiekolom, of in Instellingen als die open zijn, van boven naar beneden.",
  "shortcuts.zoomInTitle": "Zoom in",
  "shortcuts.zoomOutTitle": "Zoom uit",
  "shortcuts.actualSizeTitle": "Werkelijke grootte",
  "shortcuts.pickerLabel": "Sneltoets",
  "shortcuts.pickerRecordingPlaceholder": "Typ een sneltoets",
  "shortcuts.pickerEmpty": "Geen",
  "shortcuts.pickerRemove": "Verwijder",
  "shortcuts.pickerRecordingHint":
    "Houd Control, Option of Command ingedrukt en druk op een toets. Backspace verwijdert de sneltoets. Esc stopt de opname.",
  "shortcuts.pickerIdleHint": "Klik om een sneltoets op te nemen.",
  "shortcuts.rightOption": "Option rechts",
  "shortcuts.rightCommand": "Command rechts",
  "shortcuts.keySpace": "Spatie",
  "shortcuts.keyNumbered": "Toets {keycode}",
  "shortcuts.meetingShortcutTitle": "Start of stop een vergadering",
  "shortcuts.keyUnsupported": "Deze toets kan geen deel zijn van een sneltoets.",
  "shortcuts.needsModifier": "Houd Control, Option of Command ingedrukt met de toets.",
  "shortcuts.systemShortcut": "{shortcut} is een systeemsneltoets. Kies een andere.",
  "shortcuts.alreadyUsed": "{name} gebruikt {shortcut} al.",
  "shortcuts.rightOptionDictates":
    "Rechter Option start het dicteren. Deze sneltoets werkt met de linker Option-toets.",
  "shortcuts.rightCommandDictates":
    "Rechter Command start het dicteren. Deze sneltoets werkt met de linker Command-toets.",
  "shortcuts.optionReplacesCharacter":
    "Option-sneltoetsen vervangen het teken dat deze combinatie in andere apps typt.",
  "shortcuts.optionTypesCharacter":
    "{shortcut} typt {character} met je toetsenbordindeling. Deze sneltoets vervangt dat in andere apps.",
  "shortcuts.rightOptionNote":
    "Rechter Option met een letter typt tekens met je toetsenbordindeling. Elk daarvan start en annuleert het dicteren. Typ ze met de linker Option-toets.",
  "shortcuts.rightOptionNoteExamples":
    "Rechter Option met een letter typt tekens zoals {examples} met je toetsenbordindeling. Elk daarvan start en annuleert het dicteren. Typ ze met de linker Option-toets.",
  "shortcuts.listAnd": "{items} en {last}",
} as const satisfies Messages<typeof source>;
