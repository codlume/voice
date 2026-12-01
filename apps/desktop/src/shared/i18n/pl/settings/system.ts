import type { Messages } from "../../catalog.ts";
import type { system as source } from "../../settings/system.ts";

export const system = {
  "system.startup": "Uruchamianie",
  "system.openAtLogin": "Otwieraj podczas logowania",
  "system.openAtLoginDetail":
    "Uruchamia Voice po zalogowaniu się na Macu, aby dyktowanie było od razu gotowe.",
  "system.openAtLoginNeedsApproval":
    "macOS wymaga zgody. Włącz tę opcję, aby otworzyć „Rzeczy i rozszerzenia otwierane podczas logowania” w Ustawieniach systemowych, a następnie zezwól aplikacji Voice.",
  "system.openAtLoginUnavailable": "Wersje deweloperskie nie mogą otwierać się podczas logowania.",
  "system.openAtLoginFailed": "Nie udało się zmienić otwierania podczas logowania.",
  "system.audio": "Dźwięk",
  "system.lowerAudio": "Ściszaj dźwięk podczas dyktowania",
  "system.lowerAudioDetail":
    "Ścisza obsługiwane urządzenia wyjściowe podczas nagrywania, a potem przywraca ich głośność.",
  "system.reduceVolumeBy": "Zmniejszaj głośność o",
  "system.reduceVolumeByDetail":
    "100% wycisza dźwięk. Wyjścia bez regulacji głośności są wyciszane.",
  "system.percentReadout": "{percent}%",
  "system.percentValueText": "{percent} procent",
  "system.appearance": "Wygląd",
  "system.theme": "Motyw",
  "system.themeDetail": "Dopasuj do ustawień Maca albo wybierz jasny lub ciemny.",
  "system.themeSystem": "Systemowy",
  "system.themeLight": "Jasny",
  "system.themeDark": "Ciemny",
  "system.showInDock": "Pokazuj w Docku",
  "system.showInDockDetail":
    "Gdy ta opcja jest wyłączona, Voice nie pojawia się w Docku ani w Cmd-Tab. Otwórz aplikację z paska menu.",
  "system.alwaysShowPill": "Zawsze pokazuj Flow Bar",
  "system.alwaysShowPillDetail":
    "Gdy ta opcja jest wyłączona, Flow Bar pojawia się tylko podczas dyktowania.",
  "system.motion": "Ruch",
  "system.pageAnimations": "Animacje stron",
  "system.pageAnimationsDetail": "Ustaw, jak szybko poruszają się strony i pasek boczny.",
  "system.millisecondsReadout": "{ms} ms",
  "system.pageAnimationDuration": "Czas trwania animacji stron",
  "system.millisecondsValueText": {
    one: "{ms} milisekunda",
    few: "{ms} milisekundy",
    many: "{ms} milisekund",
    other: "{ms} milisekundy",
  },
  "system.reducedMotionHint":
    "W ustawieniach systemowych włączona jest opcja „Redukuj ruch”, więc strony zmieniają się bez animacji.",
  "system.replayPageAnimationPreview": "Odtwórz ponownie podgląd animacji strony",
} as const satisfies Messages<typeof source>;
