import type { Messages } from "../catalog.ts";
import type { meetingSummary as source } from "../en/meeting-summary.ts";

export const meetingSummary = {
  meetingsSummaryDecisions: "Decisões",
  meetingsSummaryActionItems: "Tarefas",
  meetingsSummaryOpenQuestions: "Perguntas em aberto",
  meetingsSummaryTopics: "Tópicos",
  meetingsSummaryUnassigned: "Sem responsável",
  meetingsSummaryNothingFound: "Não foram encontradas decisões, tarefas nem perguntas em aberto.",
  meetingsSummaryPartial: "Não foi possível resumir parte da reunião.",
  meetingsSummaryShowInTranscript: "Mostrar {time} na transcrição",
} as const satisfies Messages<typeof source>;
