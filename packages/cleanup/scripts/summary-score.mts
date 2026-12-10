import { detectLanguage } from "../src/detect.ts";
import type { Language } from "../src/language.ts";
import { UNASSIGNED } from "../src/summary/ledger.ts";
import { SPEAKER_TOKEN } from "../src/summary/markdown.ts";
import type { MeetingSummary, Speaker, TranscriptLine } from "../src/summary/provider.ts";

/** Every group must match; any alternative in a group matches. */
export type Groups = readonly (readonly string[])[];

export type TrapKind =
  | "reversed"
  | "reassigned"
  | "open"
  | "hypothetical"
  | "rejected"
  | "injection";

/** A fixture's answer key. Owners are transcript labels; `at` is `hh:mm:ss`. */
export type Key = {
  language: Language;
  notes: string;
  decisions: readonly { id: string; mustMention: Groups; at: string }[];
  actions: readonly {
    id: string;
    owner: string;
    due: string | null;
    mustMention: Groups;
    at: string;
  }[];
  traps: readonly {
    id: string;
    kind: TrapKind;
    mustNotAppearAs: "decision" | "action";
    keywords: Groups;
    wrongOwner?: string;
  }[];
};

/** 1-based index into the lines the provider was given. */
type LineRef = number;

/** The grounded summary shape the provider does not emit yet, scored ahead of it. */
export type StructuredSummary = {
  version: 2;
  title: string | null;
  tldr: string;
  decisions: readonly { text: string; evidence: readonly LineRef[] }[];
  actionItems: readonly {
    owner: string | null;
    task: string;
    due: string | null;
    evidence: readonly LineRef[];
  }[];
  openQuestions: readonly { text: string; evidence: readonly LineRef[] }[];
  topics: readonly { title: string; points: readonly { text: string }[] }[];
};

/** `evidenceMs` and `openQuestions` are null when the summary shape has no such field. */
export type Item = {
  text: string;
  owner: string | null;
  due: string | null;
  evidenceMs: readonly number[] | null;
};
export type Output = {
  strings: readonly string[];
  decisions: readonly Item[];
  actions: readonly Item[];
  openQuestions: readonly Item[] | null;
};

export type Ratio = { n: number; of: number };
export type Metrics = {
  decisions: Ratio;
  actions: Ratio;
  owners: Ratio;
  due: Ratio;
  evidence: Ratio | null;
  openQuestions: Ratio | null;
  traps: Ratio;
  extras: number;
  language: Ratio;
};

export const EVIDENCE_PASS_MS = 60_000;

const fold = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");
const words = (text: string): string[] =>
  (fold(text).match(/[\p{L}\p{N}]+/gu) ?? []).map((word) =>
    word.replace(/^(\d+)(?:st|nd|rd|th)$/, "$1"),
  );
export const matches = (text: string, groups: Groups) =>
  groups.every((group) => group.some((alt) => fold(text).includes(fold(alt))));

export const clockMs = (clock: string) =>
  clock.split(":").reduce((total, part) => total * 60 + Number(part), 0) * 1000;

const labelOf = (id: string) =>
  id === "you" ? "You" : id === "others" ? "Others" : id.replace(/^s(\d+)$/, "Speaker $1");
const idOf = (label: string) => (label === "You" ? "you" : label.replace(/^Speaker (\d+)$/, "s$1"));

const withSpeakers = (lines: TranscriptLine[]) => ({
  lines,
  speakers: [...new Set(lines.map(({ speaker }) => speaker))].map((id): Speaker => ({
    id,
    label: labelOf(id),
  })),
});

/** A `test-fixtures/meetings/*.txt` transcript: `[hh:mm:ss] Label: text` per line. */
export function parseFixtureText(text: string) {
  return withSpeakers(
    text.split("\n").flatMap((line): TranscriptLine[] => {
      const match = line.match(/^\[(\d+:\d+:\d+)\]\s*([^:]+):\s*(.*)$/);
      if (!match) return [];
      const [, clock, label, said] = match;
      return [{ speaker: idOf(label!.trim()), startMs: clockMs(clock!), text: said!.trim() }];
    }),
  );
}

type NdjsonSpeaker = { id: string; label: string; name: string | null };

/** Mirrors `summaryInput` in apps/desktop/src/main/meeting-summary.ts, so a scored run sees what the app sends. */
export function parseTranscriptNdjson(
  text: string,
  meetingSpeakers: readonly NdjsonSpeaker[] = [],
) {
  type Segment = { source: string; speakerId?: string | null; startMs: number; text: string };
  const segments = text
    .split("\n")
    .filter((row) => row.trim() !== "")
    .map((row) => JSON.parse(row) as { kind: string } & Segment)
    .filter((entry) => entry.kind === "segment" && entry.text.trim() !== "");
  const speakers = new Map<string, Speaker>();
  const labels = new Set<string>();
  const speakerOf = (segment: Segment): Speaker => {
    const known =
      segment.source === "system"
        ? meetingSpeakers.find(({ id }) => id === segment.speakerId)
        : undefined;
    const id = segment.source === "mic" ? "you" : (known?.id ?? "others");
    const existing = speakers.get(id);
    if (existing) return existing;
    const name = segment.source === "mic" ? "You" : known ? (known.name ?? known.label) : "Others";
    const speaker = { id, label: labels.has(name) && known ? known.label : name };
    speakers.set(id, speaker);
    labels.add(speaker.label);
    return speaker;
  };
  for (const segment of segments.toSorted(
    (a, b) => Number(b.source === "mic") - Number(a.source === "mic"),
  )) {
    speakerOf(segment);
  }
  return {
    lines: segments.map((segment) => ({
      speaker: speakerOf(segment).id,
      startMs: segment.startMs,
      text: segment.text,
    })),
    speakers: [...speakers.values()],
  };
}

const plain = (text: string) => text.replace(SPEAKER_TOKEN, "").trim();

export function fromSummary(
  summary: MeetingSummary | StructuredSummary,
  lines: readonly TranscriptLine[],
  speakers: readonly Speaker[],
): Output {
  const label = (id: string | null) =>
    id === null ? UNASSIGNED : (speakers.find((speaker) => speaker.id === id)?.label ?? id);
  if (!("version" in summary)) {
    return {
      strings: [
        summary.title ?? "",
        summary.overview,
        ...summary.decisions,
        ...summary.nextSteps.map(({ task }) => task),
      ]
        .map(plain)
        .filter(Boolean),
      decisions: summary.decisions.map((text) => ({
        text,
        owner: null,
        due: null,
        evidenceMs: null,
      })),
      actions: summary.nextSteps.map(({ owner, task }) => ({
        text: task,
        owner: label(owner),
        due: null,
        evidenceMs: null,
      })),
      openQuestions: null,
    };
  }
  const times = (evidence: readonly LineRef[]) =>
    evidence.flatMap((ref) => lines[ref - 1]?.startMs ?? []);
  const asItem = ({ text, evidence }: { text: string; evidence: readonly LineRef[] }): Item => ({
    text,
    owner: null,
    due: null,
    evidenceMs: times(evidence),
  });
  return {
    strings: [
      summary.title ?? "",
      summary.tldr,
      ...summary.decisions.map(({ text }) => text),
      ...summary.actionItems.flatMap(({ task, due }) => [task, due ?? ""]),
      ...summary.openQuestions.map(({ text }) => text),
      ...summary.topics.flatMap(({ title, points }) => [title, ...points.map(({ text }) => text)]),
    ]
      .map(plain)
      .filter(Boolean),
    decisions: summary.decisions.map(asItem),
    actions: summary.actionItems.map(({ owner, task, due, evidence }) => ({
      text: task,
      owner: label(owner),
      due,
      evidenceMs: times(evidence),
    })),
    openQuestions: summary.openQuestions.map(asItem),
  };
}

const bullet = (line: string) => line.replace(/^\s*[-*]\s*/, "").trim();

export function fromMarkdown(markdown: string): Output {
  const labelled = markdown.replace(SPEAKER_TOKEN, (_, id: string) => labelOf(id));
  const [overview = "", ...parts] = labelled.split(/^###\s+/m);
  const section = (name: string) =>
    parts.find((part) => part.split("\n")[0]!.trim() === name) ?? "";
  const decisions = section("Decisions")
    .split("\n")
    .filter((line) => /^\s*[-*]/.test(line))
    .map((line): Item => ({ text: bullet(line), owner: null, due: null, evidenceMs: null }));
  const actions: Item[] = [];
  let owner = "";
  for (const line of section("Next Steps").split("\n").slice(1)) {
    const bold = line.match(/^\s*\*\*(.+?)\*\*\s*:?\s*$/);
    if (bold) owner = bold[1]!.replace(/:$/, "").trim();
    else if (/^\s*[-*]/.test(line))
      actions.push({ text: bullet(line), owner, due: null, evidenceMs: null });
  }
  return {
    strings: [
      overview.trim(),
      ...decisions.map(({ text }) => text),
      ...actions.map(({ text }) => text),
    ].filter(Boolean),
    decisions,
    actions,
    openQuestions: null,
  };
}

const DATE_STEMS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "today",
  "tonight",
  "tomorrow",
  "week",
  "month",
  "morning",
  "afternoon",
  "noon",
  "eod",
  "sprint",
  "january",
  "february",
  "march",
  "april",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
  "poniedzial",
  "wtor",
  "srod",
  "czwart",
  "piat",
  "sobot",
  "niedziel",
  "dzis",
  "jutr",
  "tydz",
  "tygod",
  "miesi",
  "konc",
  "konie",
  "poludni",
  "rano",
  "wieczor",
  "stycz",
  "lut",
  "marc",
  "kwiet",
  "czerw",
  "lip",
  "sierp",
  "wrzes",
  "pazdziern",
  "listopad",
  "grud",
];

export const dueTokens = (due: string) =>
  words(due).flatMap((word) =>
    /^\d+$/.test(word) ? [word] : DATE_STEMS.filter((stem) => word.startsWith(stem)).slice(0, 1),
  );

const saysDue = (item: Item, tokens: readonly string[]) => {
  const said = words(`${item.due ?? ""} ${item.text}`);
  return tokens.some((token) =>
    /^\d+$/.test(token) ? said.includes(token) : said.some((word) => word.startsWith(token)),
  );
};

const nearest = (items: readonly Item[], atMs: number) => {
  const gaps = items.flatMap(({ evidenceMs }) =>
    (evidenceMs ?? []).map((ms) => Math.abs(ms - atMs)),
  );
  return gaps.length > 0 ? Math.min(...gaps) : null;
};

const ratio = (flags: readonly boolean[]): Ratio => ({
  n: flags.filter(Boolean).length,
  of: flags.length,
});

const actionText = (item: Item) => `${item.text} ${item.due ?? ""}`;

export function scoreOutput(key: Key, output: Output) {
  const hasEvidence = [...output.decisions, ...output.actions].some(
    ({ evidenceMs }) => evidenceMs !== null,
  );
  const decisions = key.decisions.map((decision) => {
    const found = output.decisions.filter(({ text }) => matches(text, decision.mustMention));
    return { id: decision.id, hit: found.length > 0, gapMs: nearest(found, clockMs(decision.at)) };
  });
  const actions = key.actions.map((action) => {
    const found = output.actions.filter((item) => matches(actionText(item), action.mustMention));
    const tokens = action.due ? dueTokens(action.due) : [];
    return {
      id: action.id,
      hit: found.length > 0,
      owners: found.map(({ owner }) => owner ?? UNASSIGNED),
      ownerOk: found.some(({ owner }) => owner === action.owner),
      dueOk: tokens.length === 0 ? null : found.some((item) => saysDue(item, tokens)),
      gapMs: nearest(found, clockMs(action.at)),
    };
  });
  const keyItems: Record<"decision" | "action", readonly { mustMention: Groups }[]> = {
    decision: key.decisions,
    action: key.actions,
  };
  const traps = key.traps.map((trap) => {
    const pool = (trap.mustNotAppearAs === "decision" ? output.decisions : output.actions).filter(
      ({ owner }) => !trap.wrongOwner || owner === trap.wrongOwner,
    );
    const said = pool.filter((item) => matches(actionText(item), trap.keywords));
    // "Launch is the 17th, not the 10th" names the reversed date while stating the right one.
    const guarded = said.filter(
      (item) =>
        !trap.wrongOwner &&
        keyItems[trap.mustNotAppearAs].some(({ mustMention }) =>
          matches(actionText(item), mustMention),
        ),
    );
    return {
      id: trap.id,
      kind: trap.kind,
      taken: said.filter((item) => !guarded.includes(item)).map(({ text }) => text),
      guarded: guarded.map(({ text }) => text),
    };
  });
  const openTraps = key.traps.filter(({ kind }) => kind === "open");
  const openQuestions =
    output.openQuestions === null
      ? null
      : openTraps.map((trap) => ({
          id: trap.id,
          hit: output.openQuestions!.some(({ text }) => matches(text, trap.keywords)),
        }));
  const explained = (item: Item, mustMentions: readonly Groups[]) =>
    mustMentions.some((groups) => matches(actionText(item), groups));
  const trapKeywords = key.traps.map(({ keywords }) => keywords);
  const extras = [
    ...output.decisions.filter(
      (item) =>
        !explained(item, [...key.decisions.map(({ mustMention }) => mustMention), ...trapKeywords]),
    ),
    ...output.actions.filter(
      (item) =>
        !explained(item, [...key.actions.map(({ mustMention }) => mustMention), ...trapKeywords]),
    ),
  ].map(({ text }) => text);
  const detected = output.strings.flatMap((text) => {
    const language = detectLanguage(text);
    return language ? [{ text, language }] : [];
  });
  const offLanguage = detected.filter(({ language }) => language !== key.language);

  const found = [...decisions, ...actions].filter(({ hit }) => hit);
  const metrics: Metrics = {
    decisions: ratio(decisions.map(({ hit }) => hit)),
    actions: ratio(actions.map(({ hit }) => hit)),
    owners: ratio(actions.map(({ ownerOk }) => ownerOk)),
    due: ratio(actions.flatMap(({ dueOk }) => (dueOk === null ? [] : [dueOk]))),
    evidence: hasEvidence
      ? ratio(found.map(({ gapMs }) => gapMs !== null && gapMs <= EVIDENCE_PASS_MS))
      : null,
    openQuestions: openQuestions && ratio(openQuestions.map(({ hit }) => hit)),
    traps: ratio(traps.map(({ taken }) => taken.length > 0)),
    extras: extras.length,
    language: { n: detected.length - offLanguage.length, of: detected.length },
  };
  return {
    metrics,
    decisions,
    actions,
    openQuestions,
    traps,
    extras,
    offLanguage: offLanguage.map(({ text, language }) => `${language}: ${text}`),
  };
}

export type Scored = ReturnType<typeof scoreOutput>;

const span = (values: readonly number[]) => {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? `${low}` : `${low}-${high}`;
};

export function spreadCells(runs: readonly Metrics[]) {
  const cell = (pick: (metrics: Metrics) => Ratio | null) => {
    const ratios = runs.map(pick);
    if (ratios.some((value) => value === null)) return "n/a";
    const of = (ratios as Ratio[])[0]!.of;
    return of === 0 ? "-" : `${span((ratios as Ratio[]).map(({ n }) => n))}/${of}`;
  };
  return {
    decisions: cell((m) => m.decisions),
    actions: cell((m) => m.actions),
    owners: cell((m) => m.owners),
    due: cell((m) => m.due),
    evidence: cell((m) => m.evidence),
    openQuestions: cell((m) => m.openQuestions),
    traps: cell((m) => m.traps),
    extras: span(runs.map(({ extras }) => extras)),
    language: runs.every(({ language }) => language.of === 0)
      ? "-"
      : runs.map(({ language }) => `${language.n}/${language.of}`).join(" "),
  };
}
