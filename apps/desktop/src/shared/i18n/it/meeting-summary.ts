import type { Messages } from "../catalog.ts";
import type { meetingSummary as source } from "../en/meeting-summary.ts";

export const meetingSummary = {
  meetingsSummaryDecisions: "Decisioni",
  meetingsSummaryActionItems: "Attività",
  meetingsSummaryOpenQuestions: "Domande aperte",
  meetingsSummaryTopics: "Argomenti",
  meetingsSummaryUnassigned: "Non assegnate",
  meetingsSummaryNothingFound: "Non sono state trovate decisioni, attività o domande aperte.",
  meetingsSummaryPartial: "Non è stato possibile riassumere una parte della riunione.",
  meetingsSummaryShowInTranscript: "Mostra {time} nella trascrizione",
} as const satisfies Messages<typeof source>;
