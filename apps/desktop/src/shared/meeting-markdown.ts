import { t, type MessageKey, type PlainMessageKey } from "./i18n/catalog.ts";
import {
  foundNothing,
  sortTranscript,
  resolveSpeakerTokens,
  speakerName,
  startedAt,
  taskGroups,
  titleText,
  tokenName,
  type Marker,
  type Meeting,
  type MarkerKind,
  type Speaker,
  type StructuredSummary,
  type Summary,
  type TranscriptEntry,
} from "./meetings.ts";

const markerText = {
  paused: "meetingsMarkerPaused",
  resumed: "meetingsMarkerResumed",
  dictated: "meetingsMarkerDictated",
  gap: "meetingsMarkerAudioLost",
} as const satisfies Record<MarkerKind, MessageKey>;

/** The summary a meeting shows: the ready one, or the one a failed update left in place. */
export function shownSummary({ summary }: Meeting): Summary | null {
  if (summary.kind === "ready") return summary.summary;
  return summary.kind === "failed" ? summary.previous : null;
}

const pad = (value: number) => String(value).padStart(2, "0");

export function clock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutesSeconds = `${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
  return hours > 0 ? `${hours}:${minutesSeconds}` : minutesSeconds;
}

export const markerLine = ({ marker, atMs }: Marker, locale?: string) =>
  t(locale, "meetingsMarkerAt", { marker: t(locale, markerText[marker]), time: clock(atMs) });

const timed = (startMs: number, text: string) => `- [${clock(startMs)}] ${text}`;

const list = (items: readonly { startMs: number; text: string }[]) =>
  items.length === 0 ? [] : [items.map(({ startMs, text }) => timed(startMs, text)).join("\n")];

/** A structured summary as the page shows it: localized headings, every item with its time. */
function structuredMarkdown(
  summary: StructuredSummary,
  speakers: readonly Speaker[],
  locale?: string,
): string {
  const parts = summary.tldr.trim() === "" ? [] : [summary.tldr.trim()];
  if (foundNothing(summary)) parts.push(`*${t(locale, "meetingsSummaryNothingFound")}*`);
  // Each block is a paragraph of its own: a bullet list, or an owner's name and their tasks.
  const section = (heading: PlainMessageKey, blocks: readonly string[]) => {
    if (blocks.length > 0) parts.push(`### ${t(locale, heading)}`, ...blocks);
  };
  section("meetingsSummaryDecisions", list(summary.decisions));
  section(
    "meetingsSummaryActionItems",
    taskGroups(summary.actionItems, speakers).map(({ owner, tasks }) => {
      const name =
        owner === null
          ? t(locale, "meetingsSummaryUnassigned")
          : tokenName(owner, speakers, locale);
      const lines = tasks.map(({ task, due, startMs }) =>
        timed(startMs, due === null ? task : `${task} — ${due}`),
      );
      return [`**${name}**`, ...lines].join("\n");
    }),
  );
  section("meetingsSummaryOpenQuestions", list(summary.openQuestions));
  section(
    "meetingsSummaryTopics",
    list(summary.topics.map(({ title, startMs }) => ({ text: title, startMs }))),
  );
  if (summary.partial) parts.push(`*${t(locale, "meetingsSummaryPartial")}*`);
  return resolveSpeakerTokens(parts.join("\n\n"), speakers, locale);
}

/**
 * The whole meeting as Markdown, for "Copy as Markdown" and "Export .md": title, date, summary,
 * My thoughts, then the transcript. Empty sections are left out.
 */
export function meetingMarkdown(
  meeting: Meeting,
  transcript: readonly TranscriptEntry[],
  format: { locale?: string; timeZone?: string } = {},
): string {
  const sections = [`# ${titleText(meeting, format.locale)}`];
  const at = startedAt(meeting) ?? meeting.createdAt;
  sections.push(
    new Intl.DateTimeFormat(format.locale, {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: format.timeZone,
    }).format(at),
  );
  const summary = shownSummary(meeting);
  if (summary) {
    const markdown =
      "markdown" in summary
        ? resolveSpeakerTokens(summary.markdown, meeting.speakers, format.locale).trim()
        : structuredMarkdown(summary, meeting.speakers, format.locale);
    const note =
      meeting.summary.kind === "failed"
        ? `*${t(format.locale, "meetingsPreviousSummaryFailed")}*\n\n`
        : "";
    sections.push(`## ${t(format.locale, "meetingsSummary")}\n\n${note}${markdown}`);
  }
  if (meeting.notes.trim() !== "") {
    sections.push(`## ${t(format.locale, "meetingsMyThoughts")}\n\n${meeting.notes.trim()}`);
  }
  const lines = sortTranscript(transcript).flatMap((entry) => {
    if (entry.kind === "marker") return [`*${markerLine(entry, format.locale)}*`];
    const text = entry.text.trim();
    return text === ""
      ? []
      : [
          `**${speakerName(entry, meeting.speakers, format.locale)}** (${clock(entry.startMs)}): ${text}`,
        ];
  });
  if (lines.length > 0) {
    sections.push(`## ${t(format.locale, "meetingsTranscript")}\n\n${lines.join("\n\n")}`);
  }
  return `${sections.join("\n\n")}\n`;
}
