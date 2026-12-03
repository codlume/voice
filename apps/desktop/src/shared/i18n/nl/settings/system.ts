import type { Messages } from "../../catalog.ts";
import type { system as source } from "../../settings/system.ts";

export const system = {
  "system.startup": "Opstarten",
  "system.openAtLogin": "Open bij inloggen",
  "system.openAtLoginDetail":
    "Start Voice als je inlogt op je Mac, zodat dicteren meteen klaar is.",
  "system.openAtLoginNeedsApproval":
    "macOS heeft je toestemming nodig. Zet dit aan om Inlogonderdelen in Systeeminstellingen te openen en sta Voice daar toe.",
  "system.openAtLoginUnavailable": "Ontwikkelversies kunnen niet openen bij inloggen.",
  "system.openAtLoginFailed": "Kan Open bij inloggen niet wijzigen.",
  "system.audio": "Geluid",
  "system.lowerAudio": "Zet audio zachter tijdens dicteren",
  "system.lowerAudioDetail":
    "Zet ondersteunde uitvoerapparaten zachter tijdens de opname en herstelt daarna hun volume.",
  "system.reduceVolumeBy": "Verlaag volume met",
  "system.reduceVolumeByDetail": "100% dempt. Uitvoer zonder volumeregeling wordt gedempt.",
  "system.percentReadout": "{percent}%",
  "system.percentValueText": "{percent} procent",
  "system.appearance": "Weergave",
  "system.theme": "Thema",
  "system.themeDetail": "Volg je Mac, of kies licht of donker.",
  "system.themeSystem": "Systeem",
  "system.themeLight": "Licht",
  "system.themeDark": "Donker",
  "system.showInDock": "Toon in Dock",
  "system.showInDockDetail":
    "Als dit uit staat, blijft Voice uit het Dock en Cmd-Tab. Open het via de menubalk.",
  "system.alwaysShowPill": "Toon Flow Bar altijd",
  "system.alwaysShowPillDetail":
    "Als dit uit staat, verschijnt de Flow Bar alleen tijdens het dicteren.",
  "system.motion": "Beweging",
  "system.pageAnimations": "Pagina-animaties",
  "system.pageAnimationsDetail": "Stel in hoe snel pagina’s en de navigatiekolom bewegen.",
  "system.millisecondsReadout": "{ms} ms",
  "system.pageAnimationDuration": "Duur pagina-animatie",
  "system.millisecondsValueText": { one: "{ms} milliseconde", other: "{ms} milliseconden" },
  "system.reducedMotionHint":
    "Verminder beweging staat aan in je systeeminstellingen, dus pagina’s wisselen zonder animatie.",
  "system.replayPageAnimationPreview": "Speel voorvertoning van pagina-animatie opnieuw af",
} as const satisfies Messages<typeof source>;
