import {
  showsMeeting,
  type InsertFailure,
  type Outcome,
  type PillSnapshot,
  type PillState,
  type TransformOutcome,
} from "../shared/api.ts";
import { t, type MessageKey } from "../shared/i18n/catalog.ts";
import { clock } from "../shared/meeting-markdown.ts";
import type { PillMeeting } from "../shared/meetings.ts";
import { clockTicks, minutesLeft, promptTitles, statusView } from "./meetingStatus.ts";

/** `recording` and `recordingPrompt` are the only looks that say audio is being captured. */
export type MeetingLook = "recording" | "recordingPrompt" | "paused" | "waiting" | "prompt";

export type PillView =
  | { kind: "idle" }
  | { kind: "meeting"; look: MeetingLook; text: string }
  | { kind: "listening" }
  | { kind: "processing"; text: string }
  | { kind: "inserted"; method: Extract<Outcome, { kind: "inserted" }>["method"] }
  | { kind: "allow"; permission: "microphone"; text: string }
  | { kind: "message"; text: string };

const notInsertedText = {
  focusChanged: { copyOff: "flowBarFocusChanged", copyOn: "flowBarFocusChangedCopied" },
  noFocusedField: { copyOff: "flowBarNoTextField", copyOn: "flowBarNoTextFieldCopied" },
  secureInput: { copyOff: "flowBarSecureField", copyOn: "flowBarSecureFieldCopied" },
  selectionChanged: { copyOff: "flowBarTextChanged", copyOn: "flowBarTextChangedCopied" },
  unconfirmed: { copyOff: "flowBarUnconfirmed", copyOn: "flowBarUnconfirmedCopied" },
  failed: { copyOff: "flowBarNotInserted", copyOn: "flowBarNotInsertedCopied" },
} as const satisfies Record<InsertFailure, { copyOff: MessageKey; copyOn: MessageKey }>;

function outcomeView(outcome: Outcome, locale: string | undefined): PillView {
  switch (outcome.kind) {
    case "inserted":
      return { kind: "inserted", method: outcome.method };
    case "empty":
      return { kind: "message", text: t(locale, "flowBarNothingHeard") };
    case "tooShort":
      return { kind: "message", text: t(locale, "flowBarTooShort") };
    case "notInserted": {
      const text = notInsertedText[outcome.reason];
      return { kind: "message", text: t(locale, outcome.copied ? text.copyOn : text.copyOff) };
    }
    case "permissionMissing":
      return {
        kind: "allow",
        permission: outcome.permission,
        text: t(locale, "flowBarMicrophoneOff"),
      };
    case "failed":
      return { kind: "message", text: outcome.message };
  }
}

const transformNotInsertedText = {
  focusChanged: "flowBarTransformFocusChanged",
  noFocusedField: "flowBarTransformNoTextField",
  secureInput: "flowBarTransformSecureField",
  selectionChanged: "flowBarTransformTextChanged",
  unconfirmed: "flowBarTransformUnconfirmed",
  failed: "flowBarTransformNotReplaced",
} as const satisfies Record<InsertFailure, MessageKey>;

function transformModelText(
  outcome: Extract<TransformOutcome, { kind: "modelUnavailable" }>,
  locale: string | undefined,
) {
  switch (outcome.state) {
    case "missing":
      return t(locale, "flowBarTransformModelMissing");
    case "downloading":
      return outcome.progress === undefined
        ? t(locale, "flowBarTransformModelDownloading")
        : t(locale, "flowBarTransformModelDownloadingPercent", {
            percent: Math.round(outcome.progress * 100),
          });
    case "failed":
      return t(locale, "flowBarTransformModelFailed");
  }
}

function transformOutcomeView(outcome: TransformOutcome, locale: string | undefined): PillView {
  switch (outcome.kind) {
    case "inserted":
      return { kind: "inserted", method: outcome.method };
    case "notInserted":
      return { kind: "message", text: t(locale, transformNotInsertedText[outcome.reason]) };
    case "noSelection":
      return { kind: "message", text: t(locale, "flowBarSelectTextFirst") };
    case "secureInput":
      return { kind: "message", text: t(locale, "flowBarCantReadSecureField") };
    case "noFocusedField":
      return { kind: "message", text: t(locale, "flowBarClickIntoText") };
    case "keysHeld":
      return { kind: "message", text: t(locale, "flowBarReleaseKeys") };
    case "tooLong":
      return {
        kind: "message",
        text: t(locale, "flowBarTooLong", {
          count: outcome.maxWords,
          words: String(outcome.maxWords),
        }),
      };
    case "modelUnavailable":
      return { kind: "message", text: transformModelText(outcome, locale) };
    case "cancelled":
      return { kind: "message", text: t(locale, "flowBarCancelled") };
    case "failed":
      return { kind: "message", text: outcome.message };
  }
}

export function pillView(session: PillState, locale: string | undefined): PillView {
  switch (session.kind) {
    case "done":
      return outcomeView(session.outcome, locale);
    case "processing":
      return session.overdue
        ? { kind: "message", text: t(locale, "flowBarStillTranscribing") }
        : { kind: "processing", text: t(locale, "flowBarTranscribing") };
    case "transformDone":
      return transformOutcomeView(session.outcome, locale);
    case "transforming":
      return session.loading
        ? { kind: "message", text: t(locale, "flowBarLoadingModel") }
        : { kind: "processing", text: t(locale, "flowBarTransforming") };
    case "signInRequired":
      return { kind: "message", text: t(locale, "flowBarSignInRequired") };
    case "idle":
    case "listening":
      return session;
  }
}

const meeting = (look: MeetingLook, text: string) => ({ kind: "meeting", look, text }) as const;

function promptText(
  prompt: PillMeeting["prompt"],
  now: number,
  locale: string | undefined,
): string | null {
  switch (prompt?.kind) {
    case "startedByMistake":
    case "silence":
      return t(locale, promptTitles[prompt.kind]);
    case "maxLengthSoon":
      return t(locale, "flowBarRecordingEnds", { count: minutesLeft(prompt.endsAt, now) });
    default:
      return null;
  }
}

function meetingView(
  { status, closedMs, prompt }: PillMeeting,
  now: number,
  locale: string | undefined,
): PillView {
  const asking = promptText(prompt, now, locale);
  if (asking !== null) {
    return meeting(status.kind === "recording" ? "recordingPrompt" : "prompt", asking);
  }
  const { label } = statusView(status, locale);
  switch (status.kind) {
    case "starting":
    case "finishing":
      return meeting("waiting", label);
    case "recording":
      return meeting("recording", clock(closedMs + Math.max(0, now - status.since)));
    case "paused":
      return meeting("paused", `${label} · ${clock(closedMs)}`);
    case "confirmingShort":
      return meeting("prompt", t(locale, promptTitles.startedByMistake));
  }
}

export function flowBarView(
  snapshot: PillSnapshot,
  now: number,
  locale: string | undefined,
): PillView {
  return showsMeeting(snapshot)
    ? meetingView(snapshot.meeting, now, locale)
    : pillView(snapshot.session, locale);
}

export const ticks = (snapshot: PillSnapshot) =>
  showsMeeting(snapshot) && clockTicks(snapshot.meeting.status, snapshot.meeting.prompt);

export const BAR_COUNT = 11;
export const MIN_BAR_SCALE = 0.18;
const LEVEL_RISE_RATE = 0.6;
const LEVEL_FALL_RATE = 0.25;

export function smoothLevel(previous: number, next: number): number {
  const target = Math.min(1, Math.max(0, next));
  const rate = target > previous ? LEVEL_RISE_RATE : LEVEL_FALL_RATE;
  return previous + (target - previous) * rate;
}

export function barScales(level: number, tick: number): number[] {
  const loud = Math.sqrt(level);
  return Array.from({ length: BAR_COUNT }, (_, i) => {
    const center = 1 - Math.abs(i - (BAR_COUNT - 1) / 2) / BAR_COUNT;
    const ripple = 0.7 + 0.3 * Math.sin(tick * 0.9 + i * 1.7);
    return MIN_BAR_SCALE + (1 - MIN_BAR_SCALE) * loud * center * ripple;
  });
}
