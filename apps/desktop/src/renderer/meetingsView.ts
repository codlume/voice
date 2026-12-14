import { dayKey, type DayKey } from "../shared/insights.ts";
import { clock, markerLine, shownSummary } from "../shared/meeting-markdown.ts";
import {
  endedAt,
  meetingRetentionMs,
  sortTranscript,
  SPEAKER_TOKEN,
  speakerDisplayName,
  speakerName,
  startedAt,
  summarizesOnStop,
  summaryStale,
  tokenName,
  type MaxLength,
  type Meeting,
  type MeetingRetention,
  type MeetingSearchField,
  type MeetingSearchHit,
  type MeetingSnippet,
  type MeetingSource,
  type Speaker,
  type Summary,
  type TranscriptEntry,
  type Voice,
} from "../shared/meetings.ts";
import { t, type MessageKey, type PlainMessageKey } from "../shared/i18n/catalog.ts";
import { dateFormat } from "../shared/i18n/format.ts";
import { localDate, recentDayLabel, timeLabel } from "./historyView.ts";

export const meetingAt = (meeting: Meeting) => startedAt(meeting) ?? meeting.createdAt;

export type MeetingDay = { day: DayKey; label: string; meetings: readonly Meeting[] };

/** Meetings arrive newest first, so the days come out newest first too. */
export function meetingDays(
  meetings: readonly Meeting[],
  today: DayKey,
  locale?: string,
): MeetingDay[] {
  const days = Map.groupBy(meetings, (meeting) => dayKey(new Date(meetingAt(meeting))));
  return Array.from(days, ([day, dayMeetings]) => ({
    day,
    label: meetingDayLabel(day, today, locale),
    meetings: dayMeetings,
  }));
}

const shortDate = dateFormat({ weekday: "short", month: "short", day: "numeric" });
const shortDateWithYear = dateFormat({
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});

function meetingDayLabel(day: DayKey, today: DayKey, locale?: string): string {
  const recent = recentDayLabel(day, today, locale);
  if (recent !== null) return recent;
  const format = day.slice(0, 4) === today.slice(0, 4) ? shortDate : shortDateWithYear;
  return format(locale).format(localDate(day));
}

/** "Thu, Oct 22 · 5:28 PM", the line under a meeting's title. */
export function meetingWhen(meeting: Meeting, locale?: string): string {
  const at = meetingAt(meeting);
  return `${shortDate(locale).format(at)} · ${timeLabel(at, locale)}`;
}

export function durationLabel(ms: number, locale?: string): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return t(locale, "meetingsDurationUnderMinute");
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return t(locale, "meetingsDurationMinutes", { minutes });
  return minutes % 60 === 0
    ? t(locale, "meetingsDurationHours", { hours })
    : t(locale, "meetingsDurationHoursMinutes", { hours, minutes: minutes % 60 });
}

type SummaryNotice = {
  text: string | null;
  error: boolean;
  action: "generate" | "retry" | "update" | "regenerate" | null;
};

const say = (text: string, action: SummaryNotice["action"] = null, error = false) => ({
  text,
  error,
  action,
});

/**
 * What to say about the meeting's summary beside or instead of it, the same on the meeting page
 * and in the overview panel. A current summary needs no words, only the offer to regenerate it.
 */
export function summaryNotice(meeting: Meeting, locale?: string): SummaryNotice {
  const { summary, status } = meeting;
  const short = t(locale, "meetingsSummaryShortOnRequest");
  if (status.kind === "summarizing") {
    const { progress } = status;
    return say(
      progress && progress.total > 1
        ? t(locale, "meetingsSummaryWritingStep", { step: progress.step, total: progress.total })
        : t(locale, "meetingsSummaryWriting"),
    );
  }
  if (status.kind === "transcribing" && summary.kind === "none") {
    return say(summarizesOnStop(meeting) ? t(locale, "meetingsSummaryAfterTranscript") : short);
  }
  if (status.kind !== "ready") {
    return say(
      shownSummary(meeting)
        ? t(locale, "meetingsSummaryUpdateAfterEnd")
        : t(locale, "meetingsSummaryWrittenAtEnd"),
    );
  }
  if (summary.kind === "failed") {
    const key = summary.previous ? "meetingsSummaryFailedShowingPrevious" : "meetingsSummaryFailed";
    return say(t(locale, key, { message: summary.message }), "retry", true);
  }
  if (summary.kind === "none") {
    return say(summarizesOnStop(meeting) ? t(locale, "meetingsSummaryNone") : short, "generate");
  }
  if (summaryStale(meeting)) return say(t(locale, "meetingsSummaryStale"), "update");
  return { text: null, error: false, action: "regenerate" };
}

/** `line` is where the text starts in the Markdown, which keys it when rendered. */
export type Line = { line: number; text: string };
export type ListItem = Line & { children: Line[] };
export type Block =
  | ({ kind: "heading"; level: number } & Line)
  | ({ kind: "paragraph" } & Line)
  | { kind: "list"; line: number; items: ListItem[] };

const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/;

export function summaryBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: Line | null = null;
  const endParagraph = () => {
    if (paragraph) blocks.push({ kind: "paragraph", ...paragraph });
    paragraph = null;
  };
  for (const [line, raw] of markdown.split("\n").entries()) {
    const heading = HEADING.exec(raw);
    const bullet = BULLET.exec(raw);
    if (raw.trim() === "") {
      endParagraph();
    } else if (heading) {
      endParagraph();
      blocks.push({ kind: "heading", level: heading[1]!.length, line, text: heading[2]!.trim() });
    } else if (bullet) {
      endParagraph();
      const indent = bullet[1]!;
      const text = bullet[2]!.trim();
      const last = blocks.at(-1);
      const list = last?.kind === "list" ? last : { kind: "list" as const, line, items: [] };
      if (list !== last) blocks.push(list);
      const parent = list.items.at(-1);
      if (indent.length >= 2 && parent) parent.children.push({ line, text });
      else list.items.push({ line, text, children: [] });
    } else if (paragraph) {
      paragraph.text = `${paragraph.text} ${raw.trim()}`;
    } else {
      paragraph = { line, text: raw.trim() };
    }
  }
  endParagraph();
  return blocks;
}

/**
 * The paragraph a summary opens with, which the side panel shows as the overview. A Markdown
 * summary that opens with a heading has none: its first paragraph further down is an owner's name.
 */
export function overview(summary: Summary): string | null {
  if (!("markdown" in summary)) return summary.tldr.trim() || null;
  const [first] = summaryBlocks(summary.markdown);
  return first?.kind === "paragraph" ? first.text : null;
}

type Run = { text: string; bold: boolean; name: boolean; at: number };

function nameRuns(text: string, bold: boolean, start: number, pattern: RegExp | null): Run[] {
  if (!pattern) return text === "" ? [] : [{ text, bold, name: false, at: start }];
  let at = start;
  return text.split(pattern).flatMap((part, index) => {
    const run = { text: part, bold, name: index % 2 === 1, at };
    at += part.length;
    return part === "" ? [] : [run];
  });
}

// The token pattern without the global flag, whose `lastIndex` a shared regex would carry over.
const speakerTokens = new RegExp(SPEAKER_TOKEN.source);

function speakerRuns(
  text: string,
  bold: boolean,
  start: number,
  pattern: RegExp | null,
  speakers: readonly Speaker[],
  locale: string | undefined,
): Run[] {
  let at = start;
  return text.split(speakerTokens).flatMap((part, index) => {
    const from = at;
    if (index % 2 === 0) {
      at += part.length;
      return nameRuns(part, bold, from, pattern);
    }
    at += `{{speaker:${part}}}`.length;
    return [{ text: tokenName(part, speakers, locale), bold, name: true, at: from }];
  });
}

/**
 * Inline summary text as runs: **bold** spans and the speakers to highlight. A speaker token
 * shows the speaker's current name; a name written out matches as a whole word, so "Ann" does
 * not light up inside "Annual".
 */
export function inlineRuns(text: string, speakers: readonly Speaker[], locale?: string): Run[] {
  const names = speakers.map((speaker) => speakerDisplayName(speaker, locale));
  const sorted = names.filter((name) => name.trim() !== "").toSorted((a, b) => b.length - a.length);
  const pattern =
    sorted.length > 0
      ? new RegExp(
          `(?<![\\p{L}\\p{N}])(${sorted.map((name) => RegExp.escape(name)).join("|")})(?![\\p{L}\\p{N}])`,
          "u",
        )
      : null;
  let at = 0;
  return text.split(/\*\*(.+?)\*\*/).flatMap((part, index) => {
    const bold = index % 2 === 1;
    const start = at + (bold ? 2 : 0);
    at += part.length + (bold ? 4 : 0);
    return speakerRuns(part, bold, start, pattern, speakers, locale);
  });
}

const voiceTones = ["voice1", "voice2", "voice3", "voice4", "voice5", "voice6"] as const;

/**
 * The dot color a voice is drawn with, the same in the transcript, the notepad and the speaker
 * names: You and Others are grays, each diarized speaker keeps a tone by its place in the meeting.
 */
export type SpeakerTone = "you" | "others" | (typeof voiceTones)[number];

export const speakerToneAt = (index: number): SpeakerTone => voiceTones[index % voiceTones.length]!;

export function speakerTone(voice: Voice, speakers: readonly Speaker[]): SpeakerTone {
  if (voice.source === "mic") return "you";
  const index = speakers.findIndex(({ id }) => id === voice.speakerId);
  return index === -1 ? "others" : speakerToneAt(index);
}

export type TranscriptRow =
  | {
      kind: "speech";
      id: string;
      speaker: string;
      tone: SpeakerTone;
      time: string;
      /** Where a saved line starts, which a summary item jumps to; unconfirmed text has none. */
      startMs?: number;
      text: string;
      final: boolean;
      /** True when the same voice spoke the row before, so the label is left out. */
      continues: boolean;
    }
  | { kind: "marker"; id: string; text: string };

export function transcriptRows(
  lines: readonly TranscriptEntry[],
  speakers: readonly Speaker[],
  locale?: string,
): TranscriptRow[] {
  const rows: TranscriptRow[] = [];
  let lastSpeaker: string | null = null;
  for (const [index, entry] of sortTranscript(lines).entries()) {
    if (entry.kind === "marker") {
      rows.push({
        kind: "marker",
        id: `marker-${index}`,
        text: markerLine(entry, locale),
      });
      lastSpeaker = null;
      continue;
    }
    const speaker = speakerName(entry, speakers, locale);
    rows.push({
      kind: "speech",
      id: entry.id,
      speaker,
      tone: speakerTone(entry, speakers),
      time: clock(entry.startMs),
      startMs: entry.startMs,
      text: entry.text,
      final: true,
      continues: speaker === lastSpeaker,
    });
    lastSpeaker = speaker;
  }
  return rows;
}

/**
 * The row a summary item at `startMs` points at: the line said then, else the last line before
 * it. -1 when the transcript has none.
 */
export function rowAt(rows: readonly TranscriptRow[], startMs: number): number {
  const said = (row: TranscriptRow) => (row.kind === "speech" ? row.startMs : undefined);
  const exact = rows.findIndex((row) => said(row) === startMs);
  if (exact !== -1) return exact;
  return rows.findLastIndex((row) => {
    const at = said(row);
    return at !== undefined && at < startMs;
  });
}

/**
 * Unconfirmed text as gray rows after the transcript, the user's first. The other side is
 * Others: speakers are told apart only after Stop.
 */
export function partialRows(
  partials: Partial<Record<MeetingSource, string>>,
  locale?: string,
): TranscriptRow[] {
  return (["mic", "system"] as const).flatMap((source) => {
    const text = partials[source]?.trim();
    if (!text) return [];
    const mine = source === "mic";
    return [
      {
        kind: "speech",
        id: `partial-${source}`,
        speaker: t(locale, mine ? "meetingsYou" : "meetingsOthers"),
        tone: mine ? "you" : "others",
        time: "",
        text,
        final: false,
        continues: false,
      },
    ];
  });
}

const hitLabels = {
  title: null,
  summary: "meetingsSummary",
  notes: "meetingsMyThoughts",
  transcript: "meetingsTranscript",
} as const satisfies Record<MeetingSearchField, MessageKey | null>;

type SearchResult = { meeting: Meeting; where: string | null; snippet: MeetingSnippet };

/** Hits in main's order, paired with their meetings; a hit for a meeting just deleted drops out. */
export function searchResults(
  meetings: readonly Meeting[],
  hits: readonly MeetingSearchHit[],
  locale?: string,
): SearchResult[] {
  const byId = new Map(meetings.map((meeting) => [meeting.id, meeting]));
  return hits.flatMap(({ id, field, snippet }) => {
    const meeting = byId.get(id);
    const label = hitLabels[field];
    return meeting ? [{ meeting, where: label && t(locale, label), snippet }] : [];
  });
}

export const maxLengthLabels: Record<MaxLength, PlainMessageKey> = {
  "30m": "meetingsMaxLength30m",
  "1h": "meetingsMaxLength1h",
  "2h": "meetingsMaxLength2h",
  "3h": "meetingsMaxLength3h",
};

export const retentionLabels: Record<MeetingRetention, PlainMessageKey> = {
  day: "meetingsRetentionDay",
  week: "meetingsRetentionWeek",
  month: "meetingsRetentionMonth",
  quarter: "meetingsRetentionQuarter",
  halfYear: "meetingsRetentionHalfYear",
  year: "meetingsRetentionYear",
  forever: "meetingsRetentionForever",
};

export function retentionSentence(retention: MeetingRetention, locale?: string): string {
  return retention === "forever"
    ? t(locale, "meetingsRetentionForeverSentence")
    : t(locale, "meetingsRetentionSentence", { period: t(locale, retentionLabels[retention]) });
}

/** How many finished meetings a shorter retention deletes at `now`, counted the way main expires them. */
export function expiredBy(
  meetings: readonly Meeting[],
  retention: MeetingRetention,
  now: number,
): number {
  return meetings.filter(
    (meeting) =>
      meeting.status.kind === "ready" &&
      (endedAt(meeting) ?? meeting.createdAt) + meetingRetentionMs[retention] <= now,
  ).length;
}

const entryKey = (entry: TranscriptEntry) => JSON.stringify(entry);

/**
 * The transcript read from main plus the live lines that arrived while it loaded. A live line the
 * read already holds is left out, so a marker is not doubled and a partial does not come back
 * after its final line.
 */
export function mergeTranscript(
  read: readonly TranscriptEntry[],
  live: readonly TranscriptEntry[],
): TranscriptEntry[] {
  const seen = new Set(read.map(entryKey));
  return [...read, ...live.filter((entry) => !seen.has(entryKey(entry)))];
}
