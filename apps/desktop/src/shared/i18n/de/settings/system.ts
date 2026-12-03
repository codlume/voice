import type { Messages } from "../../catalog.ts";
import type { system as source } from "../../settings/system.ts";

export const system = {
  "system.startup": "Systemstart",
  "system.openAtLogin": "Bei der Anmeldung öffnen",
  "system.openAtLoginDetail":
    "Startet Voice, wenn du dich an deinem Mac anmeldest, damit das Diktieren sofort bereit ist.",
  "system.openAtLoginNeedsApproval":
    "macOS braucht deine Zustimmung. Schalte dies ein, um „Anmeldeobjekte“ in den Systemeinstellungen zu öffnen, und erlaube dann Voice.",
  "system.openAtLoginUnavailable":
    "Entwicklungs-Builds können nicht bei der Anmeldung geöffnet werden.",
  "system.openAtLoginFailed": "„Bei der Anmeldung öffnen“ konnte nicht geändert werden.",
  "system.audio": "Ton",
  "system.lowerAudio": "Ton beim Diktieren leiser stellen",
  "system.lowerAudioDetail":
    "Stellt unterstützte Ausgabegeräte während der Aufnahme leiser und danach wieder auf ihre Lautstärke zurück.",
  "system.reduceVolumeBy": "Lautstärke senken um",
  "system.reduceVolumeByDetail":
    "100 % schaltet stumm. Ausgänge ohne Lautstärkeregelung werden stummgeschaltet.",
  "system.percentReadout": "{percent} %",
  "system.percentValueText": "{percent} Prozent",
  "system.appearance": "Erscheinungsbild",
  "system.theme": "Design",
  "system.themeDetail": "Wie dein Mac, oder wähle hell oder dunkel.",
  "system.themeSystem": "Automatisch",
  "system.themeLight": "Hell",
  "system.themeDark": "Dunkel",
  "system.showInDock": "Im Dock anzeigen",
  "system.showInDockDetail":
    "Wenn deaktiviert, erscheint Voice weder im Dock noch bei ⌘-Tab. Öffne es über die Menüleiste.",
  "system.alwaysShowPill": "Flow Bar immer anzeigen",
  "system.alwaysShowPillDetail":
    "Wenn deaktiviert, erscheint die Flow Bar nur, während du diktierst.",
  "system.motion": "Bewegung",
  "system.pageAnimations": "Seitenanimationen",
  "system.pageAnimationsDetail": "Lege fest, wie schnell sich Seiten und die Seitenleiste bewegen.",
  "system.millisecondsReadout": "{ms} ms",
  "system.pageAnimationDuration": "Dauer der Seitenanimation",
  "system.millisecondsValueText": { one: "{ms} Millisekunde", other: "{ms} Millisekunden" },
  "system.reducedMotionHint":
    "„Bewegung reduzieren“ ist in deinen Systemeinstellungen aktiviert, daher wechseln Seiten ohne Animation.",
  "system.replayPageAnimationPreview": "Vorschau der Seitenanimation erneut abspielen",
} as const satisfies Messages<typeof source>;
