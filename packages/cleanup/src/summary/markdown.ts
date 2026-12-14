import { UNASSIGNED } from "./ledger.ts";
import type { MeetingSummaryV2, Speaker, SpeakerId } from "./provider.ts";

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

const pad = (value: number) => String(value).padStart(2, "0");

const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60) % 60;
  const hours = Math.floor(seconds / 3600);
  return `${hours > 0 ? `${hours}:` : ""}${pad(minutes)}:${pad(seconds % 60)}`;
};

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
  const inline = (text: string) => mentionTokens(text.trim(), speakers);
  const bullets = (items: readonly { text: string }[]) =>
    items.map(({ text }) => `- ${inline(asSentence(text))}`).join("\n");
  const owners: (SpeakerId | null)[] = [...speakers.map(({ id }) => id), null];
  const groups = owners.flatMap((owner) => {
    const tasks = summary.actionItems.filter((item) => item.owner === owner);
    if (tasks.length === 0) return [];
    const heading = `**${owner === null ? UNASSIGNED : speakerToken(owner)}**`;
    return [
      [
        heading,
        ...tasks.map(
          ({ task, due, atMs }) =>
            `- [${clock(atMs)}] ${inline(asSentence(task))}${due && SAYS_SOMETHING.test(due) ? ` — ${inline(due)}` : ""}`,
        ),
      ].join("\n"),
    ];
  });
  const tldr = inline(summary.tldr);
  const sections = tldr === "" ? [] : [tldr];
  if (summary.decisions.length > 0) sections.push("### Decisions", bullets(summary.decisions));
  if (groups.length > 0) sections.push("### Next Steps", ...groups);
  if (summary.openQuestions.length > 0) {
    sections.push("### Open Questions", bullets(summary.openQuestions));
  }
  if (summary.topics.length > 0) {
    sections.push(
      "### Topics",
      summary.topics.map(({ title, atMs }) => `- [${clock(atMs)}] ${inline(title)}`).join("\n"),
    );
  }
  if (
    tldr === "" &&
    summary.decisions.length + groups.length + summary.openQuestions.length === 0
  ) {
    sections.unshift("No decisions, tasks or open questions were found.");
  }
  if (summary.partial) sections.push("Part of the meeting could not be summarized.");
  return `${sections.join("\n\n")}\n`;
}
