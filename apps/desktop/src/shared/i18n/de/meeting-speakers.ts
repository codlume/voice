import type { Messages } from "../catalog.ts";
import type { meetingSpeakers as source } from "../en/meeting-speakers.ts";

export const meetingSpeakers = {
  meetingsSpeakerSuggestion: "{name}?",
  meetingsSpeakerAccept: "Übernehmen",
  meetingsSpeakerReject: "Nicht {name}",
  meetingsSpeakerAuto: "auto",
  meetingsSpeakerAutoHint: "Automatisch benannt",
  meetingsSpeakerUndo: "Rückgängig",
  meetingsSpeakerRename: "{name} umbenennen",
  meetingsSpeakerWho: "Wer ist {speaker}?",
  meetingsSpeakerSave: "Speichern",
  meetingsSpeakerChoices: "Namen aus diesem Meeting",
  meetingSpeakerNameSaveFailed:
    "Der Name dieses Sprechers konnte nicht gespeichert werden. Versuche es erneut.",
} as const satisfies Messages<typeof source>;
