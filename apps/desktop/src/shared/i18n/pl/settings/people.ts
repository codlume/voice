import type { Messages } from "../../catalog.ts";
import type { people as source } from "../../settings/people.ts";

export const people = {
  "people.section": "Osoby nazwane w spotkaniach",
  "people.voiceNotRemembered": "Głos niezapamiętany",
  "people.voiceNoSamples": "Głos zapamiętywany, jeszcze bez odcisków głosu",
  "people.voiceSamples": {
    one: "Głos zapamiętany, {count} odcisk głosu",
    few: "Głos zapamiętany, {count} odciski głosu",
    many: "Głos zapamiętany, {count} odcisków głosu",
    other: "Głos zapamiętany, {count} odcisku głosu",
  },
  "people.recognizeOffTitle": "Rozpoznawanie głosów jest wyłączone",
  "people.recognizeOffDetail":
    "Głosy nie są zapamiętywane ani rozpoznawane, dopóki nie włączysz Rozpoznawania głosów w ustawieniach spotkań.",
  "people.meetingSettingsButton": "Ustawienia spotkań…",
  "people.emptyTitle": "Jeszcze nikogo",
  "people.emptyDescription": "Tu pojawią się osoby, którym nadasz imię w spotkaniu.",
  "people.readFailed": "Nie udało się odczytać nazwanych osób.",
  "people.retry": "Spróbuj ponownie",
  "people.changeFailed": "Nie udało się zmienić tej osoby.",
  "people.rename": "Zmień imię",
  "people.nameLabel": "Imię",
  "people.save": "Zapisz",
  "people.cancel": "Anuluj",
  "people.rememberButton": "Zapamiętaj głos…",
  "people.rememberTitle": "Zapamiętać głos osoby {name}?",
  "people.rememberDescription":
    "Za każdym razem, gdy wskażesz osobę {name} w spotkaniu, Voice zapisze odcisk głosu, czyli kilka liczb opisujących, jak brzmi ta osoba, aby kolejne spotkania mogły ją rozpoznać. Zachowuje najwyżej 8, tylko na tym Macu.",
  "people.rememberConsent": "{name} zgadza się na zapamiętanie swojego głosu",
  "people.rememberConfirm": "Zapamiętaj głos",
  "people.forgetButton": "Zapomnij głos…",
  "people.forgetTitle": "Zapomnieć głos osoby {name}?",
  "people.forgetDescription":
    "Wszystkie odciski głosu osoby {name} zostaną usunięte, a kolejne spotkania przestaną rozpoznawać ją po głosie. Imię zostaje. Tej czynności nie można cofnąć.",
  "people.forgetConfirm": "Zapomnij głos",
  "people.deleteButton": "Usuń…",
  "people.deleteTitle": "Usunąć osobę {name}?",
  "people.deleteDescription":
    "Osoba {name} i jej odciski głosu zostaną usunięte z tego Maca. Imiona w poprzednich spotkaniach zostają. Tej czynności nie można cofnąć.",
  "people.deleteConfirm": "Usuń",
} as const satisfies Messages<typeof source>;
