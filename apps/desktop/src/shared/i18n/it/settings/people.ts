import type { Messages } from "../../catalog.ts";
import type { people as source } from "../../settings/people.ts";

export const people = {
  "people.section": "Persone a cui hai dato un nome",
  "people.voiceNotRemembered": "Voce non ricordata",
  "people.voiceNoSamples": "Voce ricordata, ancora nessuna impronta vocale",
  "people.voiceSamples": {
    one: "Voce ricordata, {count} impronta vocale",
    many: "Voce ricordata, {count} di impronte vocali",
    other: "Voce ricordata, {count} impronte vocali",
  },
  "people.recognizeOffTitle": "Riconosci le voci è disattivato",
  "people.recognizeOffDetail":
    "Le voci non vengono ricordate né riconosciute finché non attivi Riconosci le voci nelle impostazioni delle riunioni.",
  "people.meetingSettingsButton": "Impostazioni riunioni…",
  "people.emptyTitle": "Ancora nessuno",
  "people.emptyDescription": "Qui compaiono le persone a cui dai un nome in una riunione.",
  "people.readFailed": "Impossibile leggere le persone a cui hai dato un nome.",
  "people.retry": "Riprova",
  "people.changeFailed": "Impossibile modificare questa persona.",
  "people.rename": "Rinomina",
  "people.nameLabel": "Nome",
  "people.save": "Salva",
  "people.cancel": "Annulla",
  "people.rememberButton": "Ricorda la voce…",
  "people.rememberTitle": "Ricordare la voce di {name}?",
  "people.rememberDescription":
    "Ogni volta che indichi {name} in una riunione, Voice conserva un'impronta vocale, pochi numeri che descrivono come suona la sua voce, così le riunioni successive possono riconoscerla. Ne conserva al massimo 8, solo su questo Mac.",
  "people.rememberConsent": "{name} ha acconsentito a far ricordare la propria voce",
  "people.rememberConfirm": "Ricorda la voce",
  "people.forgetButton": "Dimentica la voce…",
  "people.forgetTitle": "Dimenticare la voce di {name}?",
  "people.forgetDescription":
    "Tutte le impronte vocali di {name} vengono eliminate e le riunioni successive non la riconoscono più dalla voce. Il nome resta. Questa azione non può essere annullata.",
  "people.forgetConfirm": "Dimentica la voce",
  "people.deleteButton": "Elimina…",
  "people.deleteTitle": "Eliminare {name}?",
  "people.deleteDescription":
    "{name} e le sue impronte vocali vengono eliminati da questo Mac. I nomi nelle riunioni passate restano. Questa azione non può essere annullata.",
  "people.deleteConfirm": "Elimina",
} as const satisfies Messages<typeof source>;
