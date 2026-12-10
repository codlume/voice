import type { Messages } from "../catalog.ts";
import type { meetingSpeakers as source } from "../en/meeting-speakers.ts";

export const meetingSpeakers = {
  meetingsSpeakerSuggestion: "{name}?",
  meetingsSpeakerAccept: "Accepter",
  meetingsSpeakerReject: "Ce n’est pas {name}",
  meetingsSpeakerAuto: "auto",
  meetingsSpeakerAutoHint: "Nommé automatiquement",
  meetingsSpeakerUndo: "Annuler",
  meetingsSpeakerRename: "Renommer {name}",
  meetingsSpeakerWho: "Qui est {speaker} ?",
  meetingsSpeakerSave: "Enregistrer",
  meetingsSpeakerChoices: "Noms de cette réunion",
  meetingSpeakerNameSaveFailed: "Impossible d’enregistrer le nom de cet intervenant. Réessayez.",
} as const satisfies Messages<typeof source>;
