import type { Messages } from "../../catalog.ts";
import type { people as source } from "../../settings/people.ts";

export const people = {
  "people.section": "Mensen die je een naam gaf",
  "people.voiceNotRemembered": "Stem niet onthouden",
  "people.voiceNoSamples": "Stem onthouden, nog geen stemafdrukken",
  "people.voiceSamples": {
    one: "Stem onthouden, {count} stemafdruk",
    other: "Stem onthouden, {count} stemafdrukken",
  },
  "people.recognizeOffTitle": "Herken stemmen staat uit",
  "people.recognizeOffDetail":
    "Stemmen worden pas onthouden en herkend als je Herken stemmen aanzet in de vergaderinstellingen.",
  "people.meetingSettingsButton": "Vergaderinstellingen…",
  "people.emptyTitle": "Nog niemand",
  "people.emptyDescription": "Mensen die je in een vergadering een naam geeft, verschijnen hier.",
  "people.readFailed": "Kan de mensen die je een naam gaf niet lezen.",
  "people.retry": "Probeer opnieuw",
  "people.changeFailed": "Kan deze persoon niet wijzigen.",
  "people.rename": "Wijzig naam",
  "people.nameLabel": "Naam",
  "people.save": "Bewaar",
  "people.cancel": "Annuleer",
  "people.rememberButton": "Onthoud stem…",
  "people.rememberTitle": "Stem van {name} onthouden?",
  "people.rememberDescription":
    "Elke keer dat je {name} in een vergadering een naam geeft, bewaart Voice een stemafdruk: een paar getallen die beschrijven hoe die persoon klinkt, zodat latere vergaderingen die persoon kunnen benoemen. Voice bewaart er maximaal 8, alleen op deze Mac.",
  "people.rememberConsent": "{name} gaf toestemming om de stem te onthouden",
  "people.rememberConfirm": "Onthoud stem",
  "people.forgetButton": "Vergeet stem…",
  "people.forgetTitle": "Stem van {name} vergeten?",
  "people.forgetDescription":
    "Alle stemafdrukken van {name} worden verwijderd en latere vergaderingen herkennen die persoon niet meer aan de stem. De naam blijft. Dit kan niet ongedaan worden gemaakt.",
  "people.forgetConfirm": "Vergeet stem",
  "people.deleteButton": "Verwijder…",
  "people.deleteTitle": "{name} verwijderen?",
  "people.deleteDescription":
    "{name} en alle stemafdrukken worden van deze Mac verwijderd. Namen in eerdere vergaderingen blijven. Dit kan niet ongedaan worden gemaakt.",
  "people.deleteConfirm": "Verwijder",
} as const satisfies Messages<typeof source>;
