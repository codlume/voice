import type { Messages } from "../../catalog.ts";
import type { people as source } from "../../settings/people.ts";

export const people = {
  "people.section": "Personnes que vous avez nommées",
  "people.voiceNotRemembered": "Voix non mémorisée",
  "people.voiceNoSamples": "Voix mémorisée, aucune empreinte vocale pour l’instant",
  "people.voiceSamples": {
    one: "Voix mémorisée, {count} empreinte vocale",
    many: "Voix mémorisée, {count} d’empreintes vocales",
    other: "Voix mémorisée, {count} empreintes vocales",
  },
  "people.recognizeOffTitle": "Reconnaître les voix est désactivé",
  "people.recognizeOffDetail":
    "Les voix ne sont ni mémorisées ni reconnues tant que vous n’activez pas Reconnaître les voix dans les réglages des réunions.",
  "people.meetingSettingsButton": "Réglages des réunions…",
  "people.emptyTitle": "Personne pour l’instant",
  "people.emptyDescription": "Les personnes que vous nommez dans une réunion apparaissent ici.",
  "people.readFailed": "Impossible de lire les personnes que vous avez nommées.",
  "people.retry": "Réessayer",
  "people.changeFailed": "Impossible de modifier cette personne.",
  "people.rename": "Renommer",
  "people.nameLabel": "Nom",
  "people.save": "Enregistrer",
  "people.cancel": "Annuler",
  "people.rememberButton": "Mémoriser la voix…",
  "people.rememberTitle": "Mémoriser la voix de {name} ?",
  "people.rememberDescription":
    "Chaque fois que vous nommez {name} dans une réunion, Voice conserve une empreinte vocale, quelques nombres qui décrivent sa voix, pour que les réunions suivantes puissent la nommer. Voice en garde 8 au maximum, uniquement sur ce Mac.",
  "people.rememberConsent": "{name} a accepté que sa voix soit mémorisée",
  "people.rememberConfirm": "Mémoriser la voix",
  "people.forgetButton": "Oublier la voix…",
  "people.forgetTitle": "Oublier la voix de {name} ?",
  "people.forgetDescription":
    "Toutes les empreintes vocales de {name} sont supprimées, et les réunions suivantes ne la nomment plus d’après sa voix. Son nom reste. Cette action est irréversible.",
  "people.forgetConfirm": "Oublier la voix",
  "people.deleteButton": "Supprimer…",
  "people.deleteTitle": "Supprimer {name} ?",
  "people.deleteDescription":
    "{name} et ses empreintes vocales sont supprimés de ce Mac. Les noms dans les réunions passées restent. Cette action est irréversible.",
  "people.deleteConfirm": "Supprimer",
} as const satisfies Messages<typeof source>;
