import { UNASSIGNED } from "./ledger.ts";
import type { MeetingSummaryV2, Speaker, SpeakerId } from "./provider.ts";

/** `startMs` is where the earliest line the item cites starts, which the transcript jumps to. */
export type SummaryPoint = { text: string; startMs: number };
export type SummaryTask = {
  /** `null` is unassigned. */
  owner: SpeakerId | null;
  task: string;
  /** The deadline as it was said; `null` when none was, or it says nothing. */
  due: string | null;
  startMs: number;
};
export type SummaryTopic = { title: string; startMs: number };

/**
 * `MeetingSummaryV2` as the app stores it. Text names speakers with `speakerToken` and reads as a
 * sentence. Evidence is kept as the time it was said: line ids index one run's input, so they
 * mean nothing once the transcript changes.
 */
export type StoredSummary = {
  version: 2;
  tldr: string;
  decisions: readonly SummaryPoint[];
  actionItems: readonly SummaryTask[];
  openQuestions: readonly SummaryPoint[];
  topics: readonly SummaryTopic[];
  partial: boolean;
};

/**
 * How a summary names a speaker: the id, never the name, so a rename shows in the summary without
 * regenerating it. Code writes every token; the model only ever writes plain labels.
 */
export const speakerToken = (id: SpeakerId) => `{{speaker:${id}}}`;

/** Matches `speakerToken`; group 1 is the id. */
export const SPEAKER_TOKEN = /\{\{speaker:([A-Za-z0-9_-]+)\}\}/g;

// "You" in a sentence is as likely the pronoun as the speaker, so the mic's label is never a mention.
const mentionableSpeakers = (speakers: readonly Speaker[]) =>
  speakers.filter(({ id, label }) => id !== "you" && label.trim() !== "");

function mentionTokens(text: string, speakers: readonly Speaker[]): string {
  const named = mentionableSpeakers(speakers).toSorted((a, b) => b.label.length - a.label.length);
  if (named.length === 0) return text;
  const byLabel = new Map(named.map((speaker) => [speaker.label, speaker.id]));
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${named.map(({ label }) => RegExp.escape(label)).join("|")})(?![\\p{L}\\p{N}])`,
    "gu",
  );
  return text.replace(pattern, (label) => speakerToken(byLabel.get(label)!));
}

function asSentence(text: string): string {
  const trimmed = text.trim();
  const first = trimmed.match(/^\p{L}+/u)?.[0] ?? "";
  const cased =
    first === first.toLocaleLowerCase()
      ? trimmed.charAt(0).toLocaleUpperCase() + trimmed.slice(1)
      : trimmed;
  return /[.!?…]["'”’)]*$/u.test(cased) ? cased : `${cased}.`;
}

/** A due of quotes or dashes alone is no deadline, and prints nothing. */
const SAYS_SOMETHING = /[\p{L}\p{N}]/u;

const bullets = (items: readonly SummaryPoint[]) => items.map(({ text }) => `- ${text}`).join("\n");

const pad = (value: number) => String(value).padStart(2, "0");

const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60) % 60;
  const hours = Math.floor(seconds / 3600);
  return `${hours > 0 ? `${hours}:` : ""}${pad(minutes)}:${pad(seconds % 60)}`;
};

/** What the app stores: speakers as tokens, items as sentences, and a due that says nothing left out. */
export function storedSummary(
  summary: MeetingSummaryV2,
  speakers: readonly Speaker[],
): StoredSummary {
  const inline = (text: string) => mentionTokens(text.trim(), speakers);
  const points = (items: readonly { text: string; atMs: number }[]) =>
    items.map(({ text, atMs }) => ({ text: inline(asSentence(text)), startMs: atMs }));
  return {
    version: 2,
    tldr: inline(summary.tldr),
    decisions: points(summary.decisions),
    actionItems: summary.actionItems.map(({ owner, task, due, atMs }) => ({
      owner,
      task: inline(asSentence(task)),
      due: due !== null && SAYS_SOMETHING.test(due) ? inline(due) : null,
      startMs: atMs,
    })),
    openQuestions: points(summary.openQuestions),
    topics: summary.topics.map(({ title, atMs }) => ({ title: inline(title), startMs: atMs })),
    partial: summary.partial,
  };
}

/**
 * The TL;DR paragraph, then `### Decisions`, `### Next Steps` grouped by owner in speaker order
 * with the unassigned last, `### Open Questions` and `### Topics`. A section with nothing in it
 * is left out. Headings are English in every language; the text under them is in the meeting's
 * language. A next step shows when it was taken and its deadline; a topic shows where it starts.
 */
export function renderSummaryMarkdown(
  summary: MeetingSummaryV2,
  speakers: readonly Speaker[],
): string {
  const stored = storedSummary(summary, speakers);
  const owners: (SpeakerId | null)[] = [...speakers.map(({ id }) => id), null];
  const groups = owners.flatMap((owner) => {
    const tasks = stored.actionItems.filter((item) => item.owner === owner);
    if (tasks.length === 0) return [];
    const heading = `**${owner === null ? UNASSIGNED : speakerToken(owner)}**`;
    return [
      [
        heading,
        ...tasks.map(
          ({ task, due, startMs }) =>
            `- [${clock(startMs)}] ${task}${due === null ? "" : ` — ${due}`}`,
        ),
      ].join("\n"),
    ];
  });
  const sections = stored.tldr === "" ? [] : [stored.tldr];
  if (stored.decisions.length > 0) sections.push("### Decisions", bullets(stored.decisions));
  if (groups.length > 0) sections.push("### Next Steps", ...groups);
  if (stored.openQuestions.length > 0) {
    sections.push("### Open Questions", bullets(stored.openQuestions));
  }
  if (stored.topics.length > 0) {
    sections.push(
      "### Topics",
      stored.topics.map(({ title, startMs }) => `- [${clock(startMs)}] ${title}`).join("\n"),
    );
  }
  if (
    stored.tldr === "" &&
    stored.decisions.length + groups.length + stored.openQuestions.length === 0
  ) {
    sections.unshift("No decisions, tasks or open questions were found.");
  }
  if (stored.partial) sections.push("Part of the meeting could not be summarized.");
  return `${sections.join("\n\n")}\n`;
}
