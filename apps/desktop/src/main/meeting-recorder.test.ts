import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as NodePath from "node:path";

import * as Schema from "effect/Schema";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import type {
  Meeting,
  MeetingId,
  MeetingNotice,
  PersonId,
  SpeakerId,
  TranscriptEntry,
} from "../shared/meetings.ts";
import { ABORT_GRACE_MS, createEngineProcess, serveEngine } from "./engine-process.ts";
import { maxLengthWarningMs, SILENCE_PROMPT_MS, SILENCE_STOP_MS } from "./meeting-lifecycle.ts";
import type { FinalSegment, FinalSpeaker } from "./meeting-final-pass.ts";
import {
  createMeetingRecorder,
  START_TIMEOUT_MS,
  TRANSCRIBE_IDLE_MS,
  type MeetingRecorderDeps,
} from "./meeting-recorder.ts";
import { createMeetingSummarizer } from "./meeting-summary.ts";
import { createMeetingVoices } from "./meeting-voices.ts";
import { createMeetingsStore, type MeetingsStore } from "./meetings-store.ts";
import { addExemplar, newPerson, openPeopleStore } from "./people-store.ts";
import type { HelperCommand, HelperEvent } from "./protocol.ts";
import type { ExemplarId } from "./voice-match.ts";

const disk = vi.hoisted(() => ({
  nextAudioDelete: "works" as "works" | "throws" | "hangs",
  nextFolderDelete: "works" as "works" | "removesMicThenThrows" | "hangs",
  onHang: () => {},
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  const meetingFolder = /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const faultyRm: typeof real.rm = async (path, options) => {
    const folderFault = disk.nextFolderDelete;
    if (folderFault !== "works" && options?.recursive && meetingFolder.test(String(path))) {
      disk.nextFolderDelete = "works";
      if (folderFault === "hangs") {
        disk.onHang();
        return new Promise(() => {});
      }
      await real.rm(`${String(path)}/mic.pcm`, { force: true });
      throw new Error("EBUSY");
    }
    const fault = disk.nextAudioDelete;
    if (fault === "works" || !String(path).endsWith("mic.pcm")) return real.rm(path, options);
    disk.nextAudioDelete = "works";
    return fault === "hangs" ? new Promise(() => {}) : Promise.reject(new Error("EBUSY"));
  };
  // Durability is not under test here, and an fsync per store write is most of this file's runtime.
  const unflushedWriteFile: typeof real.writeFile = (file, data, options) =>
    real.writeFile(
      file,
      data,
      typeof options === "object" ? { ...options, flush: false } : options,
    );
  return { ...real, rm: faultyRm, writeFile: unflushedWriteFile };
});

const START = Date.UTC(2026, 9, 31, 9, 0);
const TEN_WORDS = "we agreed to ship the beta on friday after review";
const FINAL_PASS: FinalSegment[] = [
  { source: "mic", startMs: 0, endMs: 1800, text: "We agreed to ship the beta", speaker: null },
];
const AUDIO = ["mic.pcm", "system.pcm", "audio.json"];

const summarizerInto = (summarized: MeetingId[]): MeetingRecorderDeps["summarizer"] => ({
  summarizeMeeting: async (id) => {
    summarized.push(id);
    return { ok: true };
  },
  generateTitle: async () => ({ ok: true, title: null }),
});

const StepSchema = Schema.Struct({
  type: Schema.Literal("step"),
  id: Schema.Int,
  name: Schema.Literals(["title", "summary"]),
});
const decodeStep = Schema.decodeUnknownOption(StepSchema);
const GENERATED_TITLE = "Beta Launch Plan";

/**
 * The real summarizer and model-process client over an in-memory model process. Like the real
 * process it runs one step at a time, and a cancelled step stops only when its current batch
 * ends. Batches end once the test calls `endBatch`.
 */
async function summaryModelProcess() {
  let toProcess: ((data: unknown) => void) | undefined;
  let toMain: ((message: unknown) => void) | undefined;
  let alive = true;
  const deliver = (send: () => void) => queueMicrotask(() => alive && send());
  const started = Promise.withResolvers<void>();
  const batch = Promise.withResolvers<void>();
  let turn = Promise.resolve();

  serveEngine(
    {
      on: (_event, listener) => (toProcess = (data) => listener({ data })),
      postMessage: (reply) => deliver(() => toMain?.(reply)),
    },
    {
      name: "summary model",
      create: () => ({ load: async () => {}, dispose: async () => {} }),
      decodeWork: decodeStep,
      work: (_engine, { name }, signal) => {
        const ran = turn.then(async () => {
          signal.throwIfAborted();
          started.resolve();
          await batch.promise;
          signal.throwIfAborted();
          return name;
        });
        turn = ran.then(
          () => {},
          () => {},
        );
        return ran;
      },
    },
  );
  const model = createEngineProcess<typeof StepSchema.Type, string>({
    name: "summary model",
    stoppedMessage: () => "The summary model stopped unexpectedly.",
    modelPath: "/models/summary.gguf",
    fork: (events) => {
      toMain = events.message;
      return {
        postMessage: (message) => deliver(() => toProcess?.(message)),
        kill: () => (alive = false),
      };
    },
    decodeResult: Schema.decodeUnknownOption(Schema.String),
    onLost: () => {},
  });
  await model.load();
  const step = (name: "title" | "summary", signal: AbortSignal) =>
    model.run((id) => ({ type: "step", id, name }), signal);

  return {
    stepStarted: started.promise,
    endBatch: batch.resolve,
    summarizer: (store: MeetingsStore) =>
      createMeetingSummarizer({
        store,
        model: {
          onDisk: () => true,
          refresh: async () => {},
          generate: async () => ({ ok: false, failure: { kind: "timedOut" } }),
        },
        provider: {
          async summarize({ title, signal }) {
            await step("summary", signal);
            if (title === "generate") await step("title", signal);
            return {
              ok: true,
              summary: {
                version: 2,
                language: "en",
                title: title === "generate" ? GENERATED_TITLE : null,
                tldr: "The beta ships on Friday after review.",
                decisions: [],
                actionItems: [],
                openQuestions: [],
                topics: [],
                dropped: 0,
                partial: false,
              },
            };
          },
          async generateTitle({ signal }) {
            await step("title", signal);
            return { ok: true, title: GENERATED_TITLE };
          },
        },
        log: () => {},
      }),
  };
}

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(NodePath.join(tmpdir(), "voice-recorder-"));
});

afterEach(async () => {
  vi.useRealTimers();
  disk.nextAudioDelete = "works";
  disk.nextFolderDelete = "works";
  disk.onHang = () => {};
  await rm(dir, { recursive: true, force: true });
});

async function readOnly(folder: string, work: () => Promise<void>) {
  await chmod(folder, 0o500);
  try {
    await work();
  } finally {
    await chmod(folder, 0o700);
  }
}

async function meetingWritesFail(folder: string, work: () => Promise<void>) {
  const temp = NodePath.join(folder, "meeting.json.tmp");
  await mkdir(temp);
  try {
    await work();
  } finally {
    await rmdir(temp);
  }
}

type StartAnswer = Extract<HelperEvent, { start: number }>;
type Unnumbered<Answer> = Answer extends unknown ? Omit<Answer, "start"> : never;
/** An answer to a `meeting.start` is for the last one sent for its meeting unless it names one. */
type Emitted =
  | Exclude<HelperEvent, StartAnswer>
  | (Unnumbered<StartAnswer> & { start?: number | undefined });

type Overrides = Partial<MeetingRecorderDeps>;

function harness(overrides: Overrides | ((store: MeetingsStore) => Overrides) = {}) {
  let clock = START;
  const store = createMeetingsStore({ dir, log: () => {}, onChange: () => {}, now: () => clock });
  const people = openPeopleStore({
    file: NodePath.join(dir, "people.json"),
    crypto: {
      available: () => true,
      encrypt: (text) => Buffer.from(text),
      decrypt: (data) => data.toString(),
    },
    log: () => {},
    now: () => clock,
  });
  const voices = createMeetingVoices({
    dir,
    meetings: store,
    people,
    log: () => {},
    now: () => clock,
  });
  const sent: HelperCommand[] = [];
  const pushed: TranscriptEntry[] = [];
  const noticed: MeetingNotice[] = [];
  const notices: MeetingNotice["kind"][] = [];
  const logs: string[] = [];
  let helperRunning = true;
  const recorder = createMeetingRecorder({
    store,
    dir,
    send: (command) => {
      if (!helperRunning) return false;
      sent.push(command);
      return true;
    },
    capture: () => ({ language: "en", microphone: null }),
    systemAudioSupported: () => true,
    onTranscript: ({ entries }) => pushed.push(...entries),
    onNotice: (_id, notice) => {
      noticed.push(notice);
      notices.push(notice.kind);
    },
    summarizer: {
      summarizeMeeting: async () => ({ ok: true }),
      generateTitle: async () => ({ ok: true, title: null }),
    },
    voices,
    log: (line) => logs.push(line),
    now: () => clock,
    ...(typeof overrides === "function" ? overrides(store) : overrides),
  });
  const h = {
    store,
    people,
    voices,
    recorder,
    sent,
    pushed,
    noticed,
    notices,
    logs,
    advance(ms: number) {
      clock += ms;
    },
    setHelperRunning(running: boolean) {
      helperRunning = running;
    },
    emit(event: Emitted) {
      if (
        event.type !== "meeting.started" &&
        event.type !== "meeting.failed" &&
        event.type !== "meeting.lost"
      ) {
        recorder.onHelperEvent(event);
        return;
      }
      const last = h.starts().findLast(({ id }) => id === event.id);
      recorder.onHelperEvent({ ...event, start: event.start ?? last?.start ?? 0 });
    },
    async restartHelper() {
      helperRunning = false;
      recorder.helperExited();
      await h.settle();
      helperRunning = true;
      recorder.onHelperEvent({ type: "ready", version: 18 });
      await h.settle();
    },
    async settle() {
      for (let round = 0; round < 5; round += 1) {
        await recorder.settled();
        await store.settled();
        await new Promise((resolve) => setImmediate(resolve));
      }
    },
    sentTypes: () => sent.map(({ type }) => type),
    starts: () => sent.filter((command) => command.type === "meeting.start"),
    folder: (id: MeetingId) => NodePath.join(dir, id),
    async onDisk(id: MeetingId): Promise<Meeting> {
      const text = await readFile(NodePath.join(dir, id, "meeting.json"), "utf8");
      return (JSON.parse(text) as { meeting: Meeting }).meeting;
    },
    async audio(id: MeetingId, ms = 100) {
      await writeFile(NodePath.join(dir, id, "mic.pcm"), Buffer.alloc(ms * 32));
      await writeFile(NodePath.join(dir, id, "system.pcm"), Buffer.alloc(ms * 32));
    },
    async start() {
      const result = await recorder.start();
      if (result.kind !== "ok") throw new Error(`start refused: ${JSON.stringify(result)}`);
      h.emit({ type: "meeting.started", id: result.id, atMs: 0, mic: "active", system: "active" });
      await h.settle();
      await h.audio(result.id);
      return result.id;
    },
    async segment(id: MeetingId, source: "mic" | "system", startMs: number, text: string) {
      h.emit({ type: "meeting.segment", id, source, startMs, endMs: startMs + 2000, text });
      await h.settle();
    },
    async drained(id: MeetingId, failure: string | null = null) {
      h.emit({ type: "meeting.drained", id, failure });
      await h.settle();
    },
    async finalized(
      id: MeetingId,
      segments?: readonly FinalSegment[],
      speakers: readonly FinalSpeaker[] = [],
    ) {
      const live = (await store.transcript(id)).flatMap((entry) =>
        entry.kind === "segment" ? [{ ...entry, speaker: null }] : [],
      );
      h.emit({ type: "meeting.finalized", id, segments: segments ?? live, speakers });
      await h.settle();
    },
    async finish(id: MeetingId) {
      await h.drained(id);
      await h.finalized(id);
    },
  };
  return h;
}

async function finishedMeeting(h: ReturnType<typeof harness>) {
  const id = await h.start();
  await h.segment(id, "mic", 0, TEN_WORDS);
  await h.recorder.stop(id);
  await h.finish(id);
  return id;
}

/** A paused meeting after Resume, Pause, Resume: the helper has answered neither start. */
async function resumedTwice(h: ReturnType<typeof harness>) {
  const id = await h.start();
  await h.segment(id, "mic", 0, TEN_WORDS);
  await h.recorder.pause(id);
  await h.drained(id);
  await h.recorder.resume(id);
  await h.settle();
  await h.recorder.pause(id);
  await h.settle();
  await h.recorder.resume(id);
  await h.settle();
  const [, first, second] = h.starts();
  if (!first || !second) throw new Error("expected a meeting.start for each resume");
  expect(h.store.get(id)?.status).toEqual({ kind: "starting", from: "paused" });
  return { id, first: first.start, second: second.start };
}

const audioFilesIn = (folder: string) =>
  AUDIO.filter((name) => existsSync(NodePath.join(folder, name)));

/** A final pass failed, and Delete audio then removed `system.pcm` and failed on `mic.pcm`. */
async function partlyDeletedAudio() {
  const h = harness();
  const id = await h.start();
  await h.segment(id, "mic", 0, TEN_WORDS);
  await h.segment(id, "system", 3000, "the other side said the date works for them");
  await h.recorder.stop(id);
  await h.drained(id);
  h.emit({ type: "meeting.finalizeFailed", id, reason: "transcript", message: "model missing" });
  await h.settle();
  disk.nextAudioDelete = "throws";
  expect((await h.recorder.deleteAudio(id)).kind).toBe("refused");
  await h.settle();
  expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  expect(existsSync(NodePath.join(h.folder(id), "system.pcm"))).toBe(false);
  return { h, id };
}

async function quitBeforeAudioDelete(recordedMs: number) {
  const h = harness();
  const id = await h.start();
  await h.segment(id, "mic", 0, TEN_WORDS);
  h.advance(recordedMs);
  await h.recorder.stop(id);
  await h.drained(id);
  disk.nextAudioDelete = "hangs";
  h.emit({ type: "meeting.finalized", id, segments: FINAL_PASS, speakers: [] });
  await vi.waitFor(() => expect(disk.nextAudioDelete).toBe("works"));
  expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  return h.onDisk(id);
}

describe("meeting recorder", () => {
  test("start records into the meeting's folder and live segments land in its transcript", async () => {
    const h = harness();
    const id = await h.start();
    expect(h.sent[0]).toEqual({
      type: "meeting.start",
      id,
      start: 1,
      dir: h.folder(id),
      baseMs: 0,
      fromMs: { mic: 0, system: 0 },
      language: "en",
      microphone: null,
    });
    expect(h.store.get(id)?.status).toEqual({ kind: "recording", since: START });

    await h.segment(id, "mic", 0, "Hello everyone");
    await h.segment(id, "system", 2500, "Hi there");
    const transcript = await h.store.transcript(id);
    expect(transcript).toMatchObject([
      { kind: "segment", source: "mic", startMs: 0, text: "Hello everyone" },
      { kind: "segment", source: "system", speakerId: null, startMs: 2500, text: "Hi there" },
    ]);
    expect(h.pushed).toEqual(transcript);
  });

  test("a second start while one records or is paused is refused and records nothing", async () => {
    const h = harness();
    const id = await h.start();
    const refused = { kind: "refused", message: "A meeting is already recording or paused." };
    expect(await h.recorder.start()).toEqual(refused);
    await h.recorder.pause(id);
    await h.settle();
    expect(await h.recorder.start()).toEqual(refused);
    expect(h.sentTypes()).toEqual(["meeting.start", "meeting.stop"]);
    expect(h.store.state().meetings).toHaveLength(1);
  });

  test("a start the helper refuses leaves no meeting behind", async () => {
    const h = harness();
    const result = await h.recorder.start();
    if (result.kind !== "ok") throw new Error("start refused");
    h.emit({ type: "meeting.failed", id: result.id, message: "Allow microphone access" });
    await h.settle();
    expect(h.store.get(result.id)).toBeNull();
    expect(existsSync(h.folder(result.id))).toBe(false);
    expect(h.notices).toEqual(["startFailed"]);
  });

  test("pause stops the leg and resume appends to the same files from where the transcript ends", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 1000, "First part");
    h.advance(60_000);
    await h.audio(id, 60_000);
    await h.recorder.pause(id);
    await h.settle();
    expect(h.sentTypes()).toEqual(["meeting.start", "meeting.stop"]);
    expect(h.store.get(id)?.status.kind).toBe("paused");

    h.advance(5 * 60_000);
    await h.recorder.resume(id);
    await h.settle();
    expect(h.sent.at(-1)).toMatchObject({
      type: "meeting.start",
      baseMs: 0,
      fromMs: { mic: 3000, system: 0 },
    });
    h.emit({ type: "meeting.started", id, atMs: 60_000, mic: "active", system: "unavailable" });
    await h.settle();
    expect(h.store.get(id)?.status.kind).toBe("recording");
    const markers = (await h.store.transcript(id)).filter((entry) => entry.kind === "marker");
    expect(markers).toEqual([
      { kind: "marker", marker: "paused", atMs: 60_000 },
      { kind: "marker", marker: "resumed", atMs: 60_000 },
    ]);
  });

  test("edits that land while the recorder steps a meeting are kept", async () => {
    const h = harness();
    const id = await h.start();
    const folder = await h.store.createFolder({ name: "Work", kind: "manual" });

    const filed = h.store.setInFolder(id, folder.id, true);
    const noted = h.store.update(id, (meeting) => ({ ...meeting, notes: "ship it" }));
    const paused = h.recorder.pause(id);
    await Promise.all([filed, noted, paused]);
    await h.settle();

    const saved = createMeetingsStore({ dir, log: () => {}, onChange: () => {} });
    await saved.loaded();
    for (const meeting of [h.store.get(id), saved.get(id)]) {
      expect(meeting).toMatchObject({
        status: { kind: "paused" },
        folderIds: [folder.id],
        notes: "ship it",
      });
    }
  });

  test("stop transcribes the tail, asks for the final pass while the audio exists, then deletes the audio", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(120_000);
    await h.recorder.stop(id);
    await h.settle();
    expect(h.store.get(id)?.status.kind).toBe("finishing");

    await h.drained(id);
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
    expect(h.sent.at(-1)).toEqual({
      type: "meeting.finalize",
      id,
      dir: h.folder(id),
      baseMs: 0,
      language: "en",
    });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
    expect(h.store.get(id)?.status.kind).toBe("transcribing");

    await h.finalized(id, [
      { source: "mic", startMs: 0, endMs: 1800, text: "We agreed to ship the beta", speaker: null },
      { source: "system", startMs: 2000, endMs: 3000, text: "On Friday", speaker: 0 },
      { source: "system", startMs: 3200, endMs: 4000, text: "After review", speaker: 1 },
    ]);
    for (const name of ["mic.pcm", "system.pcm", "audio.json"]) {
      expect(existsSync(NodePath.join(h.folder(id), name)), name).toBe(false);
    }
    expect(h.store.get(id)?.status.kind).toBe("ready");
    expect(h.store.get(id)?.speakers).toEqual([
      { id: "s1", label: "Speaker 1", naming: { kind: "unnamed" } },
      { id: "s2", label: "Speaker 2", naming: { kind: "unnamed" } },
    ]);
    expect(await h.store.transcript(id)).toMatchObject([
      { source: "mic", text: "We agreed to ship the beta" },
      { source: "system", speakerId: "s1", text: "On Friday" },
      { source: "system", speakerId: "s2", text: "After review" },
    ]);
  });

  test("a final pass the helper fails, or that finds nothing the live one heard, keeps the live transcript and the audio", async () => {
    for (const fail of [
      async (h: ReturnType<typeof harness>, id: MeetingId) =>
        h.emit({
          type: "meeting.finalizeFailed",
          id,
          reason: "transcript",
          message: "speech model is not downloaded",
        }),
      (h: ReturnType<typeof harness>, id: MeetingId) => h.finalized(id, []),
    ]) {
      const h = harness();
      const id = await h.start();
      await h.segment(id, "mic", 0, TEN_WORDS);
      await h.recorder.pause(id);
      await h.settle();
      await h.recorder.stop(id);
      await h.drained(id);
      await h.drained(id);
      await fail(h, id);
      await h.settle();
      expect(h.store.get(id)?.status.kind).toBe("ready");
      expect(h.notices).toContain("finalPassFailed");
      expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
      expect(await h.store.transcript(id)).toMatchObject([
        { kind: "segment", text: TEN_WORDS },
        { kind: "marker", marker: "paused" },
      ]);
    }
  });

  test("a start and a resume pressed together record one meeting, not two", async () => {
    const h = harness();
    const finished = await h.start();
    await h.segment(finished, "system", 0, TEN_WORDS);
    await h.recorder.stop(finished);
    await h.finish(finished);
    expect(h.store.get(finished)?.status.kind).toBe("ready");
    const before = h.sent.length;

    const [started, resumed] = await Promise.all([h.recorder.start(), h.recorder.resume(finished)]);
    await h.settle();

    expect(h.sent.slice(before).filter(({ type }) => type === "meeting.start")).toHaveLength(1);
    expect([started.kind, resumed.kind].toSorted()).toEqual(["ok", "refused"]);
  });

  test("a final pass keeps markers and the transcript of audio an earlier pass already deleted", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "system", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.finish(id);
    expect(h.store.get(id)?.speakers).toEqual([]);
    await h.store.update(id, (meeting) => ({
      ...meeting,
      speakers: [
        {
          id: "s1" as SpeakerId,
          label: "Speaker 1",
          naming: { kind: "confirmed", name: "Ania", personId: null },
        },
      ],
    }));
    await h.store.replaceTranscript(id, (meeting, transcript) => ({
      meeting,
      transcript: transcript.map((entry) =>
        entry.kind === "segment" && entry.source === "system"
          ? { ...entry, speakerId: "s1" as SpeakerId }
          : entry,
      ),
    }));

    await h.recorder.resume(id);
    h.emit({ type: "meeting.started", id, atMs: 2000, mic: "active", system: "active" });
    await h.settle();
    await h.audio(id, 1000);
    await h.recorder.stop(id);
    await h.drained(id);
    await h.drained(id);
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.finalize", baseMs: 2000 });
    await h.finalized(id, [
      { source: "system", startMs: 2100, endMs: 2900, text: "A new voice", speaker: 0 },
    ]);

    expect(h.store.get(id)?.speakers.map(({ id: speaker, naming }) => [speaker, naming])).toEqual([
      ["s1", { kind: "confirmed", name: "Ania", personId: null }],
      ["s2", { kind: "unnamed" }],
    ]);
    expect(await h.store.transcript(id)).toMatchObject([
      { kind: "segment", speakerId: "s1", text: TEN_WORDS },
      { kind: "marker", marker: "resumed", atMs: 2000 },
      { kind: "segment", speakerId: "s2", text: "A new voice" },
    ]);
  });

  test("with Recognize voices on, a remembered voice names its speaker and the meeting keeps its voiceprints", async () => {
    const h = harness();
    await h.store.updateSettings({ recognizeVoices: true });
    const ola = Array.from({ length: 256 }, (_, index) => Math.sin(index + 1));
    const stranger = Array.from({ length: 256 }, (_, index) => Math.cos(3 * index));
    const exemplar = {
      id: "e1" as ExemplarId,
      embedding: ola,
      voiceModel: "wespeaker",
      addedAt: START,
      source: {
        meetingId: "11111111-1111-4111-8111-111111111111" as MeetingId,
        speakerId: "s1" as SpeakerId,
      },
    };
    const person = addExemplar(
      newPerson("Ola Nowak", [], START, "person:ola" as PersonId),
      exemplar,
    );
    await h.people.update(() => [person]);
    const id = await h.start();
    await h.segment(id, "system", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.drained(id);
    h.advance(60_000);
    await h.finalized(
      id,
      [
        { source: "system", startMs: 0, endMs: 1800, text: "We agreed to ship it", speaker: 0 },
        { source: "system", startMs: 2000, endMs: 3800, text: "after the review", speaker: 1 },
      ],
      [
        { speaker: 0, speechMs: 1800, embedding: ola, voiceModel: "wespeaker" },
        { speaker: 1, speechMs: 1800, embedding: stranger, voiceModel: "wespeaker" },
      ],
    );

    expect(h.store.get(id)?.speakers.map(({ naming }) => naming)).toEqual([
      expect.objectContaining({ kind: "auto", name: "Ola Nowak", personId: "person:ola" }),
      { kind: "unnamed" },
    ]);
    expect(await h.voices.read(id)).toEqual([
      expect.objectContaining({
        speakerId: "s1",
        match: expect.objectContaining({ exemplarId: "e1" }),
      }),
      expect.objectContaining({ speakerId: "s2", match: null }),
    ]);
    const [remembered] = await h.people.list();
    expect(remembered?.voice?.exemplars[0]?.lastMatchedAt).toBe(START + 60_000);
  });

  test("after the final pass a meeting over 5 minutes is summarized, a shorter one only gets a title", async () => {
    const calls: string[] = [];
    const outcomes = [true, false];
    const h = harness({
      summarizer: {
        summarizeMeeting: async (id) => {
          calls.push(`summary ${id}`);
          return outcomes.shift() ? { ok: true } : { ok: false, failure: { kind: "rejected" } };
        },
        generateTitle: async (id) => {
          calls.push(`title ${id}`);
          return { ok: true, title: null };
        },
      },
    });
    const long = await h.start();
    await h.segment(long, "mic", 0, TEN_WORDS);
    h.advance(6 * 60_000);
    await h.recorder.stop(long);
    await h.finish(long);
    expect(calls).toEqual([`summary ${long}`]);
    expect(h.store.get(long)?.status.kind).toBe("ready");
    expect(h.notices).toContain("summaryReady");

    const short = await h.start();
    await h.segment(short, "mic", 0, TEN_WORDS);
    h.advance(2 * 60_000);
    await h.recorder.stop(short);
    await h.finish(short);
    expect(h.store.get(short)?.status.kind).toBe("ready");
    expect(calls).toEqual([`summary ${long}`, `title ${short}`]);

    await h.recorder.generateSummary(short);
    await h.settle();
    expect(calls.at(-1)).toBe(`summary ${short}`);
    expect(h.store.get(short)?.status.kind).toBe("ready");
    expect(h.notices).toContain("summaryFailed");
  });

  test("Generate summary while a short meeting's title is still being written gives the summary", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const model = await summaryModelProcess();
    const h = harness((store) => ({ summarizer: model.summarizer(store) }));
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(2 * 60_000);
    await h.recorder.stop(id);
    await h.drained(id);
    h.emit({ type: "meeting.finalized", id, segments: FINAL_PASS, speakers: [] });
    await model.stepStarted;
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, title: null });

    expect(await h.recorder.generateSummary(id)).toEqual({ kind: "ok", id });
    // The title's batch outlasts the grace a cancelled step gets before its process is killed.
    await vi.advanceTimersByTimeAsync(ABORT_GRACE_MS);
    model.endBatch();
    await h.settle();

    expect(h.store.get(id)?.summary).toEqual({ kind: "ready", summary: expect.any(Object) });
    expect(h.notices).toContain("summaryReady");
    expect(h.notices).not.toContain("summaryFailed");
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, title: GENERATED_TITLE });
  });

  test("deleting a meeting from the hub stops its summary", async () => {
    let seen: AbortSignal | undefined;
    const h = harness({
      summarizer: {
        summarizeMeeting: (_id, { signal }) => {
          seen = signal;
          return new Promise((_resolve, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason)),
          );
        },
        generateTitle: async () => ({ ok: true, title: null }),
      },
    });
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(6 * 60_000);
    await h.recorder.stop(id);
    await h.drained(id);
    await h.drained(id);
    h.emit({ type: "meeting.finalized", id, segments: [], speakers: [] });
    await vi.waitFor(() => expect(seen).toBeDefined());

    await h.recorder.remove(id);
    await h.settle();

    expect(seen?.aborted).toBe(true);
    expect(h.store.get(id)).toBeNull();
  });

  test("deleting a meeting whose summary waits for its title stops the title, and no summary starts", async () => {
    let title: AbortSignal | undefined;
    const summarized: MeetingId[] = [];
    const h = harness({
      summarizer: {
        ...summarizerInto(summarized),
        generateTitle: (_id, { signal }) => {
          title = signal;
          return new Promise((_resolve, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason)),
          );
        },
      },
    });
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(2 * 60_000);
    await h.recorder.stop(id);
    await h.drained(id);
    h.emit({ type: "meeting.finalized", id, segments: FINAL_PASS, speakers: [] });
    await vi.waitFor(() => expect(title).toBeDefined());
    await h.recorder.generateSummary(id);
    expect(h.store.get(id)?.status.kind).toBe("summarizing");

    await h.recorder.remove(id);
    expect(title?.aborted).toBe(true);
    await h.settle();

    expect(summarized).toEqual([]);
    expect(h.store.get(id)).toBeNull();
  });

  test("stop on a paused meeting finishes it, though its capture drained at the pause", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(60_000);
    await h.recorder.pause(id);
    await h.settle();
    await h.drained(id);
    expect(h.store.get(id)?.status.kind).toBe("paused");

    await h.recorder.stop(id);
    await h.settle();
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.transcribe", id, fromMs: { mic: 2000 } });
    await h.drained(id);
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.finalize", id });
    await h.finalized(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");
  });

  test("the shortcut and the menu bar item finish a paused meeting the same way", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.pause(id);
    await h.drained(id);
    expect(await h.recorder.toggle()).toEqual({ kind: "ok", id });
    await h.settle();
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.transcribe", id });
    await h.finish(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");
  });

  test("a live transcript that failed never asks Started by mistake: the final pass decides", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, "Oops");
    h.advance(60 * 60_000);
    await h.recorder.stop(id);
    await h.drained(id, "speech model is not downloaded");
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.finalize", id });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
    expect(h.logs).toContainEqual(expect.stringContaining("live transcript stalled"));
    await h.finalized(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");

    const short = await h.start();
    await h.segment(short, "mic", 0, "Oops");
    await h.recorder.stop(short);
    await h.drained(short);
    expect(h.store.get(short)?.status).toEqual({ kind: "confirmingShort" });
  });

  test.each([
    ["denied", true, [{ kind: "systemAudioMissing", reason: "permission" }]],
    ["denied", false, [{ kind: "systemAudioMissing", reason: "permission" }]],
    ["unavailable", true, [{ kind: "systemAudioMissing", reason: "device" }]],
    ["unavailable", false, []],
    ["active", true, []],
  ] as const)(
    "system audio %s with support %s tells the user only when the leg lost it",
    async (system, supported, expected) => {
      const h = harness({ systemAudioSupported: () => supported });
      const result = await h.recorder.start();
      if (result.kind !== "ok") throw new Error("start refused");
      h.emit({ type: "meeting.started", id: result.id, atMs: 0, mic: "active", system });
      await h.settle();
      expect(h.store.get(result.id)?.status.kind).toBe("recording");
      expect(h.noticed).toEqual(expected);
    },
  );

  test("a resume whose system audio is missing says so again, once per leg", async () => {
    const h = harness();
    const result = await h.recorder.start();
    if (result.kind !== "ok") throw new Error("start refused");
    const { id } = result;
    h.emit({ type: "meeting.started", id, atMs: 0, mic: "active", system: "denied" });
    await h.settle();
    await h.audio(id);
    await h.recorder.pause(id);
    await h.settle();
    await h.recorder.resume(id);
    await h.settle();
    h.emit({ type: "meeting.started", id, atMs: 100, mic: "active", system: "denied" });
    await h.settle();
    expect(h.noticed).toEqual([
      { kind: "systemAudioMissing", reason: "permission" },
      { kind: "systemAudioMissing", reason: "permission" },
    ]);
  });

  test("a very short recording asks first: discard deletes it, keep finishes it", async () => {
    const h = harness();
    const discarded = await h.start();
    await h.segment(discarded, "mic", 0, "Oops");
    await h.recorder.stop(discarded);
    await h.drained(discarded);
    expect(h.store.get(discarded)?.status.kind).toBe("confirmingShort");
    await h.recorder.discard(discarded);
    await h.settle();
    expect(h.store.get(discarded)).toBeNull();
    expect(existsSync(h.folder(discarded))).toBe(false);
    expect(h.sent.at(-1)).toEqual({ type: "meeting.cancel", id: discarded });

    const kept = await h.start();
    await h.recorder.stop(kept);
    await h.drained(kept);
    await h.recorder.keep(kept);
    await h.settle();
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.finalize", id: kept });
    await h.finalized(kept);
    expect(h.store.get(kept)?.status.kind).toBe("ready");
  });

  test("a launch finishes a meeting a crash left recording from its files and never records", async () => {
    const first = harness();
    const id = await first.start();
    await first.segment(id, "mic", 0, TEN_WORDS);
    await first.store.settled();

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(h.sentTypes()).toEqual(["meeting.transcribe"]);
    expect(h.sent[0]).toMatchObject({ baseMs: 0, fromMs: { mic: 2000, system: 0 } });
    const meeting = h.store.get(id);
    expect(meeting?.status.kind).toBe("transcribing");
    expect(meeting?.spans).toHaveLength(1);

    await h.drained(id);
    await h.finalized(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
    expect(h.sentTypes()).not.toContain("meeting.start");
  });

  test("recovery waits for the helper and sends the final pass once it is ready", async () => {
    const first = harness();
    const id = await first.start();
    await first.store.settled();

    const h = harness();
    h.setHelperRunning(false);
    await h.recorder.recover();
    await h.settle();
    expect(h.sent).toEqual([]);
    h.setHelperRunning(true);
    h.emit({ type: "ready", version: 18 });
    await h.settle();
    expect(h.sentTypes()).toEqual(["meeting.transcribe"]);
    expect(h.sent[0]).toMatchObject({ id });

    await h.drained(id);
    h.emit({ type: "ready", version: 18 });
    await h.settle();
    expect(h.sentTypes()).toEqual(["meeting.transcribe", "meeting.finalize", "meeting.finalize"]);
  });

  test("a final pass sent again after one helper exit still finishes the meeting", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.drained(id);
    await h.restartHelper();
    expect(h.sentTypes().filter((type) => type === "meeting.finalize")).toHaveLength(2);

    await h.finalized(id);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(h.notices).not.toContain("finalPassFailed");
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
  });

  test("a final pass that takes the helper down twice is given up, keeping the live transcript and the audio", async () => {
    const first = harness();
    const id = await first.start();
    await first.segment(id, "mic", 0, TEN_WORDS);
    await first.recorder.stop(id);
    await first.drained(id);
    for (let crash = 0; crash < 5; crash += 1) await first.restartHelper();

    expect(first.sentTypes().filter((type) => type === "meeting.finalize")).toHaveLength(2);
    const failed = { status: { kind: "ready" }, finalPassFailed: "other" };
    expect(first.store.get(id)).toMatchObject(failed);
    expect(await first.onDisk(id)).toMatchObject(failed);
    expect(first.notices.filter((kind) => kind === "finalPassFailed")).toHaveLength(1);
    expect(existsSync(NodePath.join(first.folder(id), "mic.pcm"))).toBe(true);
    expect(await first.store.transcript(id)).toMatchObject([{ kind: "segment", text: TEN_WORDS }]);
    await first.store.settled();

    const h = harness();
    await h.recorder.recover();
    h.emit({ type: "ready", version: 18 });
    await h.settle();
    expect(h.sent).toEqual([]);
    expect(await h.recorder.retryFinalPass(id)).toEqual({ kind: "ok", id });
    await h.finalized(id);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
  });

  test("a drain that takes the helper down twice moves on to the final pass, which is given up the same way", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    for (let crash = 0; crash < 6; crash += 1) await h.restartHelper();

    expect(h.sentTypes()).toEqual([
      "meeting.start",
      "meeting.stop",
      "meeting.transcribe",
      "meeting.finalize",
      "meeting.finalize",
    ]);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: "other" });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
    expect(await h.store.transcript(id)).toMatchObject([{ kind: "segment", text: TEN_WORDS }]);
  });

  test("the toggle starts a meeting, waits while it starts, then stops it", async () => {
    const h = harness();
    const started = await h.recorder.toggle();
    if (started.kind !== "ok") throw new Error("the toggle did not start a meeting");
    expect(await h.recorder.toggle()).toEqual({
      kind: "refused",
      message: "The meeting is still starting.",
    });
    expect(h.sentTypes()).toEqual(["meeting.start"]);

    h.emit({ type: "meeting.started", id: started.id, atMs: 0, mic: "active", system: "active" });
    await h.settle();
    expect(await h.recorder.toggle()).toEqual({ kind: "ok", id: started.id });
    expect(h.store.get(started.id)?.status.kind).toBe("finishing");
    expect(h.sentTypes()).toEqual(["meeting.start", "meeting.stop"]);
  });

  test("the toggle stops a paused meeting instead of starting another", async () => {
    const h = harness();
    const id = await h.start();
    await h.recorder.pause(id);
    expect(await h.recorder.toggle()).toEqual({ kind: "ok", id });
    expect(h.store.get(id)?.status.kind).toBe("finishing");
    expect(h.store.state().meetings).toHaveLength(1);
  });

  test("two presses at once start one meeting", async () => {
    const h = harness();
    const results = await Promise.all([h.recorder.toggle(), h.recorder.start()]);
    expect(results.map(({ kind }) => kind)).toEqual(["ok", "refused"]);
    expect(h.sentTypes()).toEqual(["meeting.start"]);
    expect(h.store.state().meetings).toHaveLength(1);
  });

  test("a press during launch starts a new meeting and leaves the one recovery finishes", async () => {
    const first = harness();
    const left = await first.start();
    await first.store.settled();

    const h = harness();
    h.advance(60_000);
    const recovering = h.recorder.recover();
    const pressed = await h.recorder.toggle();
    await recovering;
    await h.settle();
    if (pressed.kind !== "ok") throw new Error("the press did not start a meeting");
    expect(pressed.id).not.toBe(left);
    expect(h.store.get(left)?.status.kind).toBe("transcribing");
    expect(h.sent.map((command) => [command.type, "id" in command && command.id])).toEqual([
      ["meeting.transcribe", left],
      ["meeting.start", pressed.id],
    ]);
  });

  test("a helper exit mid-meeting pauses it with a gap, and resume starts a new leg", async () => {
    const h = harness();
    const id = await h.start();
    h.advance(30_000);
    await h.audio(id, 30_000);
    h.recorder.helperExited();
    await h.settle();
    expect(h.store.get(id)?.status.kind).toBe("paused");
    expect(h.notices).toContain("captureLost");
    expect(await h.store.transcript(id)).toEqual([{ kind: "marker", marker: "gap", atMs: 30_000 }]);
  });

  test("a source lost mid-meeting pauses it with an Audio lost marker and records nothing more", async () => {
    const h = harness();
    const id = await h.start();
    await h.audio(id, 20_000);
    h.emit({ type: "meeting.lost", id, source: "mic", reason: "permission" });
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "paused" });
    expect(h.notices).toEqual(["captureLost"]);
    expect(await h.store.transcript(id)).toEqual([{ kind: "marker", marker: "gap", atMs: 20_000 }]);
    expect(h.sentTypes()).toEqual(["meeting.start"]);
  });

  test("dictating mid-meeting leaves a dictated marker and asks nothing of the helper", async () => {
    const h = harness();
    const id = await h.start();
    h.advance(42_000);
    await h.audio(id, 42_000);
    const before = h.sent.length;
    h.emit({
      type: "capture.started",
      id: "dictation-1",
      startMs: 30,
      relayMs: null,
      asrState: "warm",
    });
    await h.settle();
    expect(h.sent).toHaveLength(before);
    expect(await h.store.transcript(id)).toEqual([
      { kind: "marker", marker: "dictated", atMs: 42_000 },
    ]);
  });

  test("warns before the max length, then stops", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    await h.store.updateSettings({ maxLength: "30m", silencePrompt: false });
    const id = await h.start();

    h.advance(30 * 60_000);
    await vi.advanceTimersByTimeAsync(30 * 60_000 - maxLengthWarningMs("30m"));
    await h.settle();
    expect(h.notices).toContain("maxLengthSoon");
    await vi.advanceTimersByTimeAsync(maxLengthWarningMs("30m"));
    await h.settle();
    expect(h.notices).toContain("maxLengthReached");
    expect(h.sent.at(-1)).toEqual({ type: "meeting.stop", id });
    expect(h.store.get(id)?.status.kind).toBe("finishing");
  });

  test("markers sit at the end of the recorded audio, so they sort among segments at any playback speed", async () => {
    const h = harness();
    const id = await h.start();
    h.advance(1000);
    await h.audio(id, 8000);
    await h.segment(id, "mic", 5000, "Before the pause");
    await h.recorder.pause(id);
    await h.settle();
    h.advance(1000);
    await h.recorder.resume(id);
    h.emit({ type: "meeting.started", id, atMs: 8000, mic: "active", system: "active" });
    await h.settle();
    await h.audio(id, 16_000);
    await h.segment(id, "mic", 9000, "After the resume");

    const order = (await h.store.transcript(id)).map((entry) =>
      entry.kind === "marker" ? entry.marker : entry.text,
    );
    expect(order).toEqual(["Before the pause", "paused", "resumed", "After the resume"]);
    expect(await h.store.transcript(id)).toContainEqual({
      kind: "marker",
      marker: "paused",
      atMs: 8000,
    });
  });

  test("a resume after the audio was deleted starts new files after everything transcribed", async () => {
    const h = harness();
    const id = await h.start();
    h.advance(10_000);
    await h.audio(id, 80_000);
    await h.segment(id, "mic", 70_000, TEN_WORDS);
    await h.recorder.stop(id);
    await h.finish(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");

    await h.recorder.resume(id);
    await h.settle();
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.start", baseMs: 72_000 });
  });

  test("a resume after the audio was deleted starts new files at the time recorded so far", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(90_000);
    await h.recorder.stop(id);
    await h.finish(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");

    await h.recorder.resume(id);
    await h.settle();
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.start", baseMs: 90_000 });
  });

  test("a resume after the audio delete failed starts new files instead of adding to the old ones", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(90_000);
    await h.recorder.stop(id);
    await h.drained(id);
    disk.nextAudioDelete = "throws";
    await h.finalized(id, FINAL_PASS);
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);

    expect(await h.recorder.resume(id)).toEqual({ kind: "ok", id });
    await h.settle();
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.start", baseMs: 90_000 });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
    const saved = await readFile(NodePath.join(h.folder(id), "audio.json"), "utf8");
    expect(JSON.parse(saved)).toEqual({ baseMs: 90_000 });
  });

  test("a resume whose leftover audio cannot be deleted does not record, and a later resume does", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(90_000);
    await h.recorder.stop(id);
    await h.drained(id);
    disk.nextAudioDelete = "throws";
    await h.finalized(id, FINAL_PASS);
    const startsBefore = h.sentTypes().filter((type) => type === "meeting.start").length;

    disk.nextAudioDelete = "throws";
    expect(await h.recorder.resume(id)).toEqual({
      kind: "refused",
      message: "Voice could not clear this meeting's old audio. Try again.",
    });
    await h.settle();
    expect(h.sentTypes().filter((type) => type === "meeting.start")).toHaveLength(startsBefore);
    expect(h.store.get(id)?.status).toEqual({ kind: "ready" });
    expect(h.notices).not.toContain("resumeFailed");

    expect(await h.recorder.resume(id)).toEqual({ kind: "ok", id });
    await h.settle();
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.start", baseMs: 90_000 });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
  });

  test("a resume that fails to start leaves the finished meeting without audio files", async () => {
    const h = harness();
    const id = await finishedMeeting(h);
    expect(audioFilesIn(h.folder(id))).toEqual([]);

    expect(await h.recorder.resume(id)).toEqual({ kind: "ok", id });
    await h.settle();
    await writeFile(NodePath.join(h.folder(id), "mic.pcm"), "");
    h.emit({ type: "meeting.failed", id, message: "the microphone could not be opened" });
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "ready" });
    expect(h.notices.at(-1)).toBe("resumeFailed");
    expect(audioFilesIn(h.folder(id))).toEqual([]);
  });

  test("a resume stopped before it records leaves no audio files, also when the helper opens the devices late", async () => {
    const h = harness();
    const id = await finishedMeeting(h);

    await h.recorder.resume(id);
    await h.settle();
    await writeFile(NodePath.join(h.folder(id), "mic.pcm"), "");
    expect(await h.recorder.stop(id)).toEqual({ kind: "ok", id });
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "ready" });
    expect(audioFilesIn(h.folder(id))).toEqual([]);

    await h.audio(id);
    h.emit({ type: "meeting.started", id, atMs: 2000, mic: "active", system: "active" });
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "ready" });
    expect(h.sent.at(-1)).toEqual({ type: "meeting.stop", id });
    expect(audioFilesIn(h.folder(id))).toEqual([]);
  });

  test("a resume stopped before it records ends gone even when the helper fails after opening a file late", async () => {
    const h = harness();
    const id = await finishedMeeting(h);

    await h.recorder.resume(id);
    await h.settle();
    expect(await h.recorder.stop(id)).toEqual({ kind: "ok", id });
    await h.settle();
    await writeFile(NodePath.join(h.folder(id), "mic.pcm"), "");
    h.emit({ type: "meeting.failed", id, message: "the microphone could not be opened" });
    await h.settle();

    expect(audioFilesIn(h.folder(id))).toEqual([]);
    expect(await h.onDisk(id)).toMatchObject({
      status: { kind: "ready" },
      audio: { kind: "gone" },
    });
  });

  test("a resume that fails to start keeps the audio a failed final pass kept", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.drained(id);
    h.emit({ type: "meeting.finalizeFailed", id, reason: "transcript", message: "no model" });
    await h.settle();

    expect(await h.recorder.resume(id)).toEqual({ kind: "ok", id });
    await h.settle();
    h.emit({ type: "meeting.failed", id, message: "the microphone could not be opened" });
    await h.settle();
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: "other" });
    expect(audioFilesIn(h.folder(id))).toEqual(AUDIO);
  });

  test("a resume that fails to start while meeting.json cannot be written still stops and returns to ready", async () => {
    const h = harness();
    const id = await finishedMeeting(h);
    await h.recorder.resume(id);
    await h.settle();
    await meetingWritesFail(h.folder(id), async () => {
      h.emit({ type: "meeting.failed", id, message: "the microphone could not be opened" });
      await h.settle();
    });
    expect(h.store.get(id)?.status).toEqual({ kind: "ready" });
    expect(h.sent.at(-1)).toEqual({ type: "meeting.stop", id });
    expect(h.notices.at(-1)).toBe("resumeFailed");
    expect(audioFilesIn(h.folder(id))).toEqual([]);
  });

  test("a resume while the summary is written also starts new files after a failed audio delete", async () => {
    const { promise: running, resolve: started } = Promise.withResolvers<void>();
    const h = harness({
      summarizer: {
        summarizeMeeting: async (_id, { signal }) => {
          started();
          await new Promise((_resolve, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason)),
          );
          return { ok: true };
        },
        generateTitle: async () => ({ ok: true, title: null }),
      },
    });
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(6 * 60_000);
    await h.recorder.stop(id);
    await h.drained(id);
    disk.nextAudioDelete = "throws";
    h.emit({ type: "meeting.finalized", id, segments: FINAL_PASS, speakers: [] });
    await running;
    expect(h.store.get(id)).toMatchObject({
      status: { kind: "summarizing" },
      finalPassFailed: null,
    });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);

    expect(await h.recorder.resume(id)).toEqual({ kind: "ok", id });
    await h.settle();
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.start", baseMs: 6 * 60_000 });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
  });

  test("deleting a meeting that records stops its capture, its timers and its folder", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    const id = await h.start();
    await h.recorder.remove(id);
    await h.settle();
    expect(h.sentTypes()).toEqual(["meeting.start", "meeting.cancel"]);
    expect(h.store.get(id)).toBeNull();
    expect(existsSync(h.folder(id))).toBe(false);
    await vi.advanceTimersByTimeAsync(3 * 60 * 60_000);
    await h.settle();
    expect(h.notices).toEqual([]);
    expect(h.sentTypes()).toEqual(["meeting.start", "meeting.cancel"]);
    expect((await h.recorder.start()).kind).toBe("ok");
  });

  test("a delete in any status after Stop also cancels whatever the helper still does", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.drained(id, null);
    expect(h.store.get(id)?.status.kind).toBe("transcribing");
    await h.recorder.remove(id);
    await h.settle();
    expect(h.sent.at(-1)).toEqual({ type: "meeting.cancel", id });
    await h.finalized(id, []);
    expect(h.store.get(id)).toBeNull();
  });

  test.each(["meeting.started", "meeting.failed"] as const)(
    "a folder the helper makes for a start Stop ended goes when it answers with %s",
    async (answer) => {
      const h = harness();
      const started = await h.recorder.start();
      if (started.kind !== "ok") throw new Error("start refused");
      const { id } = started;
      await h.recorder.stop(id);
      await h.settle();
      expect(h.store.get(id)).toBeNull();
      expect(existsSync(h.folder(id))).toBe(false);

      await mkdir(h.folder(id));
      await h.audio(id);
      h.emit(
        answer === "meeting.started"
          ? { type: answer, id, atMs: 0, mic: "active", system: "active" }
          : { type: answer, id, message: "no microphone" },
      );
      await h.settle();
      expect(h.store.get(id)).toBeNull();
      expect(existsSync(h.folder(id))).toBe(false);
    },
  );

  test("a folder the last start makes after a delete goes, even when an older start answered first", async () => {
    const h = harness();
    const { id, first, second } = await resumedTwice(h);
    await h.recorder.remove(id);
    await h.settle();
    h.emit({ type: "meeting.failed", id, start: first, message: "no microphone" });
    await h.settle();

    await mkdir(h.folder(id));
    await h.audio(id);
    h.emit({
      type: "meeting.started",
      id,
      start: second,
      atMs: 0,
      mic: "active",
      system: "active",
    });
    await h.settle();
    expect(existsSync(h.folder(id))).toBe(false);
  });

  test("a delete that fails part way still takes the meeting out, and the next launch deletes the rest", async () => {
    const h = harness();
    const id = await h.start();
    disk.nextFolderDelete = "removesMicThenThrows";
    await h.recorder.remove(id);
    await h.settle();
    expect(h.store.get(id)).toBeNull();
    expect(h.sent.at(-1)).toEqual({ type: "meeting.cancel", id });

    const next = harness();
    await next.recorder.recover();
    await next.settle();
    expect(next.store.state().meetings).toEqual([]);
    expect(existsSync(h.folder(id))).toBe(false);
  });

  test("a delete that cannot begin says so and leaves the meeting recording", async () => {
    const h = harness();
    const id = await h.start();
    await readOnly(h.folder(id), async () => {
      await expect(h.recorder.remove(id)).rejects.toThrow();
    });
    await h.settle();
    expect(h.store.get(id)?.status.kind).toBe("recording");
    expect(h.sentTypes()).not.toContain("meeting.cancel");
    expect(await h.recorder.pause(id)).toEqual({ kind: "ok", id });

    await h.recorder.remove(id);
    await h.settle();
    expect(h.store.get(id)).toBeNull();
    expect(existsSync(h.folder(id))).toBe(false);
  });

  test("a discard that cannot delete says so and keeps asking", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, "Oops");
    await h.recorder.stop(id);
    await h.drained(id);
    await readOnly(h.folder(id), async () => {
      expect(await h.recorder.discard(id)).toEqual({
        kind: "refused",
        message: "Could not delete this meeting. Try again.",
      });
    });
    expect(h.store.get(id)?.status).toEqual({ kind: "confirmingShort" });
  });

  test.each(["Delete", "Delete audio"] as const)(
    "%s that hangs on one meeting does not hold up Pause on another",
    async (what) => {
      const h = harness();
      const first = await h.start();
      await h.segment(first, "mic", 0, TEN_WORDS);
      await h.recorder.stop(first);
      await h.drained(first);
      h.emit({
        type: "meeting.finalizeFailed",
        id: first,
        reason: "transcript",
        message: "no model",
      });
      await h.settle();
      const second = await h.start();

      if (what === "Delete") {
        disk.nextFolderDelete = "hangs";
        void h.recorder.remove(first);
      } else {
        disk.nextAudioDelete = "hangs";
        void h.recorder.deleteAudio(first);
      }
      expect(await h.recorder.pause(second)).toEqual({ kind: "ok", id: second });
      expect(h.store.get(second)?.status).toEqual({ kind: "paused" });
    },
    2_000,
  );

  test("deletes a quit cuts off leave no folder without its meeting after the next launch", async () => {
    const h = harness();
    const kept = await finishedMeeting(h);
    const started = await h.recorder.start();
    if (started.kind !== "ok") throw new Error("start refused");
    await h.recorder.stop(started.id);
    await h.settle();
    await mkdir(h.folder(started.id));
    await h.audio(started.id);
    const deleted = await finishedMeeting(h);
    const hung = new Promise<void>((resolve) => {
      disk.onHang = resolve;
    });
    disk.nextFolderDelete = "hangs";
    void h.recorder.remove(deleted);
    await hung;

    const next = harness();
    await next.recorder.recover();
    await next.settle();
    const folders = (await readdir(dir, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect(folders).toEqual([kept]);
    expect(next.store.state().meetings.map(({ id }) => id)).toEqual([kept]);
  });

  test("a resume whose start times out stops the capture it asked for, even when it starts late", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    const id = await h.start();
    await h.recorder.pause(id);
    await h.drained(id);
    await h.recorder.resume(id);
    await h.settle();
    await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS);
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "paused" });
    expect(h.notices).toEqual(["resumeFailed"]);
    expect(h.sentTypes()).toEqual([
      "meeting.start",
      "meeting.stop",
      "meeting.start",
      "meeting.stop",
    ]);

    h.emit({ type: "meeting.started", id, atMs: 0, mic: "active", system: "active" });
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "paused" });
    expect(h.sent.at(-1)).toEqual({ type: "meeting.stop", id });
  });

  test("a quick pause and resume waits for its own start, not the one the pause ended", async () => {
    const h = harness();
    const { id, first, second } = await resumedTwice(h);
    const sent = h.sentTypes();

    h.emit({
      type: "meeting.started",
      id,
      start: first,
      atMs: 100,
      mic: "active",
      system: "active",
    });
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "starting", from: "paused" });
    expect(h.sentTypes()).toEqual(sent);

    h.emit({
      type: "meeting.started",
      id,
      start: second,
      atMs: 100,
      mic: "active",
      system: "active",
    });
    await h.settle();
    expect(h.store.get(id)?.status.kind).toBe("recording");
    expect(h.sentTypes()).toEqual(sent);
  });

  test("a start that fails after a quick pause and resume does not end the resume", async () => {
    const h = harness();
    const { id, first, second } = await resumedTwice(h);

    h.emit({ type: "meeting.failed", id, start: first, message: "the microphone was busy" });
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "starting", from: "paused" });
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.start", id });
    expect(h.notices).not.toContain("resumeFailed");

    h.emit({
      type: "meeting.started",
      id,
      start: second,
      atMs: 100,
      mic: "active",
      system: "active",
    });
    await h.settle();
    expect(h.store.get(id)?.status.kind).toBe("recording");
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.start", id });
  });

  test("audio lost by a start a quick pause ended does not pause the resume that records", async () => {
    const h = harness();
    const { id, first, second } = await resumedTwice(h);
    h.emit({
      type: "meeting.started",
      id,
      start: second,
      atMs: 100,
      mic: "active",
      system: "active",
    });
    await h.settle();
    const transcript = await h.store.transcript(id);

    h.emit({ type: "meeting.lost", id, start: first, source: "mic", reason: "device" });
    await h.settle();
    expect(h.store.get(id)?.status.kind).toBe("recording");
    expect(h.notices).not.toContain("captureLost");
    expect(await h.store.transcript(id)).toEqual(transcript);
  });

  test("an answer that lands while the next resume is still being sent is not taken for that resume's", async () => {
    let whileSending: (() => void) | null = null;
    const h = harness({
      capture: () => {
        whileSending?.();
        whileSending = null;
        return { language: "en", microphone: null };
      },
    });
    const id = await h.start();
    await h.recorder.pause(id);
    await h.drained(id);
    await h.recorder.resume(id);
    await h.settle();
    await h.recorder.pause(id);
    await h.settle();
    const first = h.starts().at(-1)?.start;
    whileSending = () =>
      h.emit({ type: "meeting.failed", id, start: first, message: "the microphone was busy" });

    await h.recorder.resume(id);
    await h.settle();
    expect(h.starts()).toHaveLength(3);
    expect(h.store.get(id)?.status).toEqual({ kind: "starting", from: "paused" });
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.start", id });
    expect(h.notices).not.toContain("resumeFailed");
  });

  test("an answer to a start a quick pause ended does not count as the answer the audio delete waits for", async () => {
    const h = harness();
    const { id, first, second } = await resumedTwice(h);
    expect(await h.recorder.stop(id)).toEqual({ kind: "ok", id });
    await h.settle();
    h.emit({ type: "meeting.failed", id, start: first, message: "the microphone was busy" });
    await h.finish(id);
    expect(h.store.get(id)).toMatchObject({
      status: { kind: "ready" },
      audio: { kind: "deleting" },
    });

    await writeFile(NodePath.join(h.folder(id), "mic.pcm"), "");
    h.emit({ type: "meeting.failed", id, start: second, message: "the microphone was busy" });
    await h.settle();
    expect(audioFilesIn(h.folder(id))).toEqual([]);
    expect(await h.onDisk(id)).toMatchObject({
      status: { kind: "ready" },
      audio: { kind: "gone" },
    });
  });

  test("a start whose meeting was given up on is cancelled when it comes back", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    const result = await h.recorder.start();
    if (result.kind !== "ok") throw new Error("start refused");
    await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS);
    await h.settle();
    expect(h.store.get(result.id)).toBeNull();
    expect(h.notices).toEqual(["startFailed"]);
    h.emit({ type: "meeting.started", id: result.id, atMs: 0, mic: "active", system: "active" });
    await h.settle();
    expect(h.sent.at(-1)).toEqual({ type: "meeting.cancel", id: result.id });
  });

  test("a start that fails before it reaches the helper leaves nothing stuck in starting", async () => {
    const h = harness();
    const transcript = h.store.transcript;
    h.store.transcript = async () => {
      throw new Error("EIO");
    };
    expect(await h.recorder.start()).toEqual({
      kind: "refused",
      message: "Recording did not start.",
    });
    await h.settle();
    expect(h.store.state().meetings).toEqual([]);
    expect(h.notices).toEqual(["startFailed"]);
    h.store.transcript = transcript;
    expect((await h.recorder.start()).kind).toBe("ok");
  });

  test("a capture that fails while meeting.json cannot be written still pauses the meeting and tells the user", async () => {
    const h = harness();
    const id = await h.start();
    await readOnly(h.folder(id), async () => {
      h.emit({ type: "meeting.failed", id, message: "the device went away" });
      await h.settle();
      expect(h.store.get(id)?.status).toEqual({ kind: "paused" });
      expect(h.notices).toEqual(["captureLost"]);
      expect((await h.onDisk(id)).status).toEqual({ kind: "recording", since: START });
    });
    await h.recorder.stop(id);
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "finishing" });
    expect((await h.onDisk(id)).status).toEqual({ kind: "finishing" });
  });

  test("Stop while meeting.json cannot be written still stops the capture", async () => {
    const h = harness();
    const id = await h.start();
    await readOnly(h.folder(id), async () => {
      expect(await h.recorder.stop(id)).toEqual({ kind: "ok", id });
      await h.settle();
      expect(h.sent.at(-1)).toEqual({ type: "meeting.stop", id });
      expect(h.store.get(id)?.status).toEqual({ kind: "finishing" });
    });
  });

  test("the max length still stops a meeting whose meeting.json cannot be written", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    await h.store.updateSettings({ maxLength: "30m", silencePrompt: false });
    const id = await h.start();
    await readOnly(h.folder(id), async () => {
      h.advance(30 * 60_000);
      await vi.advanceTimersByTimeAsync(30 * 60_000);
      await h.settle();
      expect(h.notices).toEqual(["maxLengthSoon", "maxLengthReached"]);
      expect(h.sent.at(-1)).toEqual({ type: "meeting.stop", id });
      expect(h.store.get(id)?.status).toEqual({ kind: "finishing" });
    });
  });

  test("a final pass whose meeting.json cannot be written keeps the audio, and the watchdog ends it as failed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    h.emit({ type: "asr.status", state: "ready", message: null });
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.drained(id);
    const mic = NodePath.join(h.folder(id), "mic.pcm");
    const replace = h.store.replaceTranscript;
    h.store.replaceTranscript = async (...args) => {
      const replaced = await replace(...args);
      await chmod(h.folder(id), 0o500);
      return replaced;
    };
    try {
      await h.finalized(id);
      expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
      expect((await h.onDisk(id)).status).toEqual({ kind: "transcribing", step: "finalizing" });
      expect(existsSync(mic)).toBe(true);
      expect(h.logs).not.toContainEqual(expect.stringContaining("deleteAudio"));
    } finally {
      await chmod(h.folder(id), 0o700);
    }
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    await h.settle();
    const failed = { status: { kind: "ready" }, finalPassFailed: "other" };
    expect(h.store.get(id)).toMatchObject(failed);
    expect(await h.onDisk(id)).toMatchObject(failed);
    expect(h.notices).toEqual(["finalPassFailed"]);
    expect(existsSync(mic)).toBe(true);
  });

  test("Delete audio while meeting.json cannot be written is refused and keeps the audio", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.drained(id);
    h.emit({ type: "meeting.finalizeFailed", id, reason: "transcript", message: "model missing" });
    await h.settle();
    expect(h.store.get(id)?.finalPassFailed).toBe("other");
    const mic = NodePath.join(h.folder(id), "mic.pcm");
    await readOnly(h.folder(id), async () => {
      await expect(h.recorder.deleteAudio(id)).rejects.toThrow();
      await h.settle();
      expect(h.store.get(id)?.finalPassFailed).toBe("other");
      expect((await h.onDisk(id)).finalPassFailed).toBe("other");
      expect(existsSync(mic)).toBe(true);
    });
  });

  test("Delete audio whose delete fails is refused, says so, and offers only Delete audio until it works", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.drained(id);
    h.emit({ type: "meeting.finalizeFailed", id, reason: "transcript", message: "model missing" });
    await h.settle();
    expect(h.store.get(id)).toMatchObject({ finalPassFailed: "other", audio: { kind: "present" } });
    const mic = NodePath.join(h.folder(id), "mic.pcm");

    disk.nextAudioDelete = "throws";
    expect(await h.recorder.deleteAudio(id)).toEqual({
      kind: "refused",
      message: "The audio could not be deleted. Try again.",
    });
    await h.settle();
    expect(h.store.get(id)).toMatchObject({ finalPassFailed: null, audio: { kind: "deleting" } });
    expect(await h.onDisk(id)).toMatchObject({
      finalPassFailed: null,
      audio: { kind: "deleting" },
    });
    expect(h.noticed.at(-1)).toEqual({ kind: "audioDeleteFailed" });
    expect(existsSync(mic)).toBe(true);
    expect((await h.recorder.retryFinalPass(id)).kind).toBe("refused");

    expect(await h.recorder.deleteAudio(id)).toEqual({ kind: "ok", id });
    await h.settle();
    expect(await h.onDisk(id)).toMatchObject({ finalPassFailed: null, audio: { kind: "gone" } });
    for (const name of AUDIO) {
      expect(existsSync(NodePath.join(h.folder(id), name)), name).toBe(false);
    }
  });

  test("after a partial Delete audio, Try again refuses and Resume deletes the rest before it records", async () => {
    const { h, id } = await partlyDeletedAudio();
    const helperCommands = h.sentTypes().length;
    expect(h.noticed.at(-1)).toEqual({ kind: "audioDeleteFailed" });

    expect(await h.recorder.retryFinalPass(id)).toEqual({
      kind: "refused",
      message: "There is no kept audio to transcribe again.",
    });
    expect(h.sentTypes().slice(helperCommands)).toEqual([]);
    expect(await h.store.transcript(id)).toMatchObject([
      { kind: "segment", source: "mic", text: TEN_WORDS },
      { kind: "segment", source: "system", text: "the other side said the date works for them" },
    ]);

    expect(await h.recorder.resume(id)).toEqual({ kind: "ok", id });
    await h.settle();
    expect(h.sentTypes().slice(helperCommands)).toEqual(["meeting.start"]);
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
    expect(h.store.get(id)).toMatchObject({
      status: { kind: "starting" },
      audio: { kind: "present" },
    });
  });

  test("a relaunch finishes a Delete audio that failed part way, and runs no final pass", async () => {
    const { h: first, id } = await partlyDeletedAudio();
    await first.store.settled();

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(h.noticed).toEqual([]);
    expect(h.sentTypes()).toEqual([]);
    expect(await h.onDisk(id)).toMatchObject({ finalPassFailed: null, audio: { kind: "gone" } });
    for (const name of AUDIO)
      expect(existsSync(NodePath.join(h.folder(id), name)), name).toBe(false);
  });

  test("a relaunch whose delete fails again says so, and running recovery twice changes nothing more", async () => {
    const { h: first, id } = await partlyDeletedAudio();
    await first.store.settled();

    const h = harness();
    disk.nextAudioDelete = "throws";
    await h.recorder.recover();
    await h.settle();
    expect(h.noticed).toEqual([{ kind: "audioDeleteFailed" }]);
    expect(await h.onDisk(id)).toMatchObject({ audio: { kind: "deleting" } });

    await h.recorder.recover();
    await h.settle();
    const settled = await h.onDisk(id);
    expect(settled).toMatchObject({ audio: { kind: "gone" } });
    await h.recorder.recover();
    await h.settle();
    expect(await h.onDisk(id)).toEqual(settled);
    expect(h.sentTypes()).toEqual([]);
  });

  test("a relaunch raises the notice of a failed final pass again, with its reason and whole audio", async () => {
    const first = harness();
    const id = await first.start();
    await first.segment(id, "mic", 0, TEN_WORDS);
    await first.recorder.stop(id);
    await first.drained(id);
    first.emit({
      type: "meeting.finalizeFailed",
      id,
      reason: "speakerModels",
      message: "speaker detection not downloaded",
    });
    await first.settle();
    await first.store.settled();

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(h.noticed).toEqual([{ kind: "finalPassFailed", reason: "speakerModels" }]);
  });

  test("a new meeting whose folder cannot be made is refused and asks the helper for nothing", async () => {
    const h = harness();
    await h.store.loaded();
    await readOnly(dir, async () => {
      await expect(h.recorder.start()).rejects.toThrow(/EACCES/);
      await h.settle();
      expect(h.sent).toEqual([]);
      expect(h.store.state().meetings).toEqual([]);
      expect(h.notices).toEqual([]);
    });
  });

  test("a start whose meeting.json write failed keeps its audio and transcript, and a relaunch finishes it", async () => {
    const first = harness();
    const result = await first.recorder.start();
    if (result.kind !== "ok") throw new Error("start refused");
    const { id } = result;
    await first.audio(id, 60_000);
    await meetingWritesFail(first.folder(id), async () => {
      first.emit({ type: "meeting.started", id, atMs: 0, mic: "active", system: "active" });
      await first.settle();
    });
    expect(first.store.get(id)?.status).toEqual({ kind: "recording", since: START });
    expect((await first.onDisk(id)).status).toEqual({ kind: "starting", from: "new" });
    await first.segment(id, "mic", 0, TEN_WORDS);

    const h = harness();
    h.advance(60 * 60_000);
    await h.recorder.recover();
    await h.settle();
    const recovered = h.store.get(id);
    expect(recovered?.status).toEqual({ kind: "transcribing", step: "draining" });
    expect(recovered?.spans).toHaveLength(1);
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
    expect(await h.store.transcript(id)).toMatchObject([{ kind: "segment", text: TEN_WORDS }]);
    expect(h.sentTypes()).toEqual(["meeting.transcribe"]);
    await h.drained(id);
    await h.finalized(id);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(await h.store.transcript(id)).toMatchObject([{ kind: "segment", text: TEN_WORDS }]);
  });

  test("a resumed leg whose meeting.json write failed keeps its audio, and a relaunch finishes it", async () => {
    const first = harness();
    const id = await first.start();
    await first.segment(id, "mic", 0, TEN_WORDS);
    await first.recorder.stop(id);
    await first.finish(id);
    expect(first.store.get(id)?.status.kind).toBe("ready");
    expect(existsSync(NodePath.join(first.folder(id), "mic.pcm"))).toBe(false);

    first.advance(60_000);
    expect(await first.recorder.resume(id)).toEqual({ kind: "ok", id });
    await first.settle();
    await first.audio(id, 60_000);
    await meetingWritesFail(first.folder(id), async () => {
      first.emit({ type: "meeting.started", id, atMs: 60_000, mic: "active", system: "active" });
      await first.settle();
    });
    expect(first.store.get(id)?.status.kind).toBe("recording");
    expect((await first.onDisk(id)).status).toEqual({ kind: "starting", from: "ready" });
    await first.segment(id, "mic", 60_000, "second leg words");

    const h = harness();
    h.advance(60 * 60_000);
    await h.recorder.recover();
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "draining" });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
    expect(h.sentTypes()).toEqual(["meeting.transcribe"]);
    await h.drained(id);
    await h.finalized(id);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
    expect((await h.store.transcript(id)).map((entry) => entry.kind)).toContain("segment");
  });

  test("a resume that never started on a meeting with kept audio is finished again by a relaunch", async () => {
    const first = harness();
    const id = await first.start();
    await first.segment(id, "mic", 0, TEN_WORDS);
    await first.recorder.stop(id);
    await first.drained(id);
    first.emit({ type: "meeting.finalizeFailed", id, reason: "transcript", message: "no model" });
    await first.settle();
    expect(first.store.get(id)).toMatchObject({
      status: { kind: "ready" },
      finalPassFailed: "other",
    });
    expect(await first.recorder.resume(id)).toEqual({ kind: "ok", id });
    await first.settle();
    expect((await first.onDisk(id)).status).toEqual({ kind: "starting", from: "ready" });

    const h = harness();
    h.advance(60 * 60_000);
    await h.recorder.recover();
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "draining" });
    expect(h.sent[0]).toMatchObject({
      type: "meeting.transcribe",
      fromMs: { mic: 2000, system: 0 },
    });
    await h.drained(id);
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.finalize", id });
    await h.finalized(id);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(h.store.get(id)?.spans).toHaveLength(2);
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
    expect(h.sentTypes()).not.toContain("meeting.start");
  });

  test("a start that never recorded is still removed by a relaunch", async () => {
    const first = harness();
    const result = await first.recorder.start();
    if (result.kind !== "ok") throw new Error("start refused");
    await first.store.settled();
    expect(existsSync(first.folder(result.id))).toBe(true);

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(h.store.get(result.id)).toBeNull();
    expect(existsSync(h.folder(result.id))).toBe(false);
    expect(h.sentTypes()).toEqual(["meeting.cancel"]);
  });

  test("a resume whose meeting.json write fails records nothing, stays ready and rejects", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.finish(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");
    const before = h.sent.length;
    await meetingWritesFail(h.folder(id), async () => {
      await expect(h.recorder.resume(id)).rejects.toThrow();
      await h.settle();
      expect(h.sent.slice(before)).toEqual([]);
      expect(h.store.get(id)?.status).toEqual({ kind: "ready" });
      expect((await h.onDisk(id)).status).toEqual({ kind: "ready" });
      expect(existsSync(NodePath.join(h.folder(id), "audio.json"))).toBe(false);
    });
  });

  test("live lines that could not be saved never ask Started by mistake, and an empty final pass keeps the audio", async () => {
    const h = harness();
    const id = await h.start();
    const transcript = NodePath.join(h.folder(id), "transcript.ndjson");
    await writeFile(transcript, "", { mode: 0o400 });
    try {
      await h.segment(id, "mic", 0, TEN_WORDS);
      expect(h.logs).toContainEqual(expect.stringContaining("saving a segment failed"));
      h.advance(60 * 60_000);
      await h.recorder.stop(id);
      await h.drained(id);
      expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
      expect(h.sent.at(-1)).toMatchObject({ type: "meeting.finalize", id });
      await h.finalized(id, []);
      expect(h.store.get(id)).toMatchObject({
        status: { kind: "ready" },
        finalPassFailed: "other",
      });
      expect(h.notices).toContain("finalPassFailed");
      expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
    } finally {
      await chmod(transcript, 0o600);
    }
  });

  test("an empty final pass after a failed live transcript keeps the audio and reports the failure", async () => {
    const h = harness();
    const id = await h.start();
    await h.audio(id, 60 * 60_000);
    h.advance(60 * 60_000);
    await h.recorder.stop(id);
    await h.drained(id, "speech model is not downloaded");
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
    await h.finalized(id, []);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: "other" });
    expect(h.notices).toContain("finalPassFailed");
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
    expect(await h.recorder.retryFinalPass(id)).toEqual({ kind: "ok", id });
  });

  test("an empty final pass after a drain the watchdog gave up on keeps the audio", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    h.emit({ type: "asr.status", state: "ready", message: null });
    const id = await h.start();
    await h.audio(id, 60 * 60_000);
    h.advance(60 * 60_000);
    await h.recorder.stop(id);
    await h.settle();
    await vi.advanceTimersByTimeAsync(TRANSCRIBE_IDLE_MS + 1000);
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
    await h.finalized(id, []);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: "other" });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("Try again after a relaunch keeps the audio when the final pass is empty again", async () => {
    const first = harness();
    const id = await first.start();
    await first.audio(id, 60 * 60_000);
    first.advance(60 * 60_000);
    await first.recorder.stop(id);
    await first.drained(id, "speech model is not downloaded");
    await first.finalized(id, []);
    expect(first.store.get(id)?.finalPassFailed).toBe("other");
    await first.store.settled();

    const h = harness();
    await h.store.loaded();
    await h.recorder.recover();
    await h.settle();
    expect(await h.recorder.retryFinalPass(id)).toEqual({ kind: "ok", id });
    await h.settle();
    await h.finalized(id, []);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: "other" });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("a relaunch after a resume that never started keeps kept audio through an empty pass", async () => {
    const first = harness();
    const id = await first.start();
    await first.audio(id, 60 * 60_000);
    first.advance(60 * 60_000);
    await first.recorder.stop(id);
    await first.drained(id, "speech model is not downloaded");
    await first.finalized(id, []);
    await first.recorder.resume(id);
    await first.settle();
    await first.store.settled();

    const h = harness();
    await h.store.loaded();
    await h.recorder.recover();
    await h.settle();
    await h.drained(id);
    await h.finalized(id, []);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: "other" });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("a last line that fails to save just before the drain never asks Started by mistake", async () => {
    const h = harness();
    const id = await h.start();
    await writeFile(NodePath.join(h.folder(id), "transcript.ndjson"), "", { mode: 0o400 });
    try {
      await h.recorder.stop(id);
      await h.settle();
      h.emit({
        type: "meeting.segment",
        id,
        source: "mic",
        startMs: 0,
        endMs: 2000,
        text: TEN_WORDS,
      });
      h.emit({ type: "meeting.drained", id, failure: null });
      await h.settle();
      expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
      expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
    } finally {
      await chmod(NodePath.join(h.folder(id), "transcript.ndjson"), 0o600);
    }
  });

  test("a last line saved just before the drain counts toward the word count", async () => {
    const h = harness();
    const id = await h.start();
    await h.recorder.stop(id);
    await h.settle();
    h.emit({
      type: "meeting.segment",
      id,
      source: "mic",
      startMs: 0,
      endMs: 2000,
      text: TEN_WORDS,
    });
    h.emit({ type: "meeting.drained", id, failure: null });
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
  });

  test("a resume after a whole live transcript needs a new one before an empty pass is believed", async () => {
    const h = harness();
    const id = await h.start();
    await h.recorder.pause(id);
    await h.drained(id);
    await h.recorder.resume(id);
    await h.settle();
    h.emit({ type: "meeting.started", id, atMs: 2000, mic: "active", system: "active" });
    await h.settle();
    await h.recorder.stop(id);
    await h.settle();
    h.emit({ type: "meeting.drained", id, failure: "speech model is not downloaded" });
    await h.settle();
    await h.finalized(id, []);
    expect(h.store.get(id)?.finalPassFailed).toBe("other");
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("a pause's drain that lands during the resume does not vouch for the next leg", async () => {
    const h = harness();
    const id = await h.start();
    await h.recorder.pause(id);
    await h.settle();
    await h.recorder.resume(id);
    await h.settle();
    await h.drained(id);
    h.emit({ type: "meeting.started", id, atMs: 2000, mic: "active", system: "active" });
    await h.settle();
    await h.drained(id);
    await h.audio(id, 60 * 60_000);
    await h.recorder.stop(id);
    await h.drained(id, "speech model is not downloaded");
    await h.finalized(id, []);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: "other" });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("a pause's drain that lands during the resume does not cover a next leg the watchdog gave up on", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    h.emit({ type: "asr.status", state: "ready", message: null });
    const id = await h.start();
    await h.recorder.pause(id);
    await h.settle();
    await h.recorder.resume(id);
    await h.settle();
    await h.drained(id);
    h.emit({ type: "meeting.started", id, atMs: 2000, mic: "active", system: "active" });
    await h.settle();
    await h.drained(id);
    await h.audio(id, 60 * 60_000);
    await h.recorder.stop(id);
    await h.settle();
    await vi.advanceTimersByTimeAsync(TRANSCRIBE_IDLE_MS + 1000);
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
    await h.finalized(id, []);
    expect(h.store.get(id)?.finalPassFailed).toBe("other");
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("a capture that opens after a cancelled resume is not covered by the drain before it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    h.emit({ type: "asr.status", state: "ready", message: null });
    const id = await h.start();
    await h.recorder.pause(id);
    await h.settle();
    await h.recorder.resume(id);
    await h.settle();
    await h.recorder.pause(id);
    await h.drained(id);
    h.emit({ type: "meeting.started", id, atMs: 2000, mic: "active", system: "active" });
    await h.settle();
    await h.audio(id, 60 * 60_000);
    await h.recorder.stop(id);
    await h.settle();
    await vi.advanceTimersByTimeAsync(TRANSCRIBE_IDLE_MS + 1000);
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
    await h.finalized(id, []);
    expect(h.store.get(id)?.finalPassFailed).toBe("other");
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("a drain that shares a tick with the next capture opening does not cover that capture", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    h.emit({ type: "asr.status", state: "ready", message: null });
    const id = await h.start();
    await h.recorder.pause(id);
    await h.settle();
    await h.recorder.resume(id);
    await h.settle();
    await h.recorder.pause(id);
    await h.settle();
    h.emit({ type: "meeting.drained", id, failure: null });
    h.emit({ type: "meeting.started", id, atMs: 2000, mic: "active", system: "active" });
    await h.settle();
    await h.audio(id, 60 * 60_000);
    await h.recorder.stop(id);
    await h.settle();
    await vi.advanceTimersByTimeAsync(TRANSCRIBE_IDLE_MS + 1000);
    await h.settle();
    await h.finalized(id, []);
    expect(h.store.get(id)?.finalPassFailed).toBe("other");
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("a failed drain takes back the clean one before it", async () => {
    const h = harness();
    const id = await h.start();
    await h.recorder.pause(id);
    await h.drained(id);
    await h.recorder.stop(id);
    await h.drained(id, "speech model is not downloaded");
    await h.finalized(id, []);
    expect(h.store.get(id)?.finalPassFailed).toBe("other");
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("an early line that failed to save still counts after a later line saves", async () => {
    const h = harness();
    const id = await h.start();
    const transcript = NodePath.join(h.folder(id), "transcript.ndjson");
    await writeFile(transcript, "", { mode: 0o400 });
    await h.segment(id, "mic", 0, TEN_WORDS);
    await chmod(transcript, 0o600);
    await h.segment(id, "mic", 3000, "ok");
    await h.recorder.stop(id);
    await h.drained(id);
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
  });

  test("a quiet leg after a finished meeting finishes normally and keeps the transcript", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.finish(id);
    await h.recorder.resume(id);
    await h.settle();
    h.emit({ type: "meeting.started", id, atMs: 3000, mic: "active", system: "active" });
    await h.settle();
    await h.audio(id);
    await h.recorder.stop(id);
    await h.drained(id);
    await h.finalized(id, []);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(h.notices).toEqual([]);
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
    expect(await h.store.transcript(id)).toContainEqual(
      expect.objectContaining({ text: TEN_WORDS }),
    );
  });

  test("a line that failed is forgotten once a good final pass removed its audio", async () => {
    const h = harness();
    const id = await h.start();
    const transcript = NodePath.join(h.folder(id), "transcript.ndjson");
    await writeFile(transcript, "", { mode: 0o400 });
    await h.segment(id, "mic", 0, TEN_WORDS);
    await chmod(transcript, 0o600);
    await h.recorder.stop(id);
    await h.drained(id);
    await h.finalized(id, [
      { source: "mic", startMs: 0, endMs: 2000, text: TEN_WORDS, speaker: null },
    ]);
    await h.recorder.resume(id);
    await h.settle();
    h.emit({ type: "meeting.started", id, atMs: 3000, mic: "active", system: "active" });
    await h.settle();
    await h.audio(id);
    await h.recorder.stop(id);
    await h.drained(id);
    await h.finalized(id, []);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
  });

  test("a line that failed is forgotten once Delete audio removed its audio", async () => {
    const h = harness();
    const id = await h.start();
    const transcript = NodePath.join(h.folder(id), "transcript.ndjson");
    await writeFile(transcript, "", { mode: 0o400 });
    await h.segment(id, "mic", 0, TEN_WORDS);
    await chmod(transcript, 0o600);
    await h.recorder.stop(id);
    await h.drained(id);
    await h.finalized(id, []);
    expect(h.store.get(id)?.finalPassFailed).toBe("other");
    expect(await h.recorder.deleteAudio(id)).toEqual({ kind: "ok", id });
    await h.settle();
    await h.recorder.resume(id);
    await h.settle();
    h.emit({ type: "meeting.started", id, atMs: 3000, mic: "active", system: "active" });
    await h.settle();
    await h.audio(id);
    await h.recorder.stop(id);
    await h.drained(id);
    expect(h.store.get(id)?.status).toEqual({ kind: "confirmingShort" });
  });

  test("an empty final pass over a silent meeting the live transcript heard whole finishes it and deletes the audio", async () => {
    const h = harness();
    const id = await h.start();
    await h.recorder.stop(id);
    await h.drained(id);
    expect(h.store.get(id)?.status).toEqual({ kind: "confirmingShort" });
    await h.recorder.keep(id);
    await h.settle();
    await h.finalized(id, []);
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(h.notices).toEqual([]);
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(false);
  });

  test("a final pass does not time out while speech recognition is still loading", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const first = harness();
    const id = await first.start();
    await first.segment(id, "mic", 0, TEN_WORDS);
    await first.store.settled();

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    h.emit({ type: "asr.status", state: "loading", message: null });
    await vi.advanceTimersByTimeAsync(5 * TRANSCRIBE_IDLE_MS);
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "transcribing", step: "draining" });
    expect(h.notices).toEqual([]);

    h.emit({ type: "asr.status", state: "ready", message: null });
    await h.drained(id);
    await h.finalized(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");
    expect(h.store.get(id)?.finalPassFailed).toBeNull();
    expect(h.notices).not.toContain("finalPassFailed");
  });

  test("a final pass that never reports fails once recognition could have run it, and keeps the audio", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    h.emit({ type: "asr.status", state: "ready", message: null });
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.drained(id);
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    await h.settle();
    expect(h.store.get(id)?.finalPassFailed).toBe("other");
    expect(h.notices).toEqual(["finalPassFailed"]);
    expect(existsSync(NodePath.join(h.folder(id), "mic.pcm"))).toBe(true);
  });

  test("a failed final pass can be tried again, or its audio deleted, after a relaunch too", async () => {
    const first = harness();
    const id = await first.start();
    await first.segment(id, "mic", 0, TEN_WORDS);
    await first.recorder.stop(id);
    await first.drained(id);
    first.emit({
      type: "meeting.finalizeFailed",
      id,
      reason: "speakerModels",
      message: "speaker detection not downloaded",
    });
    await first.settle();
    expect(first.store.get(id)?.finalPassFailed).toBe("speakerModels");

    const h = harness();
    await h.store.loaded();
    expect(h.store.get(id)?.finalPassFailed).toBe("speakerModels");
    expect(await h.recorder.retryFinalPass(id)).toEqual({ kind: "ok", id });
    await h.settle();
    expect(h.sentTypes()).toEqual(["meeting.finalize"]);
    h.emit({ type: "meeting.finalizeFailed", id, reason: "speakers", message: "diarizer crashed" });
    await h.settle();
    expect(h.store.get(id)?.finalPassFailed).toBe("other");

    expect(await h.recorder.deleteAudio(id)).toEqual({ kind: "ok", id });
    await h.settle();
    expect(h.store.get(id)?.finalPassFailed).toBeNull();
    for (const name of ["mic.pcm", "system.pcm", "audio.json"]) {
      expect(existsSync(NodePath.join(h.folder(id), name)), name).toBe(false);
    }
    expect(await h.store.transcript(id)).toMatchObject([{ kind: "segment", text: TEN_WORDS }]);
    expect(await h.recorder.deleteAudio(id)).toEqual({
      kind: "refused",
      message: "There is no kept audio to delete.",
    });
  });

  test("a relaunch deletes the audio of a finished meeting whose delete failed", async () => {
    const first = harness();
    const id = await first.start();
    await first.segment(id, "mic", 0, TEN_WORDS);
    await first.recorder.stop(id);
    await first.drained(id);
    disk.nextAudioDelete = "throws";
    await first.finalized(id, FINAL_PASS);
    expect(first.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(existsSync(NodePath.join(first.folder(id), "mic.pcm"))).toBe(true);

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(h.store.get(id)?.status.kind).toBe("ready");
    expect(await h.store.transcript(id)).toMatchObject([{ text: "We agreed to ship the beta" }]);
    for (const name of AUDIO)
      expect(existsSync(NodePath.join(h.folder(id), name)), name).toBe(false);
  });

  test("a relaunch deletes the audio of a finished meeting when Voice quit before deleting it", async () => {
    const left = await quitBeforeAudioDelete(0);
    expect(left).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(h.store.get(left.id)?.status.kind).toBe("ready");
    expect(await h.store.transcript(left.id)).toMatchObject([
      { text: "We agreed to ship the beta" },
    ]);
    for (const name of AUDIO)
      expect(existsSync(NodePath.join(dir, left.id, name)), name).toBe(false);
  });

  test("a relaunch deletes the audio of a meeting Voice quit on before summarizing, and summarizes it", async () => {
    const left = await quitBeforeAudioDelete(6 * 60_000);
    expect(left).toMatchObject({ status: { kind: "summarizing" }, finalPassFailed: null });

    const summarized: MeetingId[] = [];
    const h = harness({ summarizer: summarizerInto(summarized) });
    await h.recorder.recover();
    await h.settle();
    expect(summarized).toEqual([left.id]);
    expect(h.store.get(left.id)?.status.kind).toBe("ready");
    for (const name of AUDIO)
      expect(existsSync(NodePath.join(dir, left.id, name)), name).toBe(false);
  });

  test("a relaunch that cannot write meeting.json still deletes that audio and summarizes", async () => {
    const { id } = await quitBeforeAudioDelete(6 * 60_000);

    const summarized: MeetingId[] = [];
    const h = harness({ summarizer: summarizerInto(summarized) });
    await meetingWritesFail(h.folder(id), async () => {
      await h.recorder.recover();
      await h.settle();
    });
    expect(summarized).toEqual([id]);
    for (const name of AUDIO) expect(existsSync(NodePath.join(dir, id, name)), name).toBe(false);
  });

  test("a relaunch after the audio was deleted but meeting.json could not say so saves gone and says nothing", async () => {
    const { id, audio } = await quitBeforeAudioDelete(0);
    expect(audio).toEqual({ kind: "deleting" });
    for (const name of AUDIO) await rm(NodePath.join(dir, id, name), { force: true });

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(await h.onDisk(id)).toMatchObject({
      status: { kind: "ready" },
      audio: { kind: "gone" },
    });
    expect(h.notices).toEqual([]);
    expect(h.sentTypes()).toEqual([]);
  });

  test("a relaunch deletes the empty audio files a resume that never recorded left on a finished meeting", async () => {
    const first = harness();
    const id = await finishedMeeting(first);
    await first.recorder.resume(id);
    await first.settle();
    await writeFile(NodePath.join(first.folder(id), "mic.pcm"), "");
    disk.nextAudioDelete = "throws";
    first.emit({ type: "meeting.failed", id, message: "the microphone could not be opened" });
    await first.settle();
    expect(await first.onDisk(id)).toMatchObject({
      status: { kind: "ready" },
      audio: { kind: "deleting" },
    });
    expect(audioFilesIn(first.folder(id))).toEqual(["mic.pcm"]);

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(h.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(audioFilesIn(h.folder(id))).toEqual([]);
    expect(h.sentTypes()).toEqual([]);
  });

  test("a relaunch after Voice quit while a finished meeting resumed leaves no audio files", async () => {
    const first = harness();
    const id = await finishedMeeting(first);
    await first.recorder.resume(id);
    await first.settle();
    expect((await first.onDisk(id)).status).toEqual({ kind: "starting", from: "ready" });
    expect(audioFilesIn(first.folder(id))).toEqual(["audio.json"]);

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "ready" });
    expect(audioFilesIn(h.folder(id))).toEqual([]);
    expect(h.sentTypes()).toEqual([]);
  });

  test("a relaunch after Voice quit while a resume cleared leftover audio does not transcribe that audio", async () => {
    const first = harness();
    const id = await first.start();
    await first.segment(id, "mic", 0, TEN_WORDS);
    await first.recorder.stop(id);
    await first.drained(id);
    disk.nextAudioDelete = "throws";
    await first.finalized(id, FINAL_PASS);
    expect(first.store.get(id)).toMatchObject({ status: { kind: "ready" }, finalPassFailed: null });
    expect(existsSync(NodePath.join(first.folder(id), "mic.pcm"))).toBe(true);
    const transcript = await first.store.transcript(id);

    disk.nextAudioDelete = "hangs";
    void first.recorder.resume(id);
    await vi.waitFor(() => expect(disk.nextAudioDelete).toBe("works"));

    const h = harness();
    await h.recorder.recover();
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({ kind: "ready" });
    expect(await h.store.transcript(id)).toEqual(transcript);
    for (const type of ["meeting.start", "meeting.transcribe", "meeting.finalize"])
      expect(h.sentTypes()).not.toContain(type);
    for (const name of AUDIO)
      expect(existsSync(NodePath.join(h.folder(id), name)), name).toBe(false);
  });

  test("live lines that arrive after the meeting finished are not appended", async () => {
    const h = harness();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.finish(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");
    const before = await h.store.transcript(id);
    await h.segment(id, "system", 9000, "late line");
    expect(await h.store.transcript(id)).toEqual(before);
  });

  test("starting a meeting keeps one still asking whether it started by mistake", async () => {
    const h = harness();
    const short = await h.start();
    await h.recorder.stop(short);
    await h.drained(short);
    expect(h.store.get(short)?.status.kind).toBe("confirmingShort");
    const next = await h.start();
    expect(next).not.toBe(short);
    expect(h.store.get(short)?.status).toEqual({ kind: "transcribing", step: "finalizing" });
  });

  test("an unanswered silence prompt stops the recording, and speech or a yes keeps it going", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = harness();
    const id = await h.start();
    const at = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      await h.settle();
    };
    await at(SILENCE_PROMPT_MS);
    await h.segment(id, "system", 0, "still here");
    await at(SILENCE_STOP_MS);
    expect(h.store.get(id)?.status.kind).toBe("recording");

    await at(SILENCE_PROMPT_MS - SILENCE_STOP_MS);
    h.recorder.keepRecording(id);
    await at(SILENCE_STOP_MS);
    expect(h.store.get(id)?.status.kind).toBe("recording");

    await at(SILENCE_PROMPT_MS);
    expect(h.store.get(id)?.status.kind).toBe("finishing");
    expect(h.notices).toEqual(["silence", "silence", "silence", "silenceStopped"]);
  });

  test("summary progress shows on the meeting, and closing Voice stops a summary without failing it", async () => {
    const { promise: running, resolve: started } = Promise.withResolvers<void>();
    const h = harness({
      summarizer: {
        summarizeMeeting: async (_id, { signal, onProgress }) => {
          onProgress?.({ step: 1, total: 2 });
          started();
          await new Promise((_resolve, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason)),
          );
          return { ok: true };
        },
        generateTitle: async () => ({ ok: true, title: null }),
      },
    });
    const id = await h.start();
    h.advance(6 * 60_000);
    await h.segment(id, "mic", 0, TEN_WORDS);
    await h.recorder.stop(id);
    await h.drained(id);
    h.emit({ type: "meeting.finalized", id, segments: [], speakers: [] });
    await running;
    h.recorder.dispose();
    await h.settle();
    expect(h.store.get(id)?.status).toEqual({
      kind: "summarizing",
      progress: { step: 1, total: 2 },
    });
    expect(h.store.get(id)?.summary).toEqual({ kind: "none" });
  });
});

function calendarAsks(h: ReturnType<typeof harness>) {
  return h.sent.filter(({ type }) => type === "calendar.attendees");
}

async function namingFromCalendar() {
  const h = harness();
  await h.store.updateSettings({ nameFromCalendar: true });
  return h;
}

describe("calendar attendees", () => {
  const ada = { name: "Ada Example", email: "ada@example.com" };
  const grace = { name: "Grace Example", email: null };

  test("the calendar is read only while the setting is on, from the next Stop, and saved guests stay", async () => {
    const h = harness();
    await finishedMeeting(h);
    expect(calendarAsks(h)).toEqual([]);

    await h.store.updateSettings({ nameFromCalendar: true });
    const named = await finishedMeeting(h);
    expect(calendarAsks(h)).toMatchObject([{ id: named }]);
    h.emit({ type: "calendar.attendees", id: named, attendees: [ada] });
    await h.settle();

    await h.store.updateSettings({ nameFromCalendar: false });
    await finishedMeeting(h);
    expect(calendarAsks(h)).toHaveLength(1);
    expect(h.store.get(named)?.attendees).toEqual([ada]);
  });

  test("Stop asks once who was invited, from the meeting's start to the stop, and finishes without an answer", async () => {
    const h = await namingFromCalendar();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(25 * 60_000);
    await h.recorder.stop(id);
    await h.settle();
    expect(calendarAsks(h)).toEqual([
      { type: "calendar.attendees", id, startedAt: START, endedAt: START + 25 * 60_000 },
    ]);
    expect(h.sentTypes()).toContain("meeting.stop");

    await h.finish(id);
    expect(h.store.get(id)?.status.kind).toBe("ready");
    expect(calendarAsks(h)).toHaveLength(1);
    expect(h.store.get(id)?.attendees).toBeNull();
  });

  test("Pause asks nothing, and Stop on the paused meeting asks once", async () => {
    const h = await namingFromCalendar();
    const id = await h.start();
    await h.segment(id, "mic", 0, TEN_WORDS);
    h.advance(60_000);
    await h.recorder.pause(id);
    await h.drained(id);
    expect(calendarAsks(h)).toEqual([]);

    h.advance(60_000);
    await h.recorder.stop(id);
    await h.settle();
    expect(calendarAsks(h)).toEqual([
      { type: "calendar.attendees", id, startedAt: START, endedAt: START + 2 * 60_000 },
    ]);
    expect(h.sent.at(-1)).toMatchObject({ type: "meeting.transcribe", id });
  });

  test("an answer with a list is saved on the meeting", async () => {
    const h = await namingFromCalendar();
    const id = await finishedMeeting(h);
    h.emit({ type: "calendar.attendees", id, attendees: [ada, grace] });
    await h.settle();
    expect(h.store.get(id)?.attendees).toEqual([ada, grace]);
    expect((await h.onDisk(id)).attendees).toEqual([ada, grace]);
  });

  test("an answer without calendar access keeps the attendees the meeting has", async () => {
    const h = await namingFromCalendar();
    const id = await finishedMeeting(h);
    h.emit({ type: "calendar.attendees", id, attendees: [ada] });
    await h.settle();
    h.emit({ type: "calendar.attendees", id, attendees: null });
    await h.settle();
    expect(h.store.get(id)?.attendees).toEqual([ada]);
    expect((await h.onDisk(id)).attendees).toEqual([ada]);
  });

  test("an answer for a deleted meeting changes nothing", async () => {
    const h = await namingFromCalendar();
    const id = await finishedMeeting(h);
    await h.recorder.remove(id);
    await h.settle();
    h.emit({ type: "calendar.attendees", id, attendees: [ada] });
    await h.settle();
    expect(h.store.get(id)).toBeNull();
    expect(existsSync(h.folder(id))).toBe(false);
    expect(h.logs).toEqual([]);
  });
});
