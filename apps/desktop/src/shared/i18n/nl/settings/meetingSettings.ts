import type { Messages } from "../../catalog.ts";
import type { meetingSettings as source } from "../../settings/meetingSettings.ts";

export const meetingSettings = {
  "meetingSettings.title": "Vergaderinstellingen",
  "meetingSettings.close": "Sluit vergaderinstellingen",
  "meetingSettings.saveFailed": "Kan de vergaderinstellingen niet bewaren.",
  "meetingSettings.maxLengthTitle": "Maximale duur",
  "meetingSettings.maxLengthDetail":
    "De opname stopt bij deze duur. Je krijgt 5 minuten van tevoren een waarschuwing.",
  "meetingSettings.silencePromptTitle": "Vraag na 10 minuten stilte",
  "meetingSettings.silencePromptDetail":
    "Vraagt of de vergadering voorbij is als er 10 minuten niemand heeft gesproken.",
  "meetingSettings.openSummaryTitle": "Open samenvatting als die klaar is",
  "meetingSettings.openSummaryDetail":
    "Toont de vergadering hier zodra de samenvatting is geschreven.",
  "meetingSettings.retentionTitle": "Bewaar vergaderingen",
  "meetingSettings.autoFoldersTitle": "Automatische mappen",
  "meetingSettings.autoFoldersDetail":
    "Voegt een vergadering toe aan elke automatische map waarvan het woord in de titel staat.",
  "meetingSettings.speakerNamesTitle": "Namen van sprekers",
  "meetingSettings.nameFromCalendarTitle": "Benoem sprekers vanuit mijn agenda",
  "meetingSettings.nameFromCalendarDetail":
    "Als je een vergadering stopt, leest Voice de gastenlijst van de agenda-afspraak waarin je zat en gebruikt die om sprekers te benoemen. Zet je dit uit, dan leest Voice je agenda niet meer.",
  "meetingSettings.calendarNeedsAccess":
    "Voice heeft toegang tot je agenda's nodig om de gastenlijst te lezen.",
  "meetingSettings.calendarAllow": "Sta toegang toe",
  "meetingSettings.calendarGranted": "Voice leest de gasten van de afspraak die je opneemt.",
  "meetingSettings.calendarDenied":
    "Agendatoegang staat uit voor Voice. Zet het aan in Systeeminstellingen.",
  "meetingSettings.calendarOpenSettings": "Open Systeeminstellingen",
  "meetingSettings.calendarUnavailable":
    "Je organisatie of Schermtijd beheert agendatoegang op deze Mac.",
  "meetingSettings.calendarAccessFailed": "Kan geen toegang tot de agenda vragen.",
  "meetingSettings.peopleDetail":
    "Hernoem de personen die Voice kent, of vergeet hun stem of verwijder ze.",
  "meetingSettings.peopleManage": "Personen beheren",
  "meetingSettings.recognizeVoicesTitle": "Herken stemmen",
  "meetingSettings.recognizeVoicesDetail":
    "Onthoudt de stemmen van mensen die je een naam geeft, zodat latere vergaderingen ze kunnen benoemen. Stemafdrukken blijven op deze Mac en worden vergeten als je dit uitzet.",
  "meetingSettings.shortenTitle": "Vergaderingen {period} bewaren?",
  "meetingSettings.shortenDescription": {
    one: "{count} oudere vergadering wordt verwijderd, met de transcriptie, samenvattingen en je gedachten. Dit kan niet ongedaan worden gemaakt.",
    other:
      "{count} oudere vergaderingen worden verwijderd, met hun transcripties, samenvattingen en je gedachten. Dit kan niet ongedaan worden gemaakt.",
  },
  "meetingSettings.shortenConfirm": "Verwijder oudere",
} as const satisfies Messages<typeof source>;
