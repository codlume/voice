import type { Messages } from "../../catalog.ts";
import type { shortcuts as source } from "../../settings/shortcuts.ts";

export const shortcuts = {
  "shortcuts.dictationSection": "Dettatura",
  "shortcuts.holdToTalkTitle": "Tieni premuto per parlare",
  "shortcuts.holdToTalkDetail": "Tieni premuto il tasto mentre parli.",
  "shortcuts.toggleDictationTitle": "Attiva/disattiva dettatura",
  "shortcuts.toggleDictationDetail":
    "Premi una volta per iniziare, di nuovo per fermarti e inserire.",
  "shortcuts.toggleOff": "Off",
  "shortcuts.cancelDictationTitle": "Annulla dettatura",
  "shortcuts.cancelDictationDetail":
    "Premi durante la dettatura o la trascrizione per fermarti senza inserire.",
  "shortcuts.meetingsSection": "Riunioni",
  "shortcuts.meetingHint":
    "Premila in qualsiasi app per avviare una riunione, e di nuovo per terminarla.",
  "shortcuts.transformsSection": "Trasformazioni",
  "shortcuts.openTransforms": "Apri Trasformazioni",
  "shortcuts.voiceWindowSection": "Finestra di Voice",
  "shortcuts.toggleSidebarTitle": "Mostra/nascondi barra laterale",
  "shortcuts.openSettingsTitle": "Apri Impostazioni",
  "shortcuts.closeSettingsTitle": "Chiudi Impostazioni",
  "shortcuts.closeSettingsDetail": "Oppure di nuovo ⌘,.",
  "shortcuts.searchHistoryTitle": "Cerca nella cronologia",
  "shortcuts.searchHistoryDetail": "Nella Home.",
  "shortcuts.goToSidebarItemTitle": "Vai a un elemento della barra laterale",
  "shortcuts.goToSidebarItemDetail":
    "Passa a un elemento della barra laterale, o di Impostazioni quando è aperto, dall'alto verso il basso.",
  "shortcuts.zoomInTitle": "Ingrandisci",
  "shortcuts.zoomOutTitle": "Riduci",
  "shortcuts.actualSizeTitle": "Dimensioni reali",
  "shortcuts.pickerLabel": "Abbreviazione",
  "shortcuts.pickerRecordingPlaceholder": "Digita un'abbreviazione",
  "shortcuts.pickerEmpty": "Nessuna",
  "shortcuts.pickerRemove": "Rimuovi",
  "shortcuts.pickerRecordingHint":
    "Tieni premuto Controllo, Opzione o Comando e premi un tasto. Elimina rimuove l'abbreviazione. Esc interrompe la registrazione.",
  "shortcuts.pickerIdleHint": "Fai clic per registrare un'abbreviazione.",
  "shortcuts.rightOption": "Opzione destro",
  "shortcuts.rightCommand": "Comando destro",
  "shortcuts.keySpace": "Spazio",
  "shortcuts.keyNumbered": "Tasto {keycode}",
  "shortcuts.meetingShortcutTitle": "Avvia o termina una riunione",
  "shortcuts.keyUnsupported": "Questo tasto non può far parte di un'abbreviazione.",
  "shortcuts.needsModifier": "Tieni premuto Controllo, Opzione o Comando insieme al tasto.",
  "shortcuts.systemShortcut": "{shortcut} è un'abbreviazione di sistema. Scegline un'altra.",
  "shortcuts.alreadyUsed": "{name} usa già {shortcut}.",
  "shortcuts.rightOptionDictates":
    "Opzione destro avvia la dettatura. Questa abbreviazione funziona con il tasto Opzione sinistro.",
  "shortcuts.rightCommandDictates":
    "Comando destro avvia la dettatura. Questa abbreviazione funziona con il tasto Comando sinistro.",
  "shortcuts.optionReplacesCharacter":
    "Le abbreviazioni con Opzione sostituiscono il carattere che questa combinazione digita nelle altre app.",
  "shortcuts.optionTypesCharacter":
    "{shortcut} digita {character} con il tuo layout di tastiera. Questa abbreviazione lo sostituisce nelle altre app.",
  "shortcuts.rightOptionNote":
    "Opzione destro con una lettera digita caratteri del tuo layout di tastiera. Ognuno avvia e annulla la dettatura. Digitali con il tasto Opzione sinistro.",
  "shortcuts.rightOptionNoteExamples":
    "Opzione destro con una lettera digita caratteri come {examples} con il tuo layout di tastiera. Ognuno avvia e annulla la dettatura. Digitali con il tasto Opzione sinistro.",
  "shortcuts.listAnd": "{items} e {last}",
} as const satisfies Messages<typeof source>;
