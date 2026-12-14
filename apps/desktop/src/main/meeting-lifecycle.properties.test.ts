import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as NodePath from "node:path";
import { isDeepStrictEqual } from "node:util";

import fc from "fast-check";
import { describe, test, vi } from "vite-plus/test";

import type { Meeting, MeetingId, MeetingStatus } from "../shared/meetings.ts";
import { step, type LifecycleConfig, type MeetingEvent } from "./meeting-lifecycle.ts";
import { createMeetingRecorder } from "./meeting-recorder.ts";
import { createMeetingsStore } from "./meetings-store.ts";
import type { HelperCommand } from "./protocol.ts";
import { fixtureText } from "../shared/testing/ui-text.ts";

vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  // Durability is not under test here, and an fsync per store write is most of the recorder runtime.
  const unflushedWriteFile: typeof real.writeFile = (file, data, options) =>
    real.writeFile(
      file,
      data,
      typeof options === "object" ? { ...options, flush: false } : options,
    );
  return { ...real, writeFile: unflushedWriteFile };
});

const fixedSeed = { seed: 20261203, numRuns: 6_000 };
const START = Date.UTC(2026, 11, 3, 9, 0);
const ID = "4f9c2a1e-8b3d-4c5e-9f60-7a1b2c3d4e5f" as MeetingId;

const leg = fc.integer({ min: 0, max: 3 });
const anyEvent: fc.Arbitrary<MeetingEvent> = fc.oneof(
  { weight: 8, arbitrary: fc.constant({ type: "start", id: ID }) },
  { weight: 4, arbitrary: fc.constant({ type: "resume" }) },
  { weight: 4, arbitrary: fc.constant({ type: "pause" }) },
  { weight: 4, arbitrary: fc.constant({ type: "stop" }) },
  { weight: 6, arbitrary: fc.record({ type: fc.constant("captureStarted"), leg }) },
  {
    weight: 1,
    arbitrary: fc.record({
      type: fc.constant("captureFailed"),
      leg,
      message: fc.constant(fixtureText("no microphone")),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      type: fc.constant("captureLost"),
      leg,
      loss: fc.record({
        source: fc.constantFrom("mic", "system"),
        reason: fc.constantFrom("permission", "device"),
      }),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      type: fc.constant("systemAudioMissing"),
      leg,
      reason: fc.constantFrom("permission", "device"),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      type: fc.constant("timer"),
      leg,
      timer: fc.constantFrom("maxLengthWarning", "maxLength", "silenceStop"),
    }),
  },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("silence"), leg }) },
  {
    weight: 4,
    arbitrary: fc.record({ type: fc.constant("drained"), words: fc.constantFrom(0, 3, 10, 40) }),
  },
  { weight: 1, arbitrary: fc.constant({ type: "finalPass", segments: [], speakers: [] }) },
  { weight: 4, arbitrary: fc.constant({ type: "finalized" }) },
  {
    weight: 2,
    arbitrary: fc.record({
      type: fc.constant("finalizeFailed"),
      reason: fc.constantFrom("speakerModels", "other"),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      type: fc.constant("stalled"),
      watch: fc.constantFrom("start", "drain", "finalPass"),
    }),
  },
  { weight: 1, arbitrary: fc.constant({ type: "helperReady" }) },
  { weight: 2, arbitrary: fc.constant({ type: "helperExited" }) },
  { weight: 2, arbitrary: fc.constant({ type: "keep" }) },
  { weight: 1, arbitrary: fc.constant({ type: "discard" }) },
  { weight: 1, arbitrary: fc.constant({ type: "delete" }) },
  { weight: 2, arbitrary: fc.constant({ type: "retryFinalPass" }) },
  { weight: 2, arbitrary: fc.constant({ type: "deleteAudio" }) },
  { weight: 1, arbitrary: fc.constant({ type: "audioDeleteFailed" }) },
  { weight: 2, arbitrary: fc.constant({ type: "generateSummary" }) },
  {
    weight: 1,
    arbitrary: fc.constant({ type: "summaryProgress", progress: { step: 1, total: 3 } }),
  },
  { weight: 2, arbitrary: fc.constant({ type: "summarized" }) },
  { weight: 1, arbitrary: fc.constant({ type: "summaryFailed" }) },
  {
    weight: 1,
    arbitrary: fc.record({
      type: fc.constant("recover"),
      lastAudioAt: fc.integer({ min: 0, max: 4 * 3_600_000 }).map((ms) => START + ms),
      hasAudio: fc.boolean(),
    }),
  },
  { weight: 1, arbitrary: fc.constant({ type: "audioFound" }) },
);

const anyConfig: fc.Arbitrary<LifecycleConfig> = fc.record({
  maxLength: fc.constantFrom("30m", "1h", "2h", "3h"),
  silencePrompt: fc.boolean(),
  openSummaryWhenReady: fc.boolean(),
});

const elapsed = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 0, max: 5_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 0, max: 20 * 60_000 }) },
);

type Run = { config: LifecycleConfig; events: [MeetingEvent, number, boolean][] };

const run: fc.Arbitrary<Run> = fc.record({
  config: anyConfig,
  events: fc.array(
    fc.tuple(
      anyEvent,
      elapsed,
      fc.integer({ min: 0, max: 5 }).map((n) => n > 0),
    ),
    { maxLength: 40, size: "max" },
  ),
});

/** Most helper answers are for the leg that is live; the rest arrive late, for an older one. */
const aimedAt = (event: MeetingEvent, live: Meeting | null): MeetingEvent =>
  live !== null && "leg" in event ? { ...event, leg: live.spans.length } : event;

function drive({ config, events }: Run) {
  let meeting = null as Meeting | null;
  let now = START;
  const log = events.map(([template, dt, toLiveLeg]) => {
    now += dt;
    const before = meeting;
    const event = toLiveLeg ? aimedAt(template, before) : template;
    const { meeting: after, effects } = step(before, event, now, config);
    meeting = after;
    return { event, before, after, effects, now };
  });
  return { meeting, log, config, now };
}

type Kind = MeetingStatus["kind"];

/** The meetings statechart: where each status can go in one step, besides staying put. */
const EDGES: Record<Kind, readonly Kind[]> = {
  starting: ["recording", "paused", "ready", "finishing", "transcribing"],
  recording: ["paused", "finishing", "transcribing"],
  paused: ["starting", "finishing", "transcribing"],
  finishing: ["confirmingShort", "transcribing"],
  confirmingShort: ["transcribing"],
  transcribing: ["ready", "summarizing"],
  summarizing: ["ready", "starting"],
  ready: ["starting", "summarizing", "transcribing"],
};

const FINISHED: ReadonlySet<Kind> = new Set(["ready", "summarizing"]);

/** What moves a meeting on toward Ready without new speech: a watchdog, Stop, or Keep. */
function towardReady({ status }: Meeting): MeetingEvent {
  switch (status.kind) {
    case "starting":
      return { type: "stalled", watch: "start" };
    case "recording":
    case "paused":
      return { type: "stop" };
    case "finishing":
      return { type: "stalled", watch: "drain" };
    case "transcribing":
      return { type: "stalled", watch: status.step === "draining" ? "drain" : "finalPass" };
    case "summarizing":
      return { type: "summaryFailed" };
    case "confirmingShort":
    case "ready":
      return { type: "keep" };
  }
}

describe("meeting lifecycle under any order of events", () => {
  test("the runs reach every status and both audio states", () => {
    const statuses = new Set<string>();
    const audio = new Set<string>();
    for (const sample of fc.sample(run, { seed: fixedSeed.seed, numRuns: 2_000 })) {
      for (const { after } of drive(sample).log) {
        if (after === null) continue;
        statuses.add(after.status.kind);
        audio.add(after.audio.kind);
      }
    }
    const missing = [...Object.keys(EDGES), "present", "deleting"].filter(
      (seen) => !statuses.has(seen) && !audio.has(seen),
    );
    if (missing.length > 0) throw new Error(`never reached: ${missing.join(", ")}`);
  });

  test("an answer for another leg never changes the meeting", () => {
    fc.assert(
      fc.property(run, (r) =>
        drive(r).log.every(({ event, before, after, effects }) => {
          if (before === null || !("leg" in event) || event.leg === before.spans.length)
            return true;
          return after === before && effects.length === 0;
        }),
      ),
      fixedSeed,
    );
  });

  test("capture starts only on Start or Resume, and Recording only once the helper says so", () => {
    fc.assert(
      fc.property(run, (r) =>
        drive(r).log.every(({ event, before, after, effects }) => {
          const asksCapture = effects.some((e) => e.type === "startCapture");
          if (asksCapture && event.type !== "start" && event.type !== "resume") return false;
          if (after?.status.kind !== "recording" || before?.status.kind === "recording")
            return true;
          return (
            event.type === "captureStarted" &&
            before?.status.kind === "starting" &&
            event.leg === before.spans.length
          );
        }),
      ),
      fixedSeed,
    );
  });

  test("leaving Recording stops capture unless the capture already ended", () => {
    fc.assert(
      fc.property(run, (r) =>
        drive(r).log.every(({ event, before, after, effects }) => {
          if (before?.status.kind !== "recording" || after?.status.kind === "recording")
            return true;
          const captureEnded =
            event.type === "captureFailed" ||
            event.type === "captureLost" ||
            event.type === "helperExited" ||
            event.type === "recover";
          return (
            captureEnded || effects.some((e) => e.type === "stopCapture" || e.type === "delete")
          );
        }),
      ),
      fixedSeed,
    );
  });

  test("audio leaves only after the final pass, and a delete owed is never forgotten", () => {
    fc.assert(
      fc.property(run, (r) =>
        drive(r).log.every(({ before, after, effects }) => {
          const asksDelete = effects.some((e) => e.type === "deleteAudio");
          if (after === null) return !asksDelete;
          const finished = FINISHED.has(after.status.kind);
          if (after.audio.kind !== "present" && !finished) return false;
          if (after.status.kind === "ready" && after.audio.kind === "present")
            if (after.finalPassFailed === null) return false;
          if (before?.audio.kind === "deleting" && after.audio.kind !== "deleting") return false;
          return !asksDelete || after.audio.kind === "deleting";
        }),
      ),
      fixedSeed,
    );
  });

  test("a meeting leaves only through a delete, and one that recorded only when the user asks", () => {
    fc.assert(
      fc.property(run, (r) =>
        drive(r).log.every(({ event, before, after, effects }) => {
          if (before === null || after !== null) return true;
          const deletes = effects.filter((e) => e.type === "delete").length;
          if (deletes !== 1) return false;
          const byUser = event.type === "delete" || event.type === "discard";
          const neverRecorded = before.status.kind === "starting" && before.status.from === "new";
          return byUser || (neverRecorded && before.spans.length === 0);
        }),
      ),
      fixedSeed,
    );
  });

  test("recorded spans are only appended, one per leg, and never run backwards", () => {
    fc.assert(
      fc.property(run, (r) =>
        drive(r).log.every(({ before, after }) => {
          if (before === null || after === null) return true;
          const kept = isDeepStrictEqual(after.spans.slice(0, before.spans.length), before.spans);
          const grown = after.spans.length - before.spans.length;
          const legOpen = before.status.kind === "recording" || before.status.kind === "starting";
          return (
            kept &&
            (grown === 0 || (grown === 1 && legOpen)) &&
            after.spans.every(({ startedAt, endedAt }) => endedAt >= startedAt)
          );
        }),
      ),
      fixedSeed,
    );
  });

  test("status moves only along the statechart's edges", () => {
    fc.assert(
      fc.property(run, (r) =>
        drive(r).log.every(({ before, after }) => {
          if (after === null) return true;
          if (before === null)
            return after.status.kind === "starting" && after.status.from === "new";
          const from = before.status.kind;
          const to = after.status.kind;
          return from === to || EDGES[from].includes(to);
        }),
      ),
      fixedSeed,
    );
  });

  test("Stop, Delete and a relaunch's recovery each do nothing more the second time", () => {
    fc.assert(
      fc.property(run, fc.boolean(), (r, hasAudio) => {
        const { log, config } = drive(r);
        return log.every(({ after, now }) => {
          const twice = (event: MeetingEvent) => {
            const first = step(after, event, now, config);
            const second = step(first.meeting, event, now, config);
            return isDeepStrictEqual(second.meeting, first.meeting) && second.effects.length === 0;
          };
          const recovered = (meeting: Meeting | null) =>
            step(meeting, { type: "recover", lastAudioAt: now, hasAudio }, now, config).meeting;
          const once = recovered(after);
          return (
            twice({ type: "stop" }) &&
            twice({ type: "delete" }) &&
            isDeepStrictEqual(recovered(once), once)
          );
        });
      }),
      fixedSeed,
    );
  });

  test("every meeting finishes once watchdogs fire and the user stops it", () => {
    fc.assert(
      fc.property(run, (r) => {
        let { meeting, now } = drive(r);
        for (let i = 0; i < 8 && meeting !== null && meeting.status.kind !== "ready"; i++) {
          now += 1_000;
          meeting = step(meeting, towardReady(meeting), now, r.config).meeting;
        }
        return meeting === null || meeting.status.kind === "ready";
      }),
      fixedSeed,
    );
  });
});

type Answer = "started" | "failed" | "lost";
type Op =
  | { kind: "pause" | "resume" | "stop" | "remove" }
  | { kind: "answer"; answer: Answer; to: "last" | "older"; pick: number; leavesFiles: boolean }
  | { kind: "resumeWhileAnswering"; answer: Answer };

const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 4, arbitrary: fc.constant({ kind: "pause" as const }) },
  { weight: 5, arbitrary: fc.constant({ kind: "resume" as const }) },
  { weight: 1, arbitrary: fc.constant({ kind: "stop" as const }) },
  { weight: 1, arbitrary: fc.constant({ kind: "remove" as const }) },
  {
    weight: 6,
    arbitrary: fc.record({
      kind: fc.constant("answer" as const),
      answer: fc.constantFrom<Answer>("started", "started", "failed", "lost"),
      to: fc.constantFrom("last", "older"),
      pick: fc.nat({ max: 7 }),
      leavesFiles: fc.boolean(),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant("resumeWhileAnswering" as const),
      answer: fc.constantFrom<Answer>("started", "failed", "lost"),
    }),
  },
);

/** Where each `meeting.start` is in the helper's answers: one Started or Failed, then maybe Lost. */
type Start = { start: number | undefined; state: "open" | "started" | "closed" };

const answerTo = (answer: Answer, start: Start) =>
  (answer === "lost" ? start.state === "started" : start.state === "open") ? answer : null;

type RecorderScript = { firstStartAnswered: boolean; ops: Op[] };

const recorderScript: fc.Arbitrary<RecorderScript> = fc.record({
  firstStartAnswered: fc.integer({ min: 0, max: 3 }).map((n) => n > 0),
  ops: fc.array(op, { maxLength: 24, size: "max" }),
});

const fail = (why: string): never => {
  throw new Error(why);
};

async function recorderRun({ firstStartAnswered, ops }: RecorderScript) {
  const dir = await mkdtemp(NodePath.join(tmpdir(), "voice-meeting-props-"));
  const store = createMeetingsStore({ dir, log: () => {}, onChange: () => {}, now: () => START });
  const sent: HelperCommand[] = [];
  let whileSendingStart: (() => void) | null = null;
  const recorder = createMeetingRecorder({
    store,
    dir,
    send: (command) => {
      sent.push(command);
      return true;
    },
    capture: () => {
      whileSendingStart?.();
      whileSendingStart = null;
      return { language: "en", microphone: null };
    },
    systemAudioSupported: () => true,
    onTranscript: () => {},
    onNotice: () => {},
    summarizer: {
      summarizeMeeting: async () => ({ ok: true }),
      generateTitle: async () => ({ ok: true, title: null }),
    },
    voices: {
      recognizing: () => false,
      people: async () => [],
      save: async () => {},
      matched: async () => {},
    },
    log: () => {},
    now: () => START,
  });
  const settle = async () => {
    for (let round = 0; round < 5; round += 1) {
      await recorder.settled();
      await store.settled();
      await new Promise((resolve) => setImmediate(resolve));
    }
  };

  try {
    const started = await recorder.start();
    if (started.kind !== "ok") return fail("the first start was refused");
    const { id } = started;
    const folder = NodePath.join(dir, id);
    const starts: Start[] = [];
    const sync = () => {
      const sentStarts = sent.filter((command) => command.type === "meeting.start");
      for (const command of sentStarts.slice(starts.length))
        starts.push({ start: command.start, state: "open" });
    };
    sync();

    const emit = (index: number, kind: Answer) => {
      const target = starts[index];
      const answer = target && answerTo(kind, target);
      if (!target || !answer) return false;
      target.state = answer === "started" ? "started" : "closed";
      const start = target.start as number;
      recorder.onHelperEvent(
        answer === "started"
          ? { type: "meeting.started", id, start, atMs: 0, mic: "active", system: "active" }
          : answer === "failed"
            ? { type: "meeting.failed", id, start, message: "the microphone was busy" }
            : { type: "meeting.lost", id, start, source: "mic", reason: "device" },
      );
      return true;
    };
    const deliver = async (index: number, kind: Answer, leavesFiles: boolean) => {
      if (!starts[index] || !answerTo(kind, starts[index])) return false;
      if (leavesFiles && kind !== "lost") {
        await mkdir(folder, { recursive: true });
        await writeFile(NodePath.join(folder, "mic.pcm"), Buffer.alloc(3_200));
      }
      emit(index, kind);
      await settle();
      return true;
    };
    if (firstStartAnswered) await deliver(0, "started", false);

    for (const next of ops) {
      const before = store.get(id);
      const sentBefore = sent.length;
      switch (next.kind) {
        case "pause":
          await recorder.pause(id);
          break;
        case "resume":
          await recorder.resume(id);
          break;
        case "stop": {
          await recorder.stop(id);
          await settle();
          const once = { status: store.get(id)?.status, sent: sent.length };
          await recorder.stop(id);
          await settle();
          if (!isDeepStrictEqual(store.get(id)?.status, once.status) || sent.length !== once.sent)
            fail("a second Stop changed the meeting");
          break;
        }
        case "remove": {
          await recorder.remove(id);
          await settle();
          if (store.get(id) !== null) fail("Delete left the meeting");
          const once = sent.length;
          await recorder.remove(id);
          await settle();
          if (sent.length !== once) fail("a second Delete asked the helper for more");
          break;
        }
        case "answer": {
          const older = starts.flatMap((start, i) =>
            i < starts.length - 1 && answerTo(next.answer, start) ? [i] : [],
          );
          const index =
            next.to === "last" ? starts.length - 1 : older[next.pick % Math.max(1, older.length)];
          if (index === undefined || !(await deliver(index, next.answer, next.leavesFiles))) break;
          const stale = index !== starts.length - 1;
          if (stale && before !== null) {
            if (!isDeepStrictEqual(store.get(id)?.status, before.status))
              fail(`an answer to start ${index} of ${starts.length} moved the meeting`);
            if (sent.length !== sentBefore)
              fail(`an answer to start ${index} of ${starts.length} sent a command`);
          }
          break;
        }
        case "resumeWhileAnswering": {
          const index = starts.length - 1;
          whileSendingStart = () => emit(index, next.answer);
          await recorder.resume(id);
          whileSendingStart = null;
          await settle();
          sync();
          const resumed = starts.length - 1 > index && starts.at(-1)?.state === "open";
          if (resumed && store.get(id)?.status.kind !== "starting")
            fail(`an answer to start ${index} that landed while the next was sent ended it`);
          break;
        }
      }
      await settle();
      sync();

      const meeting = store.get(id);
      if (meeting?.status.kind === "recording" && starts.at(-1)?.state !== "started")
        fail("Recording while the helper has not started the last start");
      if (meeting === null && existsSync(folder)) fail("a deleted meeting's folder is still there");
    }
    return true;
  } finally {
    recorder.dispose();
    vi.clearAllTimers();
    await rm(dir, { recursive: true, force: true });
  }
}

describe("meeting recorder under any order of commands and helper answers", () => {
  test("late answers never move the meeting, and Stop and Delete settle the same way twice", async () => {
    // Watchdogs never fire here; faking them keeps a finished run from saving into its deleted dir.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      await fc.assert(fc.asyncProperty(recorderScript, recorderRun), {
        seed: fixedSeed.seed,
        numRuns: 300,
      });
    } finally {
      vi.useRealTimers();
    }
  }, 120_000);
});
