import type { Language } from "../language.ts";

/** "you" for the mic, otherwise the meeting's id for a voice, such as "s1". */
export type SpeakerId = string;

/** `label` is what the transcript calls the speaker now, which a rename can change. */
export type Speaker = { id: SpeakerId; label: string };

export type TranscriptLine = { speaker: SpeakerId; startMs: number; text: string };

/** Step `step` of `total` has started. Neither goes back; `total` grows when a part must be split. */
export type SummaryProgress = { step: number; total: number };

export type SummaryRequest = {
  /** The final transcript in time order; dictated spans already left out. */
  lines: readonly TranscriptLine[];
  speakers: readonly Speaker[];
  /** The user's "My thoughts", secondary context only. */
  notes: string;
  /** Only a blank title is generated. */
  title: "generate" | "keep";
  /** The language the summary is written in. Left out, the provider detects it from the lines. */
  language?: Language | undefined;
  signal: AbortSignal;
  onProgress?: (progress: SummaryProgress) => void;
};

export type NextStep = { owner: SpeakerId | null; task: string };

/** The ungrounded shape summaries had before `MeetingSummaryV2`. The eval still scores stored ones. */
export type MeetingSummary = {
  title: string | null;
  overview: string;
  decisions: readonly string[];
  nextSteps: readonly NextStep[];
};

/** 1-based index into the request's `lines`. */
export type LineRef = number;

/** The lines an item was said in, earliest first. */
export type Evidence = readonly [LineRef, ...LineRef[]];

/** `atMs` is the start of the earliest cited line, so a summary renders without its transcript. */
type Grounded = { evidence: Evidence; atMs: number };

export type Decision = Grounded & { text: string };
export type ActionItem = Grounded & {
  /** `null` is unassigned. */
  owner: SpeakerId | null;
  task: string;
  /** The deadline as it was said, such as "do piątku". It is never resolved to a date. */
  due: string | null;
};
export type OpenQuestion = Grounded & { text: string };
/** A chapter marker. The eval's shape has points under a topic, and none are extracted. */
export type Topic = { title: string; start: LineRef; atMs: number; points: readonly [] };

/**
 * The model writes only the sentences and picks line ids from a closed list. Code owns every id,
 * time and owner, and has checked each item against the lines it cites.
 */
export type MeetingSummaryV2 = {
  version: 2;
  /** `null` when the transcript's language is not one the detector knows. */
  language: Language | null;
  title: string | null;
  /** Written from the checked items only. Empty when the model's paragraph failed its checks. */
  tldr: string;
  decisions: readonly Decision[];
  actionItems: readonly ActionItem[];
  openQuestions: readonly OpenQuestion[];
  topics: readonly Topic[];
  /** Items the checks removed, for diagnostics. */
  dropped: number;
  /** A step failed or the time ran out, so part of the meeting is not covered. */
  partial: boolean;
};

export type SummaryFailure =
  | { kind: "tooShort" }
  | { kind: "noTranscript" }
  | { kind: "modelUnavailable" }
  | { kind: "timedOut" }
  | { kind: "rejected" };

export type SummaryResult =
  | { ok: true; summary: MeetingSummaryV2 }
  | { ok: false; failure: SummaryFailure };

export type TitleRequest = Omit<SummaryRequest, "title" | "onProgress">;

export type TitleResult = { ok: true; title: string } | { ok: false; failure: SummaryFailure };

/**
 * Expected failures resolve as data. Aborting rejects with the signal's reason and a broken model
 * rejects with its error, the same rule as the transform engine.
 */
export type SummaryProvider = {
  summarize(request: SummaryRequest): Promise<SummaryResult>;
  generateTitle(request: TitleRequest): Promise<TitleResult>;
};
