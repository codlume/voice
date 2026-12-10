import type { Messages } from "../catalog.ts";
import type { meetingSpeakers as source } from "../en/meeting-speakers.ts";

export const meetingSpeakers = {
  meetingsSpeakerSuggestion: "{name}?",
  meetingsSpeakerAccept: "Potwierdź",
  meetingsSpeakerReject: "To nie {name}",
  meetingsSpeakerAuto: "auto",
  meetingsSpeakerAutoHint: "Imię nadane automatycznie",
  meetingsSpeakerUndo: "Cofnij",
  meetingsSpeakerRename: "Zmień imię: {name}",
  meetingsSpeakerWho: "Kim jest {speaker}?",
  meetingsSpeakerSave: "Zapisz",
  meetingsSpeakerChoices: "Imiona z tego spotkania",
  meetingSpeakerNameSaveFailed: "Nie udało się zapisać imienia mówcy. Spróbuj ponownie.",
} as const satisfies Messages<typeof source>;
