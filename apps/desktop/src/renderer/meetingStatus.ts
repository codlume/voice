import type { SignInRequired } from "../shared/api.ts";
import { t, type MessageKey } from "../shared/i18n/catalog.ts";
import { clock } from "../shared/meeting-markdown.ts";
import {
  recordedMs,
  type Meeting,
  type MeetingCommandResult,
  type MeetingPrompt,
  type MeetingStatus,
} from "../shared/meetings.ts";

export type RecordingCommand = "pause" | "resume" | "stop";
export type PromptCommand = RecordingCommand | "keep" | "discard" | "dismiss" | "viewSummary";

type StatusView = {
  tone: "recording" | "paused" | "busy" | "done";
  label: string;
  controls: readonly RecordingCommand[];
};

const statusViews = {
  starting: { tone: "busy", label: "meetingsStatusStarting", controls: ["stop"] },
  recording: { tone: "recording", label: "meetingsStatusRecording", controls: ["pause", "stop"] },
  paused: { tone: "paused", label: "meetingsStatusPaused", controls: ["resume", "stop"] },
  finishing: { tone: "busy", label: "meetingsStatusWrappingUp", controls: [] },
  confirmingShort: { tone: "busy", label: "meetingsStatusShortRecording", controls: [] },
  transcribing: { tone: "busy", label: "meetingsStatusTranscribing", controls: [] },
  summarizing: { tone: "done", label: "meetingsStatusWritingSummary", controls: ["resume"] },
  ready: { tone: "done", label: "meetingsStatusSaved", controls: ["resume"] },
} as const satisfies Record<MeetingStatus["kind"], StatusView & { label: MessageKey }>;

export const statusView = (status: Pick<MeetingStatus, "kind">, locale?: string): StatusView => {
  const view = statusViews[status.kind];
  return { ...view, label: t(locale, view.label) };
};

export const statusLabel = (meeting: Meeting, locale?: string): string | null =>
  meeting.status.kind === "ready" ? null : t(locale, statusViews[meeting.status.kind].label);

export const statusClock = (meeting: Meeting, now: number) => clock(recordedMs(meeting, now));

export const clockTicks = (status: Pick<MeetingStatus, "kind">, prompt: MeetingPrompt | null) =>
  status.kind === "recording" || prompt?.kind === "maxLengthSoon";

const MINUTE_MS = 60_000;

export const minutesLeft = (endsAt: number, now: number) =>
  Math.max(1, Math.ceil((endsAt - now) / MINUTE_MS));

export function commandRefusal(
  result: MeetingCommandResult | SignInRequired,
  locale: string | undefined,
): string | null {
  switch (result.kind) {
    case "ok":
      return null;
    case "refused":
      return result.message;
    case "signInRequired":
      return t(locale, "flowBarSignInRequired");
  }
}

export const promptTitles = {
  startedByMistake: "meetingsStartedByMistakeTitle",
  silence: "meetingsSilenceTitle",
  maxLengthSoon: "meetingsMaxLengthSoonTitle",
  summaryReady: "meetingsSummaryReadyTitle",
} as const satisfies Record<Exclude<MeetingPrompt["kind"], "notice">, MessageKey>;

type PromptAction = { label: string; command: PromptCommand; primary: boolean };
type PromptView = { title: string | null; body: string; actions: readonly PromptAction[] };

export function promptView(prompt: MeetingPrompt, now: number, locale?: string): PromptView {
  switch (prompt.kind) {
    case "startedByMistake":
      return {
        title: t(locale, promptTitles.startedByMistake),
        body: t(locale, "meetingsStartedByMistakeBody"),
        actions: [
          { label: t(locale, "meetingsDiscard"), command: "discard", primary: false },
          { label: t(locale, "meetingsKeep"), command: "keep", primary: true },
        ],
      };
    case "silence":
      return {
        title: t(locale, promptTitles.silence),
        body: t(locale, "meetingsSilenceBody"),
        actions: [
          { label: t(locale, "meetingsStop"), command: "stop", primary: false },
          { label: t(locale, "meetingsKeepRecording"), command: "dismiss", primary: true },
        ],
      };
    case "maxLengthSoon":
      return {
        title: t(locale, promptTitles.maxLengthSoon),
        body: t(locale, "meetingsMaxLengthSoonBody", { minutes: minutesLeft(prompt.endsAt, now) }),
        actions: [
          { label: t(locale, "meetingsEndRecording"), command: "stop", primary: false },
          { label: t(locale, "meetingsDismiss"), command: "dismiss", primary: true },
        ],
      };
    case "summaryReady":
      return {
        title: t(locale, promptTitles.summaryReady),
        body: t(locale, "meetingsSummaryReadyBody"),
        actions: [
          { label: t(locale, "meetingsDismiss"), command: "dismiss", primary: false },
          { label: t(locale, "meetingsViewSummary"), command: "viewSummary", primary: true },
        ],
      };
    case "notice":
      return {
        title: null,
        body: prompt.text,
        actions: [{ label: t(locale, "meetingsDismiss"), command: "dismiss", primary: false }],
      };
  }
}
