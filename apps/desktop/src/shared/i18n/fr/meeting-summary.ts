import type { Messages } from "../catalog.ts";
import type { meetingSummary as source } from "../en/meeting-summary.ts";

export const meetingSummary = {
  meetingsSummaryDecisions: "Décisions",
  meetingsSummaryActionItems: "Actions à mener",
  meetingsSummaryOpenQuestions: "Questions ouvertes",
  meetingsSummaryTopics: "Sujets",
  meetingsSummaryUnassigned: "Non attribuées",
  meetingsSummaryNothingFound: "Aucune décision, tâche ni question ouverte n’a été trouvée.",
  meetingsSummaryPartial: "Une partie de la réunion n’a pas pu être résumée.",
  meetingsSummaryShowInTranscript: "Afficher {time} dans la transcription",
} as const satisfies Messages<typeof source>;
