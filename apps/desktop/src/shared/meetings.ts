import { SPEAKER_TOKEN, type StoredSummary, type SummaryTask } from "@voice/cleanup/summary";
import {
  t,
  type MessageKey,
  type PlainMessageKey,
  type Translate,
  type UiText,
} from "./i18n/catalog.ts";
import type { Shortcut } from "./transforms.ts";

export type MeetingId = string & { readonly __brand: "MeetingId" };
export type FolderId = string & { readonly __brand: "FolderId" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const parseMeetingId = (value: unknown): MeetingId | null =>
  typeof value === "string" && UUID.test(value) ? (value as MeetingId) : null;

export const parseFolderId = (value: unknown): FolderId | null =>
  typeof value === "string" && UUID.test(value) ? (value as FolderId) : null;

/** One recording leg, start to stop or pause, in wall-clock ms. */
export type Span = { startedAt: number; endedAt: number };

/** `step` counts from 1; a long meeting is summarized in parts, and `total` can grow. */
export type SummaryProgress = { step: number; total: number };

/**
 * Where the meeting is in its lifecycle. `starting` remembers what a failed capture start returns
 * to: a new meeting has nothing to keep. `finishing` catches the live transcript up after Stop;
 * `transcribing` does the same after a crash (`draining`), then runs the final pass.
 * `helperExits` is how often the helper went down during that drain or pass, which the lifecycle
 * limits; a launch starts the count again.
 */
export type MeetingStatus =
  | { kind: "starting"; from: "new" | "paused" | "ready" }
  | { kind: "recording"; since: number }
  | { kind: "paused" }
  | { kind: "finishing"; helperExits?: number }
  | { kind: "confirmingShort" }
  | { kind: "transcribing"; step: "draining" | "finalizing"; helperExits?: number }
  | { kind: "summarizing"; progress: SummaryProgress | null }
  | { kind: "ready" };

/**
 * A summary saved before summaries were structured. `markdown` names speakers with
 * `speakerToken`, so a rename needs no regeneration. It still loads and renders as it was.
 */
export type MarkdownSummary = { markdown: string; coversUntilMs: number };

export type StructuredSummary = StoredSummary & { coversUntilMs: number };

/** `coversUntilMs` is the recorded length the summary was made from; more recording makes it stale. */
export type Summary = MarkdownSummary | StructuredSummary;

export type { SummaryTask };

/** Whether a structured summary found nothing to act on; its topics alone do not count. */
export const foundNothing = (summary: StoredSummary): boolean =>
  summary.tldr.trim() === "" &&
  summary.decisions.length + summary.actionItems.length + summary.openQuestions.length === 0;

export type SummaryState =
  | { kind: "none" }
  | { kind: "ready"; summary: Summary }
  | { kind: "failed"; message: UiText; previous: Summary | null };

export type SpeakerId = string & { readonly __brand: "SpeakerId" };

export type PersonId = string & { readonly __brand: "PersonId" };

export type NameReason = {
  kind: "introduced" | "addressed" | "thanked" | "attendee" | "voice";
  atMs: number | null;
};

export type SpeakerName =
  | { kind: "unnamed" }
  | { kind: "suggested"; name: string; personId: PersonId | null; reasons: readonly NameReason[] }
  | { kind: "auto"; name: string; personId: PersonId | null; reasons: readonly NameReason[] }
  | { kind: "confirmed"; name: string; personId: PersonId | null };

/**
 * One voice on system audio, found by diarization. The id and the "Speaker N" label never change,
 * so a rename shows everywhere the id is used, including summaries written before it.
 */
export type Speaker = { id: SpeakerId; label: string; naming: SpeakerName };

export type Attendee = { name: string; email: string | null };

/**
 * Whether the meeting's audio files belong on disk. `deleting` is saved before the first file is
 * removed and stays until every file is gone, so a delete that fails or is cut off by a quit is
 * finished later, and audio that started going is never transcribed or recorded onto again.
 */
export type MeetingAudio = { kind: "present" } | { kind: "deleting" } | { kind: "gone" };

/** What `meeting.json` holds. The transcript lives in its own append-only file. */
export type Meeting = {
  id: MeetingId;
  /** A blank title is null, which lets the summary step generate one. */
  title: string | null;
  createdAt: number;
  /** Closed legs, oldest first. An open leg is `status.since`. */
  spans: readonly Span[];
  status: MeetingStatus;
  folderIds: readonly FolderId[];
  /** The user's "My thoughts". Summaries never touch it. */
  notes: string;
  summary: SummaryState;
  /** The voices on system audio, in the order they first spoke. */
  speakers: readonly Speaker[];
  attendees: readonly Attendee[] | null;
  /**
   * Why the final pass failed, so the live transcript stands in and the audio is kept until the
   * user tries again or deletes it. Null when it did not fail.
   */
  finalPassFailed: FinalPassFailure | null;
  /** `present` while recording, and after Stop until the final pass, or a failed one's Try again. */
  audio: MeetingAudio;
  /**
   * Counts every write to the transcript file, appends and rewrites alike. Appends reach open
   * windows as lines tagged with their revision; a meeting whose revision is ahead of the lines a
   * window holds was rewritten, so the window reads the file again.
   */
  transcriptRevision: number;
};

/** Transcript times are ms of recorded audio from the meeting's start, pauses left out. */
export type Segment = {
  kind: "segment";
  id: string;
  startMs: number;
  endMs: number;
  text: string;
} & Voice;

/** The mic is the user. System audio is everyone else: one speaker once diarized, else null. */
export type Voice = { source: "mic" } | { source: "system"; speakerId: SpeakerId | null };
export type MeetingSource = Voice["source"];

export const markerKinds = ["paused", "resumed", "dictated", "gap"] as const;
export type MarkerKind = (typeof markerKinds)[number];

/** `dictated` stands in for words the user dictated elsewhere; `gap` is audio capture lost. */
export type Marker = { kind: "marker"; marker: MarkerKind; atMs: number };

export type TranscriptEntry = Segment | Marker;

export type MeetingDetail = { meeting: Meeting; transcript: readonly TranscriptEntry[] };

export type AutoRule = { kind: "titleContains"; text: string };

export type FolderKind = { kind: "manual" } | { kind: "auto"; rule: AutoRule };

export type Folder = { id: FolderId; name: string; createdAt: number } & FolderKind;

export type FolderDraft = { name: string } & FolderKind;

export const maxLengths = ["30m", "1h", "2h", "3h"] as const;
export type MaxLength = (typeof maxLengths)[number];

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export const maxLengthMs: Record<MaxLength, number> = {
  "30m": 30 * MINUTE_MS,
  "1h": 60 * MINUTE_MS,
  "2h": 120 * MINUTE_MS,
  "3h": 180 * MINUTE_MS,
};

export const meetingRetentions = [
  "day",
  "week",
  "month",
  "quarter",
  "halfYear",
  "year",
  "forever",
] as const;
export type MeetingRetention = (typeof meetingRetentions)[number];

export const meetingRetentionMs: Record<MeetingRetention, number> = {
  day: DAY_MS,
  week: 7 * DAY_MS,
  month: 30 * DAY_MS,
  quarter: 90 * DAY_MS,
  halfYear: 180 * DAY_MS,
  year: 365 * DAY_MS,
  forever: Infinity,
};

export type MeetingsSettings = {
  maxLength: MaxLength;
  silencePrompt: boolean;
  openSummaryWhenReady: boolean;
  retention: MeetingRetention;
  autoFolders: boolean;
  /** Opt-in consent to keep voiceprints of people the user names. */
  recognizeVoices: boolean;
  /** Opt-in consent to read the guests of the calendar event a meeting was recorded during. */
  nameFromCalendar: boolean;
};

export const DEFAULT_MEETINGS_SETTINGS: MeetingsSettings = {
  maxLength: "2h",
  silencePrompt: true,
  openSummaryWhenReady: true,
  retention: "forever",
  autoFolders: true,
  recognizeVoices: false,
  nameFromCalendar: false,
};

export type MeetingsSettingsPatch = Partial<MeetingsSettings>;

const pick = <T>(options: readonly T[], value: unknown): T | undefined =>
  options.find((option) => option === value);

/** Keeps the fields that parse and drops the rest. */
export function parseMeetingsSettingsPatch(raw: unknown): MeetingsSettingsPatch {
  if (typeof raw !== "object" || raw === null) return {};
  const record = raw as Record<string, unknown>;
  const patch: MeetingsSettingsPatch = {};
  const maxLength = pick(maxLengths, record.maxLength);
  if (maxLength) patch.maxLength = maxLength;
  const retention = pick(meetingRetentions, record.retention);
  if (retention) patch.retention = retention;
  for (const key of [
    "silencePrompt",
    "openSummaryWhenReady",
    "autoFolders",
    "recognizeVoices",
    "nameFromCalendar",
  ] as const) {
    const value = record[key];
    if (typeof value === "boolean") patch[key] = value;
  }
  return patch;
}

/** Meetings newest first, with folders and settings. */
export type MeetingsState = {
  meetings: readonly Meeting[];
  folders: readonly Folder[];
  settings: MeetingsSettings;
};

export type MeetingsChange =
  | { kind: "all"; state: MeetingsState }
  | ({ kind: "patch"; upsert: readonly Meeting[]; remove: readonly MeetingId[] } & Omit<
      MeetingsState,
      "meetings"
    >);

const newestFirst = (a: Meeting, b: Meeting) => b.createdAt - a.createdAt;

export function applyMeetingsChange(
  state: MeetingsState | null,
  change: MeetingsChange,
): MeetingsState | null {
  if (change.kind === "all") return change.state;
  if (state === null) return null;
  const touched = new Set<MeetingId>([...change.remove, ...change.upsert.map(({ id }) => id)]);
  const meetings = [
    ...state.meetings.filter(({ id }) => !touched.has(id)),
    ...change.upsert,
  ].toSorted(newestFirst);
  return { meetings, folders: change.folders, settings: change.settings };
}

/** Option+M, on the "M" key's position whatever the layout types there. */
export const DEFAULT_MEETING_SHORTCUT: Shortcut = { keycode: 46, modifiers: ["option"] };

/** Statuses that hold a capture open or can resume one. At most one meeting is live. */
export type LiveStatus = Extract<MeetingStatus, { kind: "starting" | "recording" | "paused" }>;
export type LiveMeeting = Meeting & { status: LiveStatus };

export const isCapturing = ({ status }: Meeting): boolean =>
  status.kind === "starting" || status.kind === "recording";

export const isLive = (meeting: Meeting): meeting is LiveMeeting =>
  isCapturing(meeting) || meeting.status.kind === "paused";

export const liveMeeting = (meetings: readonly Meeting[]): LiveMeeting | null =>
  meetings.find(isLive) ?? null;

/**
 * What the meeting shortcut and the menu bar item do now: stop the live meeting, wait while it
 * starts, or start one.
 */
export type MeetingToggle = { kind: "start" } | { kind: "stop" | "wait"; id: MeetingId };

export function meetingToggle(meetings: readonly Meeting[]): MeetingToggle {
  const live = liveMeeting(meetings);
  if (!live) return { kind: "start" };
  return { kind: live.status.kind === "starting" ? "wait" : "stop", id: live.id };
}

export const meetingToggleLabels = {
  start: "meetingToggleStart",
  stop: "meetingToggleStop",
  wait: "meetingToggleWait",
} as const satisfies Record<MeetingToggle["kind"], MessageKey>;

/** `refused` carries a message for the user: the command did nothing. */
export type MeetingCommandResult =
  | { kind: "ok"; id: MeetingId }
  | { kind: "refused"; message: UiText };

/** Why a source stopped mid-meeting: its permission was taken away, or its device went silent. */
export type AudioLoss = { source: MeetingSource; reason: "permission" | "device" };

/** Why a final pass failed, as far as the user can act on it: download speaker detection, or not. */
export type FinalPassFailure = "speakerModels" | "other";

export type MeetingNotice =
  | { kind: "startFailed"; message: UiText }
  | { kind: "resumeFailed"; message: UiText }
  /** `loss` is null when capture failed some other way, such as the helper stopping. */
  | { kind: "captureLost"; loss: AudioLoss | null }
  | { kind: "systemAudioMissing"; reason: AudioLoss["reason"] }
  | { kind: "restartBlocked" }
  | { kind: "maxLengthSoon"; inMs: number }
  | { kind: "maxLengthReached" }
  | { kind: "atMaxLength" }
  | { kind: "silence" }
  /** Nobody answered "Still in a meeting?", so the recording stopped. */
  | { kind: "silenceStopped" }
  | { kind: "finalPassFailed"; reason: FinalPassFailure }
  /** Some of the audio is still on disk after Voice set out to delete it. */
  | { kind: "audioDeleteFailed" }
  /** `open` brings the Voice window up on the summary, without taking focus. */
  | { kind: "summaryReady"; open: boolean }
  /** `message` says why, as the meeting's summary state does. */
  | { kind: "summaryFailed"; message: UiText | null };

/**
 * A warning or question the notepad and the Flow Bar show where the user is, until it is
 * answered or stops applying. `endsAt` is the wall-clock time the recording will stop.
 */
export type MeetingPrompt =
  | { kind: "startedByMistake" }
  | { kind: "silence" }
  | { kind: "maxLengthSoon"; endsAt: number }
  | { kind: "summaryReady" }
  | { kind: "notice"; text: string };

/** Main asks the Voice window to show a meeting, as when its summary is ready. */
export type OpenMeetingRequest = { id: MeetingId; tab: "summary" };

/** What the user can do from a notice besides dismissing it. */
export type MeetingNoticeAction = "viewSummary" | "retryFinalPass" | "deleteAudio";

/**
 * A notice the Meetings page shows until the user dismisses it or it no longer applies. `key`
 * tells two notices apart; the notepad's prompt from the same notice shares it. One that is not
 * `dismissable` stays until what it reports is resolved.
 */
export type MeetingBanner = {
  key: number;
  id: MeetingId;
  text: string;
  actions: readonly MeetingNoticeAction[];
  dismissable: boolean;
};

function lostKey(loss: AudioLoss | null): PlainMessageKey {
  if (loss === null) return "noticeAudioStopped";
  if (loss.reason === "permission") {
    return loss.source === "mic" ? "noticeMicNotAllowed" : "noticeSystemAudioNotAllowed";
  }
  return loss.source === "mic" ? "noticeMicStopped" : "noticeSystemAudioStopped";
}

/** What a notice says, or null for one that only asks a question. */
export function noticeText(notice: MeetingNotice, text: Translate): string | null {
  switch (notice.kind) {
    case "startFailed":
    case "resumeFailed":
      return notice.message;
    case "captureLost":
      return text(lostKey(notice.loss));
    case "systemAudioMissing":
      return text(
        notice.reason === "permission" ? "noticeSystemAudioDenied" : "noticeSystemAudioFailed",
      );
    case "restartBlocked":
      return text("noticeRestartBlocked");
    case "maxLengthReached":
      return text("noticeMaxLengthReached");
    case "silenceStopped":
      return text("noticeSilenceStopped");
    case "atMaxLength":
      return text("noticeAtMaxLength");
    case "finalPassFailed":
      return text(
        notice.reason === "speakerModels"
          ? "noticeFinalPassNoSpeakerModels"
          : "noticeFinalPassFailed",
      );
    case "audioDeleteFailed":
      return text("noticeAudioDeleteFailed");
    case "summaryFailed":
      return notice.message
        ? text("meetingsSummaryFailed", { message: notice.message })
        : text("noticeSummaryFailed");
    case "summaryReady":
      return text("noticeSummaryReady");
    case "maxLengthSoon":
    case "silence":
      return null;
  }
}

export type NotepadState = { meeting: Meeting; prompt: MeetingPrompt | null };

/** Statuses the Flow Bar shows: a capture open or resumable, or an answer the user owes. */
export type PillMeetingStatus = Extract<
  MeetingStatus,
  { kind: "starting" | "recording" | "paused" | "finishing" | "confirmingShort" }
>;

/** What the Flow Bar shows of the current meeting. `closedMs` leaves out the open leg. */
export type PillMeeting = {
  status: PillMeetingStatus;
  closedMs: number;
  prompt: MeetingPrompt | null;
};

/** Lines appended to a transcript; `revision` is the meeting's `transcriptRevision` after them. */
export type MeetingTranscriptChange = {
  id: MeetingId;
  entries: readonly TranscriptEntry[];
  revision: number;
};

/** What a source said since its last segment, which may still change. Never saved; empty clears it. */
export type MeetingPartial = { id: MeetingId; source: MeetingSource; text: string };

export type MeetingSearchField = "title" | "summary" | "notes" | "transcript";
export type MeetingSnippet = { before: string; match: string; after: string };
export type MeetingSearchHit = {
  id: MeetingId;
  field: MeetingSearchField;
  snippet: MeetingSnippet;
};

export const startedAt = (meeting: Meeting): number | null =>
  meeting.spans[0]?.startedAt ??
  (meeting.status.kind === "recording" ? meeting.status.since : null);

export const endedAt = (meeting: Meeting): number | null =>
  meeting.status.kind === "recording" ? null : (meeting.spans.at(-1)?.endedAt ?? null);

/** Recorded audio in ms, leaving out a leg that is still open. */
export const closedMs = (meeting: Meeting) =>
  meeting.spans.reduce((sum, span) => sum + span.endedAt - span.startedAt, 0);

/** Recorded audio in ms, the open leg counted up to `now`. */
export const recordedMs = (meeting: Meeting, now: number): number =>
  closedMs(meeting) +
  (meeting.status.kind === "recording" ? Math.max(0, now - meeting.status.since) : 0);

export const AUTO_SUMMARY_MIN_MS = 5 * 60_000;

/** Whether the meeting's recording is long enough to be summarized after Stop without asking. */
export const summarizesOnStop = (meeting: Meeting): boolean =>
  closedMs(meeting) > AUTO_SUMMARY_MIN_MS;

/** True once a resume recorded more than the summary covers, so "Update summary" applies. */
export const summaryStale = (meeting: Meeting): boolean =>
  meeting.summary.kind === "ready" && meeting.summary.summary.coversUntilMs < closedMs(meeting);

export const titleText = (meeting: Meeting, locale?: string) =>
  meeting.title ?? t(locale, "meetingsUntitled");

const NUMBERED_LABEL = /^Speaker (\d+)$/u;

export function speakerLabel({ label }: Speaker, locale?: string): string {
  const number = NUMBERED_LABEL.exec(label)?.[1];
  return number === undefined ? label : t(locale, "meetingsSpeakerNumber", { number });
}

export const shownName = ({ naming }: Speaker): string | null =>
  naming.kind === "auto" || naming.kind === "confirmed" ? naming.name : null;

export const speakerDisplayName = (speaker: Speaker, locale?: string): string =>
  shownName(speaker) ?? speakerLabel(speaker, locale);

/** Who spoke a segment: You, a speaker's name or label, or Others before diarization. */
export function speakerName(
  segment: Segment,
  speakers: readonly Speaker[],
  locale?: string,
): string {
  if (segment.source === "mic") return t(locale, "meetingsYou");
  const speaker = speakers.find(({ id }) => id === segment.speakerId);
  return speaker ? speakerDisplayName(speaker, locale) : t(locale, "meetingsOthers");
}

export { SPEAKER_TOKEN } from "@voice/cleanup/summary";

/** The token ids a summary uses besides the meeting's speakers: the user, and voices not told apart. */
export const YOU_ID = "you";
export const OTHERS_ID = "others";

/** The name a summary token stands for; an id the meeting no longer has reads as Others. */
export function tokenName(id: string, speakers: readonly Speaker[], locale?: string): string {
  if (id === YOU_ID) return t(locale, "meetingsYou");
  const speaker = speakers.find((candidate) => candidate.id === id);
  return speaker ? speakerDisplayName(speaker, locale) : t(locale, "meetingsOthers");
}

export const resolveSpeakerTokens = (
  markdown: string,
  speakers: readonly Speaker[],
  locale?: string,
) => markdown.replace(SPEAKER_TOKEN, (_token, id: string) => tokenName(id, speakers, locale));

export type TaskGroup = { owner: string | null; tasks: SummaryTask[] };

/**
 * Action items by person, in speaker order with the user first and the unassigned last. Two
 * speakers the user or recognition named as one person share a group; a suggestion does not
 * merge them. A group is headed by its first task's owner and sits where its earliest speaker does.
 */
export function taskGroups(
  tasks: readonly SummaryTask[],
  speakers: readonly Speaker[],
): TaskGroup[] {
  const person = (owner: string) => {
    const naming = speakers.find(({ id }) => id === owner)?.naming;
    return (naming?.kind === "auto" || naming?.kind === "confirmed") && naming.personId !== null
      ? `person:${naming.personId}`
      : owner;
  };
  const groups = Map.groupBy(tasks, ({ owner }) => (owner === null ? null : person(owner)));
  const order = [YOU_ID, ...speakers.map(({ id }) => id)];
  const rank = ({ tasks: grouped }: TaskGroup) =>
    Math.min(
      ...grouped.map(({ owner }) => {
        if (owner === null) return Infinity;
        const at = order.indexOf(owner);
        return at === -1 ? order.length : at;
      }),
    );
  return Array.from(groups.values(), (grouped) => ({
    owner: grouped[0]!.owner,
    tasks: grouped,
  })).toSorted((a, b) => rank(a) - rank(b));
}

const confirmedName = (name: string): SpeakerName =>
  name === "" ? { kind: "unnamed" } : { kind: "confirmed", name, personId: null };

/** Sets or, when blank, clears the user's name for one speaker. */
export function renameSpeaker(meeting: Meeting, id: SpeakerId, text: string): Meeting {
  const trimmed = text.trim();
  if (!meeting.speakers.some((speaker) => speaker.id === id)) return meeting;
  const speakers = meeting.speakers.map((speaker) =>
    speaker.id === id ? { ...speaker, naming: confirmedName(trimmed) } : speaker,
  );
  return { ...meeting, speakers };
}

/**
 * Speakers for clusters a diarization found, numbered after the meeting's own. A resume after
 * the audio was deleted diarizes only the new audio, so its voices get new speakers.
 */
export function addSpeakers(
  meeting: Meeting,
  count: number,
): { meeting: Meeting; ids: SpeakerId[] } {
  const added = Array.from({ length: count }, (_, index): Speaker => {
    const n = meeting.speakers.length + index + 1;
    return { id: `s${n}` as SpeakerId, label: `Speaker ${n}`, naming: { kind: "unnamed" } };
  });
  return {
    meeting:
      added.length === 0 ? meeting : { ...meeting, speakers: [...meeting.speakers, ...added] },
    ids: added.map(({ id }) => id),
  };
}

const entryMs = (entry: TranscriptEntry) => (entry.kind === "segment" ? entry.startMs : entry.atMs);

/** Entries in time order, ties in file order: the two sources' lines land out of order. */
export const sortTranscript = (lines: readonly TranscriptEntry[]): TranscriptEntry[] =>
  lines.toSorted((a, b) => entryMs(a) - entryMs(b));

const ruleMatches = (meeting: Meeting, folder: FolderKind): boolean =>
  folder.kind === "auto" &&
  meeting.title !== null &&
  folder.rule.text.trim() !== "" &&
  meeting.title.toLocaleLowerCase().includes(folder.rule.text.trim().toLocaleLowerCase());

export function autoFolderIds(
  meeting: Meeting,
  folders: readonly Folder[],
  settings: MeetingsSettings,
): FolderId[] {
  if (!settings.autoFolders) return [];
  return folders.flatMap((folder) => (ruleMatches(meeting, folder) ? [folder.id] : []));
}

/**
 * Files an existing meeting into `folder` after the folder was made (`before` null), its rule
 * changed, or automatic folders were turned on. A meeting the new rule matches joins; one only
 * the old rule matched leaves; one added by hand stays. Running it twice changes nothing.
 */
export function refile(meeting: Meeting, folder: Folder, before: FolderKind | null): Meeting {
  const inFolder = meeting.folderIds.includes(folder.id);
  if (ruleMatches(meeting, folder)) {
    return inFolder ? meeting : { ...meeting, folderIds: [...meeting.folderIds, folder.id] };
  }
  const left =
    inFolder && folder.kind === "auto" && before !== null && ruleMatches(meeting, before);
  return left
    ? { ...meeting, folderIds: meeting.folderIds.filter((id) => id !== folder.id) }
    : meeting;
}

const SNIPPET_CONTEXT = 40;

const flat = (part: string) => part.replace(/\s+/g, " ");

function snippet(text: string, start: number, end: number): MeetingSnippet {
  const from = Math.max(0, start - SNIPPET_CONTEXT);
  const to = Math.min(text.length, end + SNIPPET_CONTEXT);
  return {
    before: `${from > 0 ? "…" : ""}${flat(text.slice(from, start)).trimStart()}`,
    match: flat(text.slice(start, end)),
    after: `${flat(text.slice(end, to)).trimEnd()}${to < text.length ? "…" : ""}`,
  };
}

// Letters NFD does not take apart, so "lodz" finds "Łódź".
const FOLDED: Record<string, string> = { ł: "l", Ł: "l", ø: "o", Ø: "o", đ: "d", Đ: "d", ß: "ss" };

const foldedChars = new Map<string, string>();

function foldChar(char: string): string {
  let folded = foldedChars.get(char);
  if (folded === undefined) {
    folded = (FOLDED[char] ?? char.normalize("NFD").replace(/\p{M}/gu, "")).toLocaleLowerCase();
    foldedChars.set(char, folded);
  }
  return folded;
}

const foldText = (text: string) => text.replace(/[^\0-\x7f]/gu, foldChar).toLocaleLowerCase();

function fold(text: string): { folded: string; from: number[] } {
  let folded = "";
  const from: number[] = [];
  let at = 0;
  for (const char of text) {
    const part = foldChar(char);
    folded += part;
    // One position per UTF-16 unit, as `indexOf` counts them, so an emoji keeps later marks in place.
    for (let unit = 0; unit < part.length; unit += 1) from.push(at);
    at += char.length;
  }
  from.push(text.length);
  return { folded, from };
}

function summaryText(summary: Summary, speakers: readonly Speaker[], locale?: string): string {
  if ("markdown" in summary) {
    return resolveSpeakerTokens(summary.markdown, speakers, locale)
      .replace(/^#+\s*/gm, "")
      .replace(/^\s*-\s+/gm, "")
      .replaceAll("**", "");
  }
  const lines = [
    summary.tldr,
    ...summary.decisions.map(({ text }) => text),
    ...summary.actionItems.map(({ task, due }) => (due === null ? task : `${task} — ${due}`)),
    ...summary.openQuestions.map(({ text }) => text),
    ...summary.topics.map(({ title }) => title),
  ];
  return resolveSpeakerTokens(lines.filter((line) => line !== "").join("\n"), speakers, locale);
}

/** The transcript as search reads it: each line with the name of whoever said it. */
export const spokenText = (
  meeting: Meeting,
  transcript: readonly TranscriptEntry[],
  locale?: string,
): string =>
  transcript
    .flatMap((entry) =>
      entry.kind === "segment"
        ? [`${speakerName(entry, meeting.speakers, locale)}: ${entry.text}`]
        : [],
    )
    .join("\n");

/**
 * The first field, in the order the list shows them, that holds `query`, ignoring case and
 * accents. `spoken` is the meeting's `spokenText`, or empty to search the other fields only.
 */
export function searchMeeting(
  meeting: Meeting,
  spoken: string,
  query: string,
  locale?: string,
): MeetingSearchHit | null {
  const needle = foldText(query.trim());
  if (needle === "") return null;
  const summary =
    meeting.summary.kind === "ready"
      ? summaryText(meeting.summary.summary, meeting.speakers, locale)
      : "";
  const fields: [MeetingSearchField, string][] = [
    ["title", meeting.title ?? ""],
    ["summary", summary],
    ["notes", meeting.notes],
    ["transcript", spoken],
  ];
  for (const [field, text] of fields) {
    const at = foldText(text).indexOf(needle);
    if (at < 0) continue;
    const { from } = fold(text);
    return { id: meeting.id, field, snippet: snippet(text, from[at]!, from[at + needle.length]!) };
  }
  return null;
}

/** The user's title, or none when blank, plus the auto folders the new title matches. */
export function retitle(
  meeting: Meeting,
  text: string,
  folders: readonly Folder[],
  settings: MeetingsSettings,
): Meeting {
  const trimmed = text.trim();
  const titled: Meeting = {
    ...meeting,
    title: trimmed === "" ? null : trimmed,
  };
  const added = autoFolderIds(titled, folders, settings).filter(
    (id) => !meeting.folderIds.includes(id),
  );
  return { ...titled, folderIds: [...meeting.folderIds, ...added] };
}

export function parseFolderDraft(raw: unknown): FolderDraft | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { name, kind, rule } = raw as Record<string, unknown>;
  if (typeof name !== "string" || name.trim() === "") return null;
  if (kind === "manual") return { name, kind };
  if (kind !== "auto" || typeof rule !== "object" || rule === null) return null;
  const { kind: ruleKind, text } = rule as Record<string, unknown>;
  if (ruleKind !== "titleContains" || typeof text !== "string" || text.trim() === "") return null;
  return { name, kind, rule: { kind: ruleKind, text } };
}
