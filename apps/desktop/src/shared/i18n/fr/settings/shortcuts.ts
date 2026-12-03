import type { Messages } from "../../catalog.ts";
import type { shortcuts as source } from "../../settings/shortcuts.ts";

export const shortcuts = {
  "shortcuts.dictationSection": "Dictée",
  "shortcuts.holdToTalkTitle": "Maintenir pour parler",
  "shortcuts.holdToTalkDetail": "Maintenez la touche enfoncée pendant que vous parlez.",
  "shortcuts.toggleDictationTitle": "Activer/désactiver la dictée",
  "shortcuts.toggleDictationDetail":
    "Appuyez une fois pour démarrer, puis à nouveau pour arrêter et insérer.",
  "shortcuts.toggleOff": "Désactivé",
  "shortcuts.cancelDictationTitle": "Annuler la dictée",
  "shortcuts.cancelDictationDetail":
    "Appuyez pendant la dictée ou la transcription pour arrêter sans insérer.",
  "shortcuts.meetingsSection": "Réunions",
  "shortcuts.meetingHint":
    "Appuyez dans n’importe quelle app pour démarrer une réunion, puis à nouveau pour l’arrêter.",
  "shortcuts.transformsSection": "Transformations",
  "shortcuts.openTransforms": "Ouvrir Transformations",
  "shortcuts.voiceWindowSection": "Fenêtre de Voice",
  "shortcuts.toggleSidebarTitle": "Afficher/masquer la barre latérale",
  "shortcuts.openSettingsTitle": "Ouvrir les réglages",
  "shortcuts.closeSettingsTitle": "Fermer les réglages",
  "shortcuts.closeSettingsDetail": "Ou ⌘, à nouveau.",
  "shortcuts.searchHistoryTitle": "Rechercher dans l’historique",
  "shortcuts.searchHistoryDetail": "Sur l’Accueil.",
  "shortcuts.goToSidebarItemTitle": "Aller à un élément de la barre latérale",
  "shortcuts.goToSidebarItemDetail":
    "Accédez à un élément de la barre latérale, ou des réglages lorsqu’ils sont ouverts, de haut en bas.",
  "shortcuts.zoomInTitle": "Zoom avant",
  "shortcuts.zoomOutTitle": "Zoom arrière",
  "shortcuts.actualSizeTitle": "Taille réelle",
  "shortcuts.pickerLabel": "Raccourci",
  "shortcuts.pickerRecordingPlaceholder": "Saisissez un raccourci",
  "shortcuts.pickerEmpty": "Aucun",
  "shortcuts.pickerRemove": "Supprimer",
  "shortcuts.pickerRecordingHint":
    "Maintenez Contrôle, Option ou Commande et appuyez sur une touche. Supprimer efface le raccourci. Échap arrête l’enregistrement.",
  "shortcuts.pickerIdleHint": "Cliquez pour enregistrer un raccourci.",
  "shortcuts.rightOption": "Option droite",
  "shortcuts.rightCommand": "Commande droite",
  "shortcuts.keySpace": "Espace",
  "shortcuts.keyNumbered": "Touche {keycode}",
  "shortcuts.meetingShortcutTitle": "Démarrer ou arrêter une réunion",
  "shortcuts.keyUnsupported": "Cette touche ne peut pas faire partie d’un raccourci.",
  "shortcuts.needsModifier": "Maintenez Contrôle, Option ou Commande avec la touche.",
  "shortcuts.systemShortcut": "{shortcut} est un raccourci système. Choisissez-en un autre.",
  "shortcuts.alreadyUsed": "{name} utilise déjà {shortcut}.",
  "shortcuts.rightOptionDictates":
    "Option droite démarre la dictée. Ce raccourci fonctionne avec la touche Option gauche.",
  "shortcuts.rightCommandDictates":
    "Commande droite démarre la dictée. Ce raccourci fonctionne avec la touche Commande gauche.",
  "shortcuts.optionReplacesCharacter":
    "Les raccourcis avec Option remplacent le caractère que cette combinaison saisit dans les autres apps.",
  "shortcuts.optionTypesCharacter":
    "{shortcut} saisit {character} avec votre disposition de clavier. Ce raccourci le remplace dans les autres apps.",
  "shortcuts.rightOptionNote":
    "Option droite avec une lettre saisit des caractères de votre disposition de clavier. Chacun d’eux démarre et annule la dictée. Saisissez-les avec la touche Option gauche.",
  "shortcuts.rightOptionNoteExamples":
    "Option droite avec une lettre saisit des caractères de votre disposition de clavier, comme {examples}. Chacun d’eux démarre et annule la dictée. Saisissez-les avec la touche Option gauche.",
  "shortcuts.listAnd": "{items} et {last}",
} as const satisfies Messages<typeof source>;
