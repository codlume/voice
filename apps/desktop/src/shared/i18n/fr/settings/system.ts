import type { Messages } from "../../catalog.ts";
import type { system as source } from "../../settings/system.ts";

export const system = {
  "system.startup": "Démarrage",
  "system.openAtLogin": "Ouvrir à la connexion",
  "system.openAtLoginDetail":
    "Lance Voice lorsque vous ouvrez une session sur votre Mac, pour que la dictée soit prête immédiatement.",
  "system.openAtLoginNeedsApproval":
    "macOS a besoin de votre accord. Activez cette option pour ouvrir « Ouverture » dans Réglages Système, puis autorisez Voice.",
  "system.openAtLoginUnavailable":
    "Les versions de développement ne peuvent pas s’ouvrir à la connexion.",
  "system.openAtLoginFailed": "Impossible de modifier l’ouverture à la connexion.",
  "system.audio": "Son",
  "system.lowerAudio": "Baisser le son pendant la dictée",
  "system.lowerAudioDetail":
    "Baisse le volume des périphériques de sortie compatibles pendant l’enregistrement, puis le rétablit.",
  "system.reduceVolumeBy": "Réduire le volume de",
  "system.reduceVolumeByDetail":
    "100 % coupe le son. Les sorties sans réglage du volume sont coupées.",
  "system.percentReadout": "{percent} %",
  "system.percentValueText": "{percent} pour cent",
  "system.appearance": "Apparence",
  "system.theme": "Thème",
  "system.themeDetail": "Comme sur votre Mac, ou choisissez clair ou sombre.",
  "system.themeSystem": "Système",
  "system.themeLight": "Clair",
  "system.themeDark": "Sombre",
  "system.showInDock": "Afficher dans le Dock",
  "system.showInDockDetail":
    "Si cette option est désactivée, Voice n’apparaît ni dans le Dock ni avec Commande + Tab. Ouvrez-le depuis la barre des menus.",
  "system.alwaysShowPill": "Toujours afficher la Flow Bar",
  "system.alwaysShowPillDetail":
    "Si cette option est désactivée, la Flow Bar n’apparaît que pendant la dictée.",
  "system.motion": "Animations",
  "system.pageAnimations": "Animations des pages",
  "system.pageAnimationsDetail":
    "Définissez la vitesse de déplacement des pages et de la barre latérale.",
  "system.millisecondsReadout": "{ms} ms",
  "system.pageAnimationDuration": "Durée de l’animation des pages",
  "system.millisecondsValueText": {
    one: "{ms} milliseconde",
    many: "{ms} de millisecondes",
    other: "{ms} millisecondes",
  },
  "system.reducedMotionHint":
    "L’option Réduire les animations est activée dans les réglages de votre système : les pages changent donc sans animation.",
  "system.replayPageAnimationPreview": "Rejouer l’aperçu de l’animation des pages",
} as const satisfies Messages<typeof source>;
