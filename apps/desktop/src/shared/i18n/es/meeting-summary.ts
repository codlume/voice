import type { Messages } from "../catalog.ts";
import type { meetingSummary as source } from "../en/meeting-summary.ts";

export const meetingSummary = {
  meetingsSummaryDecisions: "Decisiones",
  meetingsSummaryActionItems: "Tareas",
  meetingsSummaryOpenQuestions: "Preguntas abiertas",
  meetingsSummaryTopics: "Temas",
  meetingsSummaryUnassigned: "Sin asignar",
  meetingsSummaryNothingFound: "No se encontraron decisiones, tareas ni preguntas abiertas.",
  meetingsSummaryPartial: "No se pudo resumir una parte de la reunión.",
  meetingsSummaryShowInTranscript: "Mostrar {time} en la transcripción",
} as const satisfies Messages<typeof source>;
