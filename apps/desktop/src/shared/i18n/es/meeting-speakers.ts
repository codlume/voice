import type { Messages } from "../catalog.ts";
import type { meetingSpeakers as source } from "../en/meeting-speakers.ts";

export const meetingSpeakers = {
  meetingsSpeakerSuggestion: "{name}?",
  meetingsSpeakerAccept: "Aceptar",
  meetingsSpeakerReject: "No es {name}",
  meetingsSpeakerAuto: "auto",
  meetingsSpeakerAutoHint: "Nombrado automáticamente",
  meetingsSpeakerUndo: "Deshacer",
  meetingsSpeakerRename: "Cambiar nombre de {name}",
  meetingsSpeakerWho: "¿Quién es {speaker}?",
  meetingsSpeakerSave: "Guardar",
  meetingsSpeakerChoices: "Nombres de esta reunión",
  meetingSpeakerNameSaveFailed:
    "No se pudo guardar el nombre de este interlocutor. Inténtalo de nuevo.",
} as const satisfies Messages<typeof source>;
