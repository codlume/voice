import type { Messages } from "../catalog.ts";
import type { meetingSummary as source } from "../en/meeting-summary.ts";

export const meetingSummary = {
  meetingsSummaryDecisions: "Entscheidungen",
  meetingsSummaryActionItems: "Aufgaben",
  meetingsSummaryOpenQuestions: "Offene Fragen",
  meetingsSummaryTopics: "Themen",
  meetingsSummaryUnassigned: "Nicht zugewiesen",
  meetingsSummaryNothingFound:
    "Es wurden keine Entscheidungen, Aufgaben oder offenen Fragen gefunden.",
  meetingsSummaryPartial: "Ein Teil des Meetings konnte nicht zusammengefasst werden.",
  meetingsSummaryShowInTranscript: "{time} im Transkript zeigen",
} as const satisfies Messages<typeof source>;
