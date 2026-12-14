import type { Messages } from "../catalog.ts";
import type { meetingSummary as source } from "../en/meeting-summary.ts";

export const meetingSummary = {
  meetingsSummaryDecisions: "Besluiten",
  meetingsSummaryActionItems: "Actiepunten",
  meetingsSummaryOpenQuestions: "Open vragen",
  meetingsSummaryTopics: "Onderwerpen",
  meetingsSummaryUnassigned: "Niet toegewezen",
  meetingsSummaryNothingFound: "Er zijn geen besluiten, taken of open vragen gevonden.",
  meetingsSummaryPartial: "Een deel van de vergadering kon niet worden samengevat.",
  meetingsSummaryShowInTranscript: "{time} in de transcriptie tonen",
} as const satisfies Messages<typeof source>;
