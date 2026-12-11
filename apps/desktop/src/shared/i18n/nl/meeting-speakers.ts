import type { Messages } from "../catalog.ts";
import type { meetingSpeakers as source } from "../en/meeting-speakers.ts";

export const meetingSpeakers = {
  meetingsSpeakerSuggestion: "{name}?",
  meetingsSpeakerAccept: "Accepteer",
  meetingsSpeakerReject: "Niet {name}",
  meetingsSpeakerAuto: "auto",
  meetingsSpeakerAutoHint: "Automatisch benoemd",
  meetingsSpeakerUndo: "Ongedaan maken",
  meetingsSpeakerRename: "Naam van {name} wijzigen",
  meetingsSpeakerWho: "Wie is {speaker}?",
  meetingsSpeakerSave: "Bewaar",
  meetingsSpeakerChoices: "Bekende namen",
  meetingSpeakerNameSaveFailed: "Kan de naam van deze spreker niet bewaren. Probeer het opnieuw.",
} as const satisfies Messages<typeof source>;
