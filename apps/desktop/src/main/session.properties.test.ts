import { isDeepStrictEqual } from "node:util";

import fc from "fast-check";
import { describe, test } from "vite-plus/test";

import type { Rewrites } from "../shared/rewrite.ts";
import { POLISH_ID } from "../shared/transforms.ts";

import {
  idle,
  step,
  type CleanupWork,
  type Effect,
  type Session,
  type SessionEvent,
} from "./session.ts";

const fixedSeed = { seed: 20261203, numRuns: 12_000 };

const sessionId = fc.constantFrom("s1", "s2", "s3");
const asr = fc.constantFrom(
  "ready",
  "ready",
  "ready",
  "loading",
  "missing",
  "downloading",
  "failed",
);
const text = fc.constantFrom("hello world", "ship it", "  spaced  ", "", "   ", "my sig");
const NONE: Rewrites = { dictionary: [], snippets: [] };
const SHIP_AND_SIGNATURE: Rewrites = {
  dictionary: [{ id: "d", phrase: "ship", replacement: "SHIP" }],
  snippets: [
    { id: "s", trigger: "my sig", expansion: "Best,\nAda", expansionHtml: null, enabled: true },
  ],
};
const STYLE: CleanupWork = {
  kind: "style",
  style: { style: "formal", layout: "general" },
  engine: "rules",
  language: "en",
};
const TRANSFORM: CleanupWork = { kind: "transform", transformId: POLISH_ID };

const anyEvent: fc.Arbitrary<SessionEvent> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ type: fc.constant("hotkeyDown"), id: sessionId, asr }) },
  { weight: 4, arbitrary: fc.constant({ type: "hotkeyUp" }) },
  { weight: 1, arbitrary: fc.constant({ type: "hotkeyChord" }) },
  { weight: 2, arbitrary: fc.constant({ type: "cancel" }) },
  { weight: 3, arbitrary: fc.record({ type: fc.constant("toggle"), id: sessionId, asr }) },
  { weight: 4, arbitrary: fc.record({ type: fc.constant("captureStarted"), id: sessionId }) },
  {
    weight: 1,
    arbitrary: fc.record({
      type: fc.constant("captureFailed"),
      id: sessionId,
      reason: fc.constantFrom("permission", "device"),
      message: fc.constant("mic failed"),
    }),
  },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("captureStopped"), id: sessionId }) },
  {
    weight: 5,
    arbitrary: fc.record({
      type: fc.constant("transcript"),
      id: sessionId,
      text,
      cleanup: fc.constantFrom(null, STYLE, TRANSFORM),
      rewrites: fc.constantFrom(NONE, SHIP_AND_SIGNATURE),
      destination: fc.constant(null),
      copyToClipboard: fc.boolean(),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      type: fc.constant("transcriptFailed"),
      id: sessionId,
      message: fc.constant("asr failed"),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      type: fc.constant("cleaned"),
      id: sessionId,
      text: fc.constantFrom("Hello world.", "Ship it.", "", "  "),
    }),
  },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("cleanupFailed"), id: sessionId }) },
  {
    weight: 4,
    arbitrary: fc.record({
      type: fc.constant("insertResult"),
      id: sessionId,
      method: fc.constantFrom("accessibility", "paste", "none"),
      reason: fc.constantFrom(null, "failed", "focusChanged", "unconfirmed"),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({ type: fc.constant("copied"), id: sessionId, ok: fc.boolean() }),
  },
  { weight: 1, arbitrary: fc.constant({ type: "helperExited" }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("timedOut"), id: sessionId }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("idleTimeout"), id: sessionId }) },
);

const run = fc.array(
  fc.tuple(
    anyEvent,
    fc.integer({ min: 0, max: 400 }),
    fc.integer({ min: 0, max: 4 }).map((n) => n > 0),
  ),
  { maxLength: 40 },
);

const aimedAt = (event: SessionEvent, live: Session): SessionEvent =>
  "id" in event && event.type !== "hotkeyDown" && event.type !== "toggle" && live.phase !== "idle"
    ? { ...event, id: live.id }
    : event;

function drive(events: [SessionEvent, number, boolean][]) {
  let state = idle;
  let now = 1_000;
  const log = events.map(([template, dt, toLiveSession]) => {
    now += dt;
    const before = state;
    const event = toLiveSession ? aimedAt(template, before) : template;
    const { state: after, effects } = step(before, event, now);
    state = after;
    return { event, before, state: after, effects };
  });
  return { state, log };
}

const commands = (effects: readonly Effect[]) =>
  effects.flatMap((effect) => (effect.type === "send" ? [effect.command] : []));

const startsNewSession = (
  before: Session,
  after: Session,
): after is Extract<Session, { phase: "starting" }> =>
  after.phase === "starting" && before.phase !== "starting";

const helperReleasesMic = (
  event: SessionEvent,
): event is Extract<
  SessionEvent,
  { type: "captureFailed" | "captureStopped" | "transcript" | "transcriptFailed" }
> =>
  event.type === "captureFailed" ||
  event.type === "captureStopped" ||
  event.type === "transcript" ||
  event.type === "transcriptFailed";

const bump = (counts: Map<string, number>, key: string) =>
  counts.set(key, (counts.get(key) ?? 0) + 1);

describe("dictation session under any order of events", () => {
  test("a transcript with words is remembered or still being handled", () => {
    fc.assert(
      fc.property(run, (events) =>
        drive(events).log.every(({ event, state, effects }) => {
          if (event.type !== "transcript") return true;
          const words = event.text.trim();
          if (words === "") return true;
          const remembered = effects.some((e) => e.type === "remember" && e.raw === words);
          const handled =
            (state.phase === "cleaning" ||
              state.phase === "inserting" ||
              state.phase === "copying") &&
            state.id === event.id;
          return remembered || handled;
        }),
      ),
      fixedSeed,
    );
  });

  test("the microphone is never left open once its session is over", () => {
    fc.assert(
      fc.property(run, (events) => {
        const open = new Set<string>();
        return drive(events).log.every(({ event, state, effects }) => {
          if (helperReleasesMic(event)) open.delete(event.id);
          if (event.type === "helperExited") open.clear();
          const sent = commands(effects);
          for (const c of sent) if (c.type === "capture.start") open.add(c.id);
          for (const c of sent)
            if (c.type !== "capture.start" && c.type !== "insert") open.delete(c.id);
          const capturing =
            state.phase === "starting" ||
            state.phase === "recording" ||
            state.phase === "transcribing";
          return [...open].every((owner) => capturing && state.id === owner);
        });
      }),
      fixedSeed,
    );
  });

  test("'inserted' and 'copied' are shown only after the helper said so", () => {
    fc.assert(
      fc.property(run, (events) =>
        drive(events).log.every(({ event, before, state }) => {
          if (state.phase !== "done" || isDeepStrictEqual(before, state)) return true;
          const { outcome } = state;
          if (outcome.kind === "inserted") {
            return (
              event.type === "insertResult" && event.method !== "none" && event.id === state.id
            );
          }
          if (outcome.kind === "notInserted" && outcome.copied) {
            return event.type === "copied" && event.ok;
          }
          return true;
        }),
      ),
      fixedSeed,
    );
  });

  test("a session inserts and reports its words at most once, and never inserts nothing", () => {
    fc.assert(
      fc.property(run, (events) => {
        const inserts = new Map<string, number>();
        const dictated = new Map<string, number>();
        return drive(events).log.every(({ before, state, effects }) => {
          for (const c of commands(effects)) {
            if (c.type !== "insert") continue;
            if (c.output.text === "") return false;
            bump(inserts, c.id);
          }
          for (const e of effects) if (e.type === "dictated") bump(dictated, e.id);
          if (startsNewSession(before, state)) {
            inserts.set(state.id, 0);
            dictated.set(state.id, 0);
          }
          return [...inserts.values(), ...dictated.values()].every((n) => n <= 1);
        });
      }),
      fixedSeed,
    );
  });

  test("a failed cleanup or a stopped helper still delivers the transcript", () => {
    fc.assert(
      fc.property(run, (events) => {
        let spoken = { words: "", copyToClipboard: false };
        return drive(events).log.every(({ event, before, state, effects }) => {
          if (
            event.type === "transcript" &&
            state.phase === "cleaning" &&
            before.phase !== "cleaning"
          ) {
            spoken = { words: event.text.trim(), copyToClipboard: event.copyToClipboard };
          }
          if (before.phase !== "cleaning") return true;
          if (event.type === "cleanupFailed" && event.id === before.id) {
            return commands(effects).some((c) => c.type === "insert" && c.output.text !== "");
          }
          if (event.type !== "helperExited") return true;
          const kept = effects.some((e) => e.type === "dictated" && e.raw === spoken.words);
          const copied = effects.some((e) => e.type === "copy" && e.output.text !== "");
          return kept && (copied || !spoken.copyToClipboard);
        });
      }),
      fixedSeed,
    );
  });

  test("an event for another session never changes this one", () => {
    fc.assert(
      fc.property(run, (events) =>
        drive(events).log.every(({ event, before, state, effects }) => {
          if (!("id" in event) || event.type === "hotkeyDown" || event.type === "toggle")
            return true;
          if (before.phase === "idle" || before.id === event.id) return true;
          return isDeepStrictEqual(before, state) && effects.every((e) => e.type === "remember");
        }),
      ),
      fixedSeed,
    );
  });

  test("every session can end: timeouts and answers lead back to idle", () => {
    fc.assert(
      fc.property(run, (events) => {
        let { state } = drive(events);
        let now = 10_000_000;
        for (let i = 0; i < 12 && state.phase !== "idle"; i++) {
          const { id } = state;
          const next: SessionEvent =
            state.phase === "recording"
              ? { type: "cancel" }
              : state.phase === "cleaning"
                ? { type: "cleanupFailed", id }
                : state.phase === "done"
                  ? { type: "idleTimeout", id }
                  : { type: "timedOut", id };
          now += 1_000;
          state = step(state, next, now).state;
        }
        return state.phase === "idle";
      }),
      fixedSeed,
    );
  });

  test("releasing the key stops or cancels capture in that same step", () => {
    fc.assert(
      fc.property(run, (events) => {
        let pressedWith: SessionEvent["type"] = "hotkeyDown";
        return drive(events).log.every(({ event, before, state, effects }) => {
          if (startsNewSession(before, state)) pressedWith = event.type;
          if (before.phase !== "starting" && before.phase !== "recording") return true;
          const released =
            (event.type === "hotkeyUp" && pressedWith === "hotkeyDown") ||
            (event.type === "toggle" && pressedWith === "toggle");
          if (!released) return true;
          return commands(effects).some(
            (c) => (c.type === "capture.stop" || c.type === "capture.cancel") && c.id === before.id,
          );
        });
      }),
      fixedSeed,
    );
  });

  test("after Escape nothing from that session is inserted", () => {
    fc.assert(
      fc.property(run, (events) => {
        const cancelled = new Set<string>();
        return drive(events).log.every(({ event, before, effects }) => {
          if (event.type === "hotkeyDown" || event.type === "toggle") cancelled.delete(event.id);
          if (
            event.type === "cancel" &&
            (before.phase === "starting" ||
              before.phase === "recording" ||
              before.phase === "transcribing")
          )
            cancelled.add(before.id);
          return commands(effects).every((c) => c.type !== "insert" || !cancelled.has(c.id));
        });
      }),
      fixedSeed,
    );
  });
});
