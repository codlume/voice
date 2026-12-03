import type { Messages } from "../../catalog.ts";
import type { system as source } from "../../settings/system.ts";

export const system = {
  "system.startup": "Arranque",
  "system.openAtLogin": "Abrir al iniciar sesión",
  "system.openAtLoginDetail":
    "Abre Voice al iniciar sesión en tu Mac para que el dictado esté listo enseguida.",
  "system.openAtLoginNeedsApproval":
    "macOS necesita tu aprobación. Activa esta opción para abrir Ítems de inicio en Ajustes del Sistema y luego da permiso a Voice.",
  "system.openAtLoginUnavailable":
    "Las compilaciones de desarrollo no se pueden abrir al iniciar sesión.",
  "system.openAtLoginFailed": "No se pudo cambiar la apertura al iniciar sesión.",
  "system.audio": "Sonido",
  "system.lowerAudio": "Bajar el volumen al dictar",
  "system.lowerAudioDetail":
    "Baja el volumen de los dispositivos de salida compatibles mientras grabas y luego lo restablece.",
  "system.reduceVolumeBy": "Reducir el volumen en",
  "system.reduceVolumeByDetail":
    "Con 100 % se silencia. Las salidas sin control de volumen se silencian.",
  "system.percentReadout": "{percent} %",
  "system.percentValueText": "{percent} por ciento",
  "system.appearance": "Apariencia",
  "system.theme": "Tema",
  "system.themeDetail": "Igual que tu Mac, o elige claro u oscuro.",
  "system.themeSystem": "Sistema",
  "system.themeLight": "Claro",
  "system.themeDark": "Oscuro",
  "system.showInDock": "Mostrar en el Dock",
  "system.showInDockDetail":
    "Si está desactivado, Voice no aparece en el Dock ni en Cmd-Tab. Ábrelo desde la barra de menús.",
  "system.alwaysShowPill": "Mostrar siempre la Flow Bar",
  "system.alwaysShowPillDetail": "Si está desactivado, la Flow Bar solo aparece mientras dictas.",
  "system.motion": "Movimiento",
  "system.pageAnimations": "Animaciones de página",
  "system.pageAnimationsDetail":
    "Ajusta la velocidad con la que se mueven las páginas y la barra lateral.",
  "system.millisecondsReadout": "{ms} ms",
  "system.pageAnimationDuration": "Duración de la animación de página",
  "system.millisecondsValueText": {
    one: "{ms} milisegundo",
    many: "{ms} de milisegundos",
    other: "{ms} milisegundos",
  },
  "system.reducedMotionHint":
    "“Reducir movimiento” está activado en los ajustes del sistema, así que las páginas cambian sin animación.",
  "system.replayPageAnimationPreview": "Volver a reproducir la vista previa de la animación",
} as const satisfies Messages<typeof source>;
