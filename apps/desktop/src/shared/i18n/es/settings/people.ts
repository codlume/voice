import type { Messages } from "../../catalog.ts";
import type { people as source } from "../../settings/people.ts";

export const people = {
  "people.section": "Personas que has nombrado",
  "people.voiceNotRemembered": "Voz no recordada",
  "people.voiceNoSamples": "Voz recordada, aún sin huellas de voz",
  "people.voiceSamples": {
    one: "Voz recordada, {count} huella de voz",
    many: "Voz recordada, {count} de huellas de voz",
    other: "Voz recordada, {count} huellas de voz",
  },
  "people.recognizeOffTitle": "Reconocer voces está desactivado",
  "people.recognizeOffDetail":
    "Las voces no se recuerdan ni se reconocen hasta que actives Reconocer voces en Ajustes de reuniones.",
  "people.meetingSettingsButton": "Ajustes de reuniones…",
  "people.emptyTitle": "Nadie todavía",
  "people.emptyDescription": "Las personas que nombres en una reunión aparecen aquí.",
  "people.readFailed": "No se pudieron leer las personas que has nombrado.",
  "people.retry": "Reintentar",
  "people.changeFailed": "No se pudo cambiar esta persona.",
  "people.rename": "Cambiar nombre",
  "people.nameLabel": "Nombre",
  "people.save": "Guardar",
  "people.cancel": "Cancelar",
  "people.rememberButton": "Recordar voz…",
  "people.rememberTitle": "¿Recordar la voz de {name}?",
  "people.rememberDescription":
    "Cada vez que nombras a {name} en una reunión, Voice guarda una huella de voz, unos pocos números que describen cómo suena, para que las reuniones posteriores puedan nombrarle. Guarda hasta 8, solo en este Mac.",
  "people.rememberConsent": "{name} aceptó que se recuerde su voz",
  "people.rememberConfirm": "Recordar voz",
  "people.forgetButton": "Olvidar voz…",
  "people.forgetTitle": "¿Olvidar la voz de {name}?",
  "people.forgetDescription":
    "Se eliminan todas las huellas de voz de {name} y las reuniones posteriores dejan de nombrarle por su voz. Su nombre se mantiene. No se puede deshacer.",
  "people.forgetConfirm": "Olvidar voz",
  "people.deleteButton": "Eliminar…",
  "people.deleteTitle": "¿Eliminar a {name}?",
  "people.deleteDescription":
    "{name} y sus huellas de voz se eliminan de este Mac. Los nombres en reuniones anteriores se mantienen. No se puede deshacer.",
  "people.deleteConfirm": "Eliminar",
} as const satisfies Messages<typeof source>;
