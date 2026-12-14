import type { Messages } from "../catalog.ts";
import type { meetingSummary as source } from "../en/meeting-summary.ts";

export const meetingSummary = {
  meetingsSummaryDecisions: "Decyzje",
  meetingsSummaryActionItems: "Zadania",
  meetingsSummaryOpenQuestions: "Otwarte pytania",
  meetingsSummaryTopics: "Tematy",
  meetingsSummaryUnassigned: "Nieprzypisane",
  meetingsSummaryNothingFound: "Nie znaleziono decyzji, zadań ani otwartych pytań.",
  meetingsSummaryPartial: "Części spotkania nie udało się podsumować.",
  meetingsSummaryShowInTranscript: "Pokaż {time} w transkrypcji",
} as const satisfies Messages<typeof source>;
