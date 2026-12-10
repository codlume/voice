import type { Messages } from "../catalog.ts";
import type { meetingSpeakers as source } from "../en/meeting-speakers.ts";

export const meetingSpeakers = {
  meetingsSpeakerSuggestion: "{name}?",
  meetingsSpeakerAccept: "Aceitar",
  meetingsSpeakerReject: "Não é {name}",
  meetingsSpeakerAuto: "auto",
  meetingsSpeakerAutoHint: "Nomeado automaticamente",
  meetingsSpeakerUndo: "Desfazer",
  meetingsSpeakerRename: "Renomear {name}",
  meetingsSpeakerWho: "Quem é {speaker}?",
  meetingsSpeakerSave: "Salvar",
  meetingsSpeakerChoices: "Nomes desta reunião",
  meetingSpeakerNameSaveFailed: "Não foi possível salvar o nome deste falante. Tente novamente.",
} as const satisfies Messages<typeof source>;
