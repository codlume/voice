import type { Messages } from "../catalog.ts";
import type { meetingSpeakers as source } from "../en/meeting-speakers.ts";

export const meetingSpeakers = {
  meetingsSpeakerSuggestion: "{name}?",
  meetingsSpeakerAccept: "Accetta",
  meetingsSpeakerReject: "Non è {name}",
  meetingsSpeakerAuto: "auto",
  meetingsSpeakerAutoHint: "Nome assegnato automaticamente",
  meetingsSpeakerUndo: "Annulla",
  meetingsSpeakerRename: "Rinomina {name}",
  meetingsSpeakerWho: "Chi è {speaker}?",
  meetingsSpeakerSave: "Salva",
  meetingsSpeakerChoices: "Nomi da questa riunione",
  meetingSpeakerNameSaveFailed: "Impossibile salvare il nome di questo interlocutore. Riprova.",
} as const satisfies Messages<typeof source>;
