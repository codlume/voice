import type { Messages } from "../../catalog.ts";
import type { shortcuts as source } from "../../settings/shortcuts.ts";

export const shortcuts = {
  "shortcuts.dictationSection": "Dictado",
  "shortcuts.holdToTalkTitle": "Mantener para hablar",
  "shortcuts.holdToTalkDetail": "Mantén pulsada la tecla mientras hablas.",
  "shortcuts.toggleDictationTitle": "Iniciar o detener dictado",
  "shortcuts.toggleDictationDetail":
    "Pulsa una vez para empezar y otra vez para detener e insertar.",
  "shortcuts.toggleOff": "Desactivado",
  "shortcuts.cancelDictationTitle": "Cancelar dictado",
  "shortcuts.cancelDictationDetail":
    "Púlsalo mientras dictas o se transcribe para detener sin insertar.",
  "shortcuts.meetingsSection": "Reuniones",
  "shortcuts.meetingHint":
    "Púlsalo en cualquier app para iniciar una reunión, y otra vez para detenerla.",
  "shortcuts.transformsSection": "Transformaciones",
  "shortcuts.openTransforms": "Abrir Transformaciones",
  "shortcuts.voiceWindowSection": "Ventana de Voice",
  "shortcuts.toggleSidebarTitle": "Mostrar u ocultar la barra lateral",
  "shortcuts.openSettingsTitle": "Abrir Ajustes",
  "shortcuts.closeSettingsTitle": "Cerrar Ajustes",
  "shortcuts.closeSettingsDetail": "O ⌘, de nuevo.",
  "shortcuts.searchHistoryTitle": "Buscar en el historial",
  "shortcuts.searchHistoryDetail": "En Inicio.",
  "shortcuts.goToSidebarItemTitle": "Ir a un elemento de la barra lateral",
  "shortcuts.goToSidebarItemDetail":
    "Salta a un elemento de la barra lateral, o de Ajustes si están abiertos, de arriba abajo.",
  "shortcuts.zoomInTitle": "Ampliar",
  "shortcuts.zoomOutTitle": "Reducir",
  "shortcuts.actualSizeTitle": "Tamaño real",
  "shortcuts.pickerLabel": "Atajo",
  "shortcuts.pickerRecordingPlaceholder": "Pulsa un atajo",
  "shortcuts.pickerEmpty": "Ninguno",
  "shortcuts.pickerRemove": "Quitar",
  "shortcuts.pickerRecordingHint":
    "Mantén pulsada Control, Opción o Comando y pulsa una tecla. Eliminar (⌫) borra el atajo. Esc detiene la grabación.",
  "shortcuts.pickerIdleHint": "Haz clic para grabar un atajo.",
  "shortcuts.rightOption": "Opción derecha",
  "shortcuts.rightCommand": "Comando derecha",
  "shortcuts.keySpace": "Espacio",
  "shortcuts.keyNumbered": "Tecla {keycode}",
  "shortcuts.meetingShortcutTitle": "Iniciar o detener una reunión",
  "shortcuts.keyUnsupported": "Esta tecla no puede formar parte de un atajo.",
  "shortcuts.needsModifier": "Mantén pulsada Control, Opción o Comando junto con la tecla.",
  "shortcuts.systemShortcut": "{shortcut} es un atajo del sistema. Elige otro.",
  "shortcuts.alreadyUsed": "{name} ya usa {shortcut}.",
  "shortcuts.rightOptionDictates":
    "La tecla Opción derecha inicia el dictado. Este atajo funciona con la tecla Opción izquierda.",
  "shortcuts.rightCommandDictates":
    "La tecla Comando derecha inicia el dictado. Este atajo funciona con la tecla Comando izquierda.",
  "shortcuts.optionReplacesCharacter":
    "Los atajos con Opción sustituyen el carácter que esta combinación escribe en otras apps.",
  "shortcuts.optionTypesCharacter":
    "{shortcut} escribe {character} con tu distribución de teclado. Este atajo lo sustituye en otras apps.",
  "shortcuts.rightOptionNote":
    "La tecla Opción derecha con una letra escribe caracteres de tu distribución de teclado. Cada uno inicia y cancela el dictado. Escríbelos con la tecla Opción izquierda.",
  "shortcuts.rightOptionNoteExamples":
    "La tecla Opción derecha con una letra escribe caracteres como {examples} con tu distribución de teclado. Cada uno inicia y cancela el dictado. Escríbelos con la tecla Opción izquierda.",
  "shortcuts.listAnd": "{items} y {last}",
} as const satisfies Messages<typeof source>;
