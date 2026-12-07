import { readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import type { InsertFailure, Outcome } from "../shared/api.ts";
import type { Rewrites } from "../shared/rewrite.ts";
import { POLISH_ID } from "../shared/transforms.ts";

import { idle, step, type CleanupWork, type Session, type SessionEvent } from "./session.ts";

const SPEC = readFileSync(
  new URL("../../../../.claude/skills/verify/statecharts/dictation.tla", import.meta.url),
  "utf8",
);

type Branch = { action: string; from: string[]; to: string[] | "stutter" };

const literals = (set: string) => [...set.matchAll(/"(\w+)"/g)].map((match) => match[1]!);

function readBranch(action: string, body: string, phases: string[]): Branch {
  let rest = body;
  const take = (pattern: RegExp) => {
    const match = rest.match(pattern);
    if (match) rest = rest.replace(match[0], "");
    return match;
  };

  const is = take(/\bphase\s*=\s*"(\w+)"/);
  const isIn = take(/\bphase\s*\\in\s*\{([^}]*)\}/);
  const notIn = take(/\bphase\s*\\notin\s*\{([^}]*)\}/);
  const isNot = take(/\bphase\s*#\s*"(\w+)"/);
  if ([is, isIn, notIn, isNot].filter(Boolean).length > 1) {
    throw new Error(`${action}: more than one phase guard`);
  }
  const excluded = notIn ? literals(notIn[1]!) : isNot ? [isNot[1]!] : [];
  const from = is
    ? [is[1]!]
    : isIn
      ? literals(isIn[1]!)
      : phases.filter((phase) => !excluded.includes(phase));

  let to: Branch["to"] = "stutter";
  const next = take(/\bphase'\s*=\s*"(\w+)"/);
  const someOf = take(/\\E\s+(\w+)\s*\\in\s*\{([^}]*)\}\s*:\s*(?:EndWith|Finish)\(\1\)/);
  const ends = take(/\b(?:EndWith|Finish)\("(\w+)"\)/);
  if ([next, someOf, ends].filter(Boolean).length > 1) {
    throw new Error(`${action}: more than one next phase`);
  }
  if (next?.[1] === "done") {
    const outcome = take(/\boutcome'\s*=\s*"(\w+)"/);
    if (!outcome) throw new Error(`${action}: phase' = "done" without outcome'`);
    to = [`done:${outcome[1]}`];
  } else if (next) to = [next[1]!];
  if (someOf) to = literals(someOf[2]!).map((outcome) => `done:${outcome}`);
  if (ends) to = [`done:${ends[1]}`];

  if (/\b(?:phase|outcome)\b/.test(rest)) {
    throw new Error(`${action}: unread phase or outcome in\n${rest.trim()}`);
  }
  return { action, from, to };
}

function readSpec(source: string) {
  const text = source.replace(/\\\*.*$/gm, "");
  const heads = [...text.matchAll(/^(\w+)(?:\([^)]*\))?\s*==/gm)];
  const definitions = new Map(
    heads.map((head, index) => [
      head[1]!,
      text.slice(head.index + head[0].length, heads[index + 1]?.index ?? text.length),
    ]),
  );
  const next = definitions.get("Next");
  if (next === undefined) throw new Error("dictation.tla has no Next");
  const actions = [...next.matchAll(/\\\/\s*(\w+)/g)].map((match) => match[1]!);
  const phases = [
    ...new Set(
      [...text.matchAll(/\bphase'?\s*(?:=|#|\\in|\\notin)\s*(\{[^}]*\}|"\w+")/g)].flatMap((match) =>
        literals(match[1]!),
      ),
    ),
  ];

  const branches = actions.flatMap((action) => {
    const body = definitions.get(action);
    if (body === undefined) throw new Error(`Next names ${action}, which is not defined`);
    const [prefix, ...nested] = body
      .replace(/\bUNCHANGED\s*(?:<<[\s\S]*?>>|\w+)/g, "")
      .split(/\\\/\s*\/\\/);
    const parts = nested.length === 0 ? [prefix!] : nested.map((part) => `${prefix} ${part}`);
    return parts.map((part) => readBranch(action, part, phases));
  });

  const outcomes = [
    ...new Set(
      branches.flatMap(({ to }) =>
        to === "stutter" ? [] : to.filter((s) => s.startsWith("done:")),
      ),
    ),
  ];
  const states = (phase: string) => (phase === "done" ? outcomes : [phase]);

  const edges = new Set<string>();
  for (const { action, from, to } of branches) {
    if (to === "stutter") continue;
    for (const state of from.flatMap(states)) {
      for (const target of to) if (state !== target) edges.add(`${state} -${action}-> ${target}`);
    }
  }
  return { actions, edges };
}

const model = readSpec(SPEC);

function outcomeState(outcome: Outcome): string {
  switch (outcome.kind) {
    case "notInserted":
      return outcome.reason === "unconfirmed" ? "unconfirmed" : "notInserted";
    case "permissionMissing":
      return "micRefused";
    default:
      return outcome.kind;
  }
}

function modelState(session: Session): string {
  switch (session.phase) {
    case "done":
      return `done:${outcomeState(session.outcome)}`;
    case "copying":
      return session.reason === "unconfirmed" ? "done:unconfirmed" : "done:notInserted";
    default:
      return session.phase;
  }
}

const letGo = ["YouLetGoEarly", "YouLetGo", "YouLetGoTooSoon", "YouLetGoAfterTheMicStopped"];

const ACTIONS_BY_EVENT: Record<SessionEvent["type"], readonly string[]> = {
  hotkeyDown: ["YouPress"],
  toggle: ["YouPress", ...letGo],
  hotkeyUp: letGo,
  hotkeyChord: ["YouPressEscape"],
  cancel: ["YouPressEscape"],
  captureStarted: ["MicRecords"],
  captureFailed: ["MicDoesNotStart", "MicIsRefused"],
  captureStopped: ["MicStopsOnItsOwn"],
  transcript: [
    "HearsWordsCleanupOn",
    "HearsWordsCleanupOff",
    "HearsNothing",
    "LateTranscriptArrives",
  ],
  transcriptFailed: ["TranscriptionFails"],
  cleaned: ["CleanupReturnsText", "CleanupReturnsNothing"],
  cleanupFailed: ["CleanupFails"],
  insertResult: ["AppTakesText", "AppRefusesText", "AppDoesNotAnswer", "LateInsertRefused"],
  copied: [],
  helperExited: ["HelperCrashes"],
  timedOut: ["MicDoesNotStart", "MainGivesUp", "InsertTimesOut"],
  idleTimeout: ["FlowBarClears"],
};

const ENDS_EARLY: readonly SessionEvent["type"][] = [
  "hotkeyChord",
  "cancel",
  "captureFailed",
  "transcriptFailed",
  "helperExited",
  "timedOut",
];
const MOVES_ON = (Object.keys(ACTIONS_BY_EVENT) as SessionEvent["type"][]).filter(
  (type) => !ENDS_EARLY.includes(type),
);
const EARLY_END_SHARE = 0.2;

// dictation.md "What the model leaves out": the helper sends capture.failed only before the
// first audio and capture.stopped before any transcript. Capture.swift has no mid-recording
// mic-fail edge (#503).
const HELPER_NEVER_SENDS: Partial<Record<Session["phase"], readonly SessionEvent["type"][]>> = {
  recording: ["captureFailed", "transcript", "transcriptFailed"],
};

const SEED = 0x5eed;
const WALKS = 3000;
const STEPS = 40;

const NO_REWRITES: Rewrites = { dictionary: [], snippets: [] };
const STYLE: CleanupWork = {
  kind: "style",
  style: { style: "casual", layout: "general" },
  engine: "s1Mini",
  language: "en",
};
const TRANSFORM: CleanupWork = { kind: "transform", transformId: POLISH_ID };
const REFUSALS: (InsertFailure | null)[] = [
  "focusChanged",
  "noFocusedField",
  "secureInput",
  "selectionChanged",
  "failed",
  null,
];

type Random = { next: () => number; pick: <T>(options: readonly T[]) => T };

function seeded(seed: number): Random {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, pick: (options) => options[Math.floor(next() * options.length)]! };
}

function randomEvent(
  type: SessionEvent["type"],
  session: Session,
  fresh: () => string,
  { next, pick }: Random,
): SessionEvent {
  const id = session.phase === "idle" || next() < 0.1 ? "stale" : session.id;
  switch (type) {
    case "hotkeyDown":
    case "toggle":
      return { type, id: fresh(), asr: "ready" };
    case "hotkeyUp":
    case "hotkeyChord":
    case "cancel":
    case "helperExited":
      return { type };
    case "captureFailed":
      return {
        type,
        id,
        reason: pick(["permission", "device", "busy", "unknown"] as const),
      };
    case "transcript":
      return {
        type,
        id,
        text: pick(["", "  ", "hello world"]),
        cleanup: pick([null, STYLE, TRANSFORM]),
        rewrites: NO_REWRITES,
        destination: null,
        copyToClipboard: next() < 0.5,
      };
    case "transcriptFailed":
      return { type, id, reason: pick(["asrUnavailable", "unknown"] as const) };
    case "cleaned":
      return { type, id, text: pick(["", "hello world"]) };
    case "insertResult": {
      const method = pick(["accessibility", "paste", "none"] as const);
      const reason = method !== "none" ? null : next() < 0.5 ? "unconfirmed" : pick(REFUSALS);
      return { type, id, method, reason };
    }
    case "copied":
      return { type, id, ok: next() < 0.5 };
    case "captureStarted":
    case "captureStopped":
    case "cleanupFailed":
    case "timedOut":
    case "idleTimeout":
      return { type, id };
  }
}

type Seen = { from: string; type: SessionEvent["type"]; to: string };

function observeWalks() {
  const random = seeded(SEED);
  let issued = 0;
  const fresh = () => `s${++issued}`;
  const observed = new Map<string, Seen>();
  for (let walk = 0; walk < WALKS; walk++) {
    let session = idle;
    let now = 0;
    for (let changes = 0, tries = 0; changes < STEPS && tries < STEPS * 100; tries++) {
      now += Math.floor(random.next() * 600);
      const ruledOut = HELPER_NEVER_SENDS[session.phase] ?? [];
      const pool = random.next() < EARLY_END_SHARE ? ENDS_EARLY : MOVES_ON;
      const type = random.pick(pool.filter((candidate) => !ruledOut.includes(candidate)));
      const after = step(session, randomEvent(type, session, fresh, random), now).state;
      if (after === session) continue;
      changes++;
      const from = modelState(session);
      const to = modelState(after);
      if (from !== to) observed.set(`${from} -${type}-> ${to}`, { from, type, to });
      session = after;
    }
  }
  return [...observed.values()];
}

const observed = observeWalks();

const explaining = ({ from, type, to }: Seen) =>
  ACTIONS_BY_EVENT[type]
    .map((action) => `${from} -${action}-> ${to}`)
    .filter((edge) => model.edges.has(edge));

describe("session.ts conforms to dictation.tla", () => {
  test("the event table names exactly the actions in Next", () => {
    const mapped = new Set(Object.values(ACTIONS_BY_EVENT).flat());
    expect([...mapped].filter((action) => !model.actions.includes(action)).toSorted()).toEqual([]);
    expect(model.actions.filter((action) => !mapped.has(action)).toSorted()).toEqual([]);
  });

  test("every step session.ts takes is one dictation.tla allows", () => {
    const unexplained = observed
      .filter((seen) => explaining(seen).length === 0)
      .map(({ from, type, to }) => `${from} -${type}-> ${to}`)
      .toSorted();
    expect(unexplained).toEqual([]);
  });

  test("the walk takes every step dictation.tla allows", () => {
    const taken = new Set(observed.flatMap(explaining));
    expect([...model.edges].filter((edge) => !taken.has(edge)).toSorted()).toEqual([]);
  });
});
