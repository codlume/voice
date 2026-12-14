// Scores a meeting transcript against the fixture's `<prefix>-turns.json`. Each mic line's words
// are claimed by the turns it overlaps in time, longest contiguous run first and the user's turns on
// a tie, so an echo line that repeats the user's repeat-back is still claimed by the system turn it
// copies whole. Words no user turn claims are stray; stray words a system turn claims are echo. A
// system turn claims runs of two or more words, since one shared word ("the", "w") is coincidence.

/** @import { Speaker } from "../../../../apps/desktop/src/shared/meetings.ts" */
/** @import { StoredSummary } from "../../../../packages/cleanup/src/summary/markdown.ts" */

const MARGIN_MS = 1000;

const meetingWords = (text) =>
  text
    .normalize("NFC")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

const overlaps = (a, b, margin) => a.startMs <= b.endMs + margin && a.endMs >= b.startMs - margin;

const unclaimed = (text) => meetingWords(text).map((word) => ({ word, claimed: false }));

function longestRun(heard, spoken) {
  let best = { length: 0, heardAt: 0, spokenAt: 0 };
  let previous = Array.from({ length: spoken.length + 1 }, () => 0);
  for (const [i, a] of heard.entries()) {
    const row = [0];
    for (const [j, b] of spoken.entries()) {
      const length = !a.claimed && !b.claimed && a.word === b.word ? (previous[j] ?? 0) + 1 : 0;
      row.push(length);
      if (length > best.length)
        best = { length, heardAt: i + 1 - length, spokenAt: j + 1 - length };
    }
    previous = row;
  }
  return best;
}

const claimed = (turn) => turn.words.filter((word) => word.claimed).length;

const tally = (turns) => ({
  kept: turns.reduce((sum, turn) => sum + claimed(turn), 0),
  total: turns.reduce((sum, turn) => sum + turn.words.length, 0),
});

export function scoreMeeting(turns, segments) {
  const spoken = turns.map((turn) => ({ ...turn, words: unclaimed(turn.text) }));
  const user = spoken.filter((turn) => turn.source === "mic");
  const system = spoken.filter((turn) => turn.source === "system");
  let unmatched = 0;
  const lines = segments
    .filter((segment) => segment.source === "mic")
    .toSorted((a, b) => a.startMs - b.startMs);
  for (const line of lines) {
    const heard = unclaimed(line.text);
    const candidates = [...user, ...system].filter((turn) => overlaps(line, turn, MARGIN_MS));
    for (;;) {
      let best;
      for (const turn of candidates) {
        const run = longestRun(heard, turn.words);
        const floor = turn.source === "system" ? 2 : 1;
        if (run.length >= floor && run.length > (best?.run.length ?? 0)) best = { turn, run };
      }
      if (!best) break;
      for (let k = 0; k < best.run.length; k++) {
        heard[best.run.heardAt + k].claimed = true;
        best.turn.words[best.run.spokenAt + k].claimed = true;
      }
    }
    unmatched += heard.filter((word) => !word.claimed).length;
  }
  const echoWords = tally(system).kept;
  return {
    userTurns: user.length,
    userWords: tally(user),
    doubleTalkWords: tally(user.filter((turn) => system.some((other) => overlaps(turn, other, 0)))),
    userTurnsLost: user
      .filter((turn) => claimed(turn) < 0.6 * turn.words.length)
      .map((turn) => turn.text),
    echoKept: system.filter((turn) => claimed(turn) > 0).map((turn) => turn.text),
    echoWords,
    strayWords: unmatched + echoWords,
  };
}

const overlapMs = (a, b) => Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs);

const fold = (text) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");

const majority = (words) =>
  Object.entries(words).reduce((best, entry) => (entry[1] > best[1] ? entry : best));

/** @param {Speaker} speaker */
const nameOf = ({ naming }) => (naming.kind === "unnamed" ? null : naming.name.trim() || null);

/** @param {Speaker} speaker */
export const speakerLine = (speaker) => {
  const name = nameOf(speaker);
  const mark = speaker.naming.kind === "suggested" ? " (suggested)" : "";
  return `${speaker.id}: ${name ? name + mark : speaker.label}`;
};

/** @param {readonly Speaker[]} speakers */
export function scoreSpeakers(turns, segments, speakers) {
  const system = turns.filter((turn) => turn.source === "system");
  const clusters = {};
  let total = 0;
  for (const segment of segments.filter(({ source }) => source === "system")) {
    const words = meetingWords(segment.text).length;
    total += words;
    let truth;
    for (const turn of system)
      if (overlapMs(segment, turn) > (truth ? overlapMs(segment, truth) : 0)) truth = turn;
    if (!segment.speakerId || !truth || words === 0) continue;
    const cluster = (clusters[segment.speakerId] ??= { speaker: "", words: {} });
    cluster.words[truth.speaker] = (cluster.words[truth.speaker] ?? 0) + words;
    cluster.speaker = majority(cluster.words)[0];
  }
  /** @type {Record<"right" | "wrong" | "missing", string[]>} */
  const names = { right: [], wrong: [], missing: [] };
  for (const speaker of speakers) {
    const { id } = speaker;
    const label = clusters[id]?.speaker;
    const expected = label && !/^(you|other|speaker \d+)$/i.test(label) ? label : null;
    const given = nameOf(speaker);
    const shown = speakerLine(speaker);
    if (given && expected && fold(given) === fold(expected)) names.right.push(shown);
    else if (given) names.wrong.push(`${shown}, expected ${expected ?? "none"}`);
    else if (expected) names.missing.push(`${id}: expected ${expected}`);
  }
  return {
    expected: new Set(system.map((turn) => turn.speaker)).size,
    found: Object.keys(clusters).length,
    rightClusterWords: {
      kept: Object.values(clusters).reduce((sum, cluster) => sum + majority(cluster.words)[1], 0),
      total,
    },
    clusters,
    names,
  };
}

const matches = (line, groups) =>
  groups.every((group) => group.some((alt) => fold(line).includes(fold(alt))));

function sections(markdown, speakerOf) {
  const parts = markdown.split(/^###\s+/m).slice(1);
  const section = (name) => parts.find((part) => part.split("\n")[0].trim() === name) ?? "";
  const decisions = section("Decisions")
    .split("\n")
    .filter((line) => /^\s*[-*]/.test(line));
  const actions = [];
  let owner = "";
  for (const line of section("Next Steps").split("\n").slice(1)) {
    const bold = line.match(/^\s*\*\*(.+?)\*\*\s*:?\s*$/);
    if (bold) {
      owner = bold[1].replace(/:$/, "").trim();
      const token = owner.match(/^\{\{speaker:([A-Za-z0-9_-]+)\}\}$/);
      if (token) owner = speakerOf(token[1]) ?? owner;
    } else if (/^\s*[-*]/.test(line)) actions.push({ owner, line });
  }
  return { decisions, actions };
}

const pad = (value) => String(value).padStart(2, "0");

/** The time the markdown summary printed before each next step, as `renderSummaryMarkdown` writes it. */
const clock = (ms) => {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60) % 60;
  const hours = Math.floor(seconds / 3600);
  return `${hours > 0 ? `${hours}:` : ""}${pad(minutes)}:${pad(seconds % 60)}`;
};

/**
 * The lines `sections` would read from this summary rendered as markdown. An action line keeps the
 * time and the ` — due` the markdown printed: a key alternative such as "12" or "2:00" can match
 * the time, and both kinds of summary must score alike.
 * @param {StoredSummary} summary
 */
const storedSections = (summary, speakerOf) => ({
  decisions: summary.decisions.map(({ text }) => `- ${text}`),
  actions: summary.actionItems.map(({ owner, task, due, startMs }) => ({
    owner: owner === null ? "Unassigned" : (speakerOf(owner) ?? `{{speaker:${owner}}}`),
    line: `- [${clock(startMs)}] ${task}${due === null ? "" : ` — ${due}`}`,
  })),
});

const hits = (items, field) => ({
  kept: items.filter((item) => item[field]).length,
  total: items.length,
});

/** @param {string | StoredSummary} summary markdown from before summaries were structured, or a structured one */
export function scoreSummary(key, summary, speakerOf) {
  const s =
    typeof summary === "string" ? sections(summary, speakerOf) : storedSections(summary, speakerOf);
  const decisions = key.decisions.map((d) => ({
    id: d.id,
    hit: s.decisions.some((line) => matches(line, d.mustMention)),
  }));
  const actions = key.actions.map((a) => {
    const found = s.actions.filter(({ line }) => matches(line, a.mustMention));
    return {
      id: a.id,
      hit: found.length > 0,
      owner: found.some(({ owner }) => owner === a.owner),
      owners: found.map(({ owner }) => owner),
    };
  });
  return {
    decisions: hits(decisions, "hit"),
    actions: hits(actions, "hit"),
    owners: hits(actions, "owner"),
    missed: [...decisions, ...actions].filter(({ hit }) => !hit).map(({ id }) => id),
    wrongOwner: actions
      .filter(({ hit, owner }) => hit && !owner)
      .map(({ id, owners }) => `${id}: ${owners.join("|")}`),
  };
}
