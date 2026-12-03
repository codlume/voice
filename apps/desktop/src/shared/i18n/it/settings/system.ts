import type { Messages } from "../../catalog.ts";
import type { system as source } from "../../settings/system.ts";

export const system = {
  "system.startup": "Avvio",
  "system.openAtLogin": "Apri al login",
  "system.openAtLoginDetail":
    "Avvia Voice quando accedi al Mac, così la dettatura è subito pronta.",
  "system.openAtLoginNeedsApproval":
    "macOS richiede la tua approvazione. Attiva questa opzione per aprire Elementi login in Impostazioni di Sistema, poi consenti Voice.",
  "system.openAtLoginUnavailable": "Le build di sviluppo non possono aprirsi al login.",
  "system.openAtLoginFailed": "Impossibile modificare l'apertura al login.",
  "system.audio": "Audio",
  "system.lowerAudio": "Abbassa l'audio durante la dettatura",
  "system.lowerAudioDetail":
    "Abbassa il volume dei dispositivi di uscita supportati durante la registrazione, poi lo ripristina.",
  "system.reduceVolumeBy": "Riduzione del volume",
  "system.reduceVolumeByDetail":
    "100% disattiva l'audio. Le uscite senza controllo del volume vengono silenziate.",
  "system.percentReadout": "{percent}%",
  "system.percentValueText": "{percent} percento",
  "system.appearance": "Aspetto",
  "system.theme": "Tema",
  "system.themeDetail": "Segui il Mac, o scegli chiaro o scuro.",
  "system.themeSystem": "Sistema",
  "system.themeLight": "Chiaro",
  "system.themeDark": "Scuro",
  "system.showInDock": "Mostra nel Dock",
  "system.showInDockDetail":
    "Se disattivato, Voice non appare nel Dock né con Cmd-Tab. Aprilo dalla barra dei menu.",
  "system.alwaysShowPill": "Mostra sempre la Flow Bar",
  "system.alwaysShowPillDetail": "Se disattivato, la Flow Bar appare solo mentre detti.",
  "system.motion": "Movimento",
  "system.pageAnimations": "Animazioni delle pagine",
  "system.pageAnimationsDetail":
    "Imposta la velocità con cui si muovono le pagine e la barra laterale.",
  "system.millisecondsReadout": "{ms} ms",
  "system.pageAnimationDuration": "Durata dell'animazione delle pagine",
  "system.millisecondsValueText": {
    one: "{ms} millisecondo",
    many: "{ms} di millisecondi",
    other: "{ms} millisecondi",
  },
  "system.reducedMotionHint":
    "“Riduci movimento” è attivo nelle impostazioni di sistema, quindi le pagine cambiano senza animazione.",
  "system.replayPageAnimationPreview": "Riproduci di nuovo l'anteprima dell'animazione",
} as const satisfies Messages<typeof source>;
