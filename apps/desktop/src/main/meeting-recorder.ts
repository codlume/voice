import { randomUUID } from "node:crypto";
import { readdir, readFile, rm, stat } from "node:fs/promises";
import * as NodePath from "node:path";

import type { Microphone } from "../shared/api.ts";
import type { DictationLanguage } from "../shared/dictation-language.ts";
import {
  isCapturing,
  isLive,
  meetingToggle,
  recordedMs,
  type AudioLoss,
  type Marker,
  type MarkerKind,
  type Meeting,
  type MeetingCommandResult,
  type MeetingId,
  type MeetingNotice,
  type MeetingPartial,
  type MeetingSource,
  type MeetingTranscriptChange,
  type Segment,
  type TranscriptEntry,
} from "../shared/meetings.ts";
import { writeFileAtomic } from "./atomic-file.ts";
import type { Log } from "./diagnostics-scrub.ts";
import { applyFinalPass, type MeetingVoice } from "./meeting-final-pass.ts";
import {
  SILENCE_PROMPT_MS,
  step,
  type MeetingEffect,
  type MeetingEvent,
  type Step,
  type Timer,
  type Watch,
} from "./meeting-lifecycle.ts";
import type { MeetingSummarizer } from "./meeting-summary.ts";
import type { MeetingVoices } from "./meeting-voices.ts";
import type { MeetingsStore } from "./meetings-store.ts";
import type { HelperCommand, HelperEvent, MeetingCursor } from "./protocol.ts";
import { uiText, type PlainMessageKey } from "./ui-text.ts";

export type MeetingRecorder = {
  start(): Promise<MeetingCommandResult>;
  toggle(): Promise<MeetingCommandResult>;
  pause(id: MeetingId): Promise<MeetingCommandResult>;
  resume(id: MeetingId): Promise<MeetingCommandResult>;
  stop(id: MeetingId): Promise<MeetingCommandResult>;
  keep(id: MeetingId): Promise<MeetingCommandResult>;
  discard(id: MeetingId): Promise<MeetingCommandResult>;
  generateSummary(id: MeetingId): Promise<MeetingCommandResult>;
  retryFinalPass(id: MeetingId): Promise<MeetingCommandResult>;
  deleteAudio(id: MeetingId): Promise<MeetingCommandResult>;
  keepRecording(id: MeetingId): void;
  remove(id: MeetingId): Promise<void>;
  onHelperEvent(event: HelperEvent): void;
  helperExited(): void;
  recover(): Promise<void>;
  settled(): Promise<void>;
  dispose(): void;
};

export type MeetingRecorderDeps = {
  store: MeetingsStore;
  dir: string;
  send: (command: HelperCommand) => boolean;
  capture: () => { language: DictationLanguage; microphone: Microphone | null };
  systemAudioSupported: () => boolean;
  onTranscript: (change: MeetingTranscriptChange) => void;
  onPartial?: (partial: MeetingPartial) => void;
  onNotice: (id: MeetingId, notice: MeetingNotice) => void;
  summarizer: Pick<MeetingSummarizer, "summarizeMeeting" | "generateTitle">;
  voices: Pick<MeetingVoices, "recognizing" | "people" | "save" | "matched">;
  log: Log;
  now?: () => number;
};

export const START_TIMEOUT_MS = 10_000;
export const TRANSCRIBE_IDLE_MS = 60_000;
const FINAL_PASS_TIMEOUT_MS = 20 * 60_000;
const WATCH_MS: Record<Watch, number> = {
  start: START_TIMEOUT_MS,
  drain: TRANSCRIBE_IDLE_MS,
  finalPass: FINAL_PASS_TIMEOUT_MS,
};

const PCM_FILES = ["mic.pcm", "system.pcm"] as const;
/** Older builds also wrote `output.ndjson`, so a delete still removes it. */
const AUDIO_FILES = [...PCM_FILES, "output.ndjson", "audio.json"] as const;
const PCM_BYTES_PER_MS = 32;

const REFUSALS: Partial<Record<MeetingEvent["type"], PlainMessageKey>> = {
  pause: "meetingNotRecording",
  resume: "meetingCannotResume",
  stop: "meetingNotRecording",
  keep: "meetingNoLongerKeepable",
  discard: "meetingNoLongerDiscardable",
  generateSummary: "meetingSummaryNotNow",
  retryFinalPass: "meetingNoAudioToRetranscribe",
  deleteAudio: "meetingNoAudioToDelete",
};

/** What a command tells the user when one of its effects fails. Commands not listed report ok. */
const FAILURES: Partial<Record<MeetingEvent["type"], PlainMessageKey>> = {
  deleteAudio: "meetingAudioDeleteFailed",
  discard: "meetingDeleteFailed",
};

const takesLiveLines = (meeting: Meeting) =>
  meeting.status.kind !== "summarizing" && meeting.status.kind !== "ready";

/** The event that reports an effect that threw. */
function failureOf(effect: MeetingEffect): MeetingEvent | null {
  switch (effect.type) {
    case "startCapture":
      return { type: "captureFailed", leg: effect.leg, message: uiText("meetingStartFailed") };
    case "drain":
      return { type: "stalled", watch: "drain" };
    case "finalize":
    case "applyFinalPass":
      return { type: "finalizeFailed", reason: "other" };
    case "deleteAudio":
      return { type: "audioDeleteFailed" };
    default:
      return null;
  }
}

type Watchdog = { watch: Watch; timer: NodeJS.Timeout | null };

type Applied = "unchanged" | "changed" | "failed";

/** A helper event that answers one `meeting.start`. */
type StartAnswer = Extract<HelperEvent, { start: number }>;

/** A meeting's latest summary or title work. Aborting it also aborts the work it waits for. */
type SummaryWork = { abort(reason?: Error): void; settled: Promise<void> };

export function createMeetingRecorder(deps: MeetingRecorderDeps): MeetingRecorder {
  const { store, log } = deps;
  const now = deps.now ?? Date.now;
  const summaries = new Map<MeetingId, SummaryWork>();
  const timers = new Map<MeetingId, Map<Timer, NodeJS.Timeout>>();
  const watchdogs = new Map<MeetingId, Watchdog>();
  const silence = new Map<MeetingId, NodeJS.Timeout>();
  const legStart = new Map<MeetingId, number>();
  const linesSaved = new Map<MeetingId, Promise<boolean>>();
  const heardWhole = new Set<MeetingId>();
  /** Meetings with a `meeting.start` the helper has not answered, which can still make files. */
  const starts = new Set<MeetingId>();
  /** The `start` of the last `meeting.start` sent for each meeting. */
  const lastStart = new Map<MeetingId, number>();
  let startsSent = 0;
  let recognizing = false;
  const lanes = new Map<MeetingId, Promise<unknown>>();
  let decisions: Promise<unknown> = Promise.resolve();
  function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
    const decided = decisions.then(work);
    decisions = decided.catch(() => {});
    return decided;
  }
  const inflight = new Set<Promise<unknown>>();

  function background(what: string, work: Promise<unknown>) {
    const tracked = work.catch((error) => log(`meetings: ${what} failed (${String(error)})`));
    inflight.add(tracked);
    void tracked.finally(() => inflight.delete(tracked));
  }

  async function summaryWork(id: MeetingId, work: (signal: AbortSignal) => Promise<unknown>) {
    const before = summaries.get(id);
    const controller = new AbortController();
    const { signal } = controller;
    const settled = Promise.withResolvers<void>();
    const current: SummaryWork = {
      abort(reason) {
        before?.abort(reason);
        controller.abort(reason);
      },
      settled: settled.promise,
    };
    summaries.set(id, current);
    try {
      // Aborting a running model step can stop the whole model process, which fails this work
      // too. A summary keeps the title a finished title step wrote, so the wait costs nothing.
      await before?.settled;
      if (!signal.aborted) await work(signal);
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      if (summaries.get(id) === current) summaries.delete(id);
      settled.resolve();
    }
  }

  const folder = (id: MeetingId) => NodePath.join(deps.dir, id);
  const config = () => store.state().settings;

  function dispatch(
    id: MeetingId,
    event: MeetingEvent,
    wanted: () => boolean = () => true,
  ): Promise<Applied> {
    const next = (lanes.get(id) ?? Promise.resolve()).then(() =>
      wanted() ? apply(id, event) : "unchanged",
    );
    const lane = next.catch((error) => log(`meetings: ${event.type} failed (${String(error)})`));
    lanes.set(id, lane);
    void lane.then(() => {
      if (lanes.get(id) === lane) lanes.delete(id);
    });
    return next;
  }

  const answersLastStart = (answer: StartAnswer) =>
    lastStart.get(answer.id as MeetingId) === answer.start;

  /**
   * Passes on what a helper answer means for its meeting. A resume queued before the answer came
   * sends its start first, so the answer is checked again when its turn comes.
   */
  function answered(answer: StartAnswer, event: MeetingEvent) {
    const still = () => answersLastStart(answer);
    background(answer.type, dispatch(answer.id as MeetingId, event, still));
  }

  async function apply(id: MeetingId, event: MeetingEvent): Promise<Applied> {
    let before = null as Meeting | null;
    let stepped: Step = { meeting: null, effects: [] };
    await store.upsert(id, (latest) => {
      before = latest;
      stepped = step(latest, event, now(), config());
      // A resume that ends before it records deletes only what its start made. A relaunch reads
      // the saved `starting` without those files as the same `ready`, so that delete does not
      // wait for meeting.json. Waiting would leave the meeting stuck in `starting`.
      const endsResume = latest?.status.kind === "starting";
      const mustPersist = stepped.effects.some(
        ({ type }) => type === "startCapture" || (type === "deleteAudio" && !endsResume),
      );
      return { meeting: stepped.meeting, mustPersist };
    });
    const { meeting, effects } = stepped;
    if (meeting !== null && meeting.status !== before?.status) statusChanged(id, before, meeting);
    let applied: Applied = meeting !== before || effects.length > 0 ? "changed" : "unchanged";
    for (const effect of effects) {
      if (!(await runOrFail(id, meeting ?? before, effect))) applied = "failed";
    }
    return applied;
  }

  function statusChanged(id: MeetingId, before: Meeting | null, after: Meeting) {
    unwatch(id);
    const recording = after.status.kind === "recording";
    if (before?.status.kind === "recording" && !recording) {
      clearTimers(id);
      clearSilence(id);
    }
    if (recording && before?.status.kind !== "recording") armSilence(id);
    const finishing = after.status.kind === "finishing" && before?.status.kind !== "finishing";
    if (finishing && config().nameFromCalendar) {
      deps.send({ type: "calendar.attendees", id, startedAt: after.createdAt, endedAt: now() });
    }
  }

  async function runOrFail(
    id: MeetingId,
    meeting: Meeting | null,
    effect: MeetingEffect,
  ): Promise<boolean> {
    try {
      await run(id, meeting, effect);
      return true;
    } catch (error) {
      log(`meetings: ${effect.type} failed (${String(error)})`);
      const failed = failureOf(effect);
      if (failed) background(effect.type, dispatch(id, failed));
      return false;
    }
  }

  async function run(id: MeetingId, meeting: Meeting | null, effect: MeetingEffect) {
    switch (effect.type) {
      case "startCapture": {
        if (meeting === null) return;
        heardWhole.delete(id);
        const { language, microphone } = deps.capture();
        const length = await audioLength(id);
        const baseMs = await audioBase(meeting);
        if (length === null) {
          await writeFileAtomic(
            NodePath.join(folder(id), "audio.json"),
            JSON.stringify({ baseMs }),
            { mode: 0o600 },
          );
        }
        const fromMs = await cursor(id);
        startsSent += 1;
        const sent = deps.send({
          type: "meeting.start",
          id,
          start: startsSent,
          dir: folder(id),
          baseMs,
          fromMs,
          language,
          microphone,
        });
        if (sent) {
          starts.add(id);
          lastStart.set(id, startsSent);
        } else {
          const message = uiText("meetingReconnecting");
          background("start", dispatch(id, { type: "captureFailed", leg: effect.leg, message }));
        }
        return;
      }
      case "stopCapture":
        deps.send({ type: "meeting.stop", id });
        return;
      case "drain":
        if (meeting === null) return;
        deps.send({
          type: "meeting.transcribe",
          id,
          dir: folder(id),
          baseMs: await audioBase(meeting),
          fromMs: await cursor(id),
          language: deps.capture().language,
        });
        return;
      case "finalize":
        if (meeting === null) return;
        deps.send({
          type: "meeting.finalize",
          id,
          dir: folder(id),
          baseMs: await audioBase(meeting),
          language: deps.capture().language,
        });
        return;
      case "applyFinalPass": {
        if (meeting === null) return;
        const fromMs = await audioBase(meeting);
        const live = await store.transcript(id);
        if (
          effect.segments.length === 0 &&
          (!heardWhole.has(id) ||
            meeting.finalPassFailed !== null ||
            live.some((entry) => entry.kind === "segment" && entry.startMs >= fromMs))
        ) {
          log(`meetings: ${id} final pass found no words where the live transcript was not sure`);
          background("final pass", dispatch(id, { type: "finalizeFailed", reason: "other" }));
          return;
        }
        const people = deps.voices.recognizing() ? await deps.voices.people() : null;
        let voices: MeetingVoice[] = [];
        await store.replaceTranscript(id, (current, transcript) => {
          const pass = applyFinalPass(
            current,
            transcript,
            effect.segments,
            fromMs,
            people ? { voices: { speakers: effect.speakers, people } } : {},
          );
          voices = pass.voices;
          return pass;
        });
        background("final pass", dispatch(id, { type: "finalized" }));
        // The transcript is saved, so keeping the voices cannot fail the final pass.
        background("meeting voices", keepVoices(id, voices));
        return;
      }
      case "deleteAudio":
        await deleteAudio(id);
        forgetLive(id);
        // The files are gone, so a meeting.json that cannot say so is not a failed delete: the
        // next launch finds `deleting`, removes nothing, and saves `gone`.
        if (!starts.has(id)) {
          await store.upsert(id, (latest) => ({
            meeting:
              latest?.audio.kind === "deleting" ? { ...latest, audio: { kind: "gone" } } : latest,
            mustPersist: false,
          }));
        }
        return;
      case "watch":
        arm(id, effect.watch);
        return;
      case "schedule": {
        const legTimers = timers.get(id) ?? new Map<Timer, NodeJS.Timeout>();
        clearTimeout(legTimers.get(effect.timer));
        const fire = () =>
          background(
            "timer",
            dispatch(id, { type: "timer", leg: effect.leg, timer: effect.timer }),
          );
        legTimers.set(effect.timer, setTimeout(fire, effect.inMs));
        timers.set(id, legTimers);
        return;
      }
      case "mark":
        if (meeting === null) return;
        await mark(meeting, effect.marker);
        return;
      case "summarize":
        background("summary", summarize(id));
        return;
      case "cancelSummary":
        summaries.get(id)?.abort(new Error("Meeting resumed"));
        return;
      case "generateTitle":
        background(
          "title",
          summaryWork(id, (signal) => deps.summarizer.generateTitle(id, { signal })),
        );
        return;
      case "delete":
        await store.remove(id);
        summaries.get(id)?.abort(new Error("Meeting deleted"));
        clearTimers(id);
        clearSilence(id);
        unwatch(id);
        legStart.delete(id);
        forgetLive(id);
        deps.send({ type: "meeting.cancel", id });
        return;
      case "notify":
        deps.onNotice(id, effect.notice);
        return;
    }
  }

  async function keepVoices(id: MeetingId, voices: readonly MeetingVoice[]) {
    await deps.voices.save(id, voices);
    await deps.voices.matched(voices);
  }

  function removeFolderOfDeleted(id: MeetingId) {
    if (lastStart.has(id)) background("delete", store.remove(id));
  }

  function forgetLive(id: MeetingId) {
    linesSaved.delete(id);
    heardWhole.delete(id);
  }

  function summarize(id: MeetingId) {
    return summaryWork(id, async (signal) => {
      let ok = false;
      try {
        ({ ok } = await deps.summarizer.summarizeMeeting(id, {
          signal,
          onProgress: (reached) => {
            if (signal.aborted) return;
            const event = { type: "summaryProgress", progress: reached } as const;
            background("summary progress", dispatch(id, event));
          },
        }));
      } finally {
        if (!signal.aborted) await dispatch(id, { type: ok ? "summarized" : "summaryFailed" });
      }
    });
  }

  async function segment(event: Extract<HelperEvent, { type: "meeting.segment" }>) {
    const id = event.id as MeetingId;
    const meeting = store.get(id);
    if (!meeting || !takesLiveLines(meeting)) return;
    const base = {
      kind: "segment",
      id: randomUUID(),
      startMs: event.startMs,
      endMs: event.endMs,
      text: event.text,
    } as const;
    const entry: Segment =
      event.source === "mic"
        ? { ...base, source: "mic" }
        : { ...base, source: "system", speakerId: null };
    await save(id, [entry]);
    if (watchdogs.get(id)?.watch === "drain") progress(id);
    if (silence.has(id)) heard(id);
  }

  async function mark(meeting: Meeting, kind: MarkerKind) {
    const resumedAt = kind === "resumed" ? legStart.get(meeting.id) : undefined;
    const atMs = resumedAt ?? (await audioNow(meeting));
    const marker: Marker = { kind: "marker", marker: kind, atMs };
    await save(meeting.id, [marker]);
  }

  async function save(id: MeetingId, entries: readonly TranscriptEntry[]) {
    const revision = await store.append(id, entries);
    if (revision !== null) deps.onTranscript({ id, entries, revision });
  }

  function systemAudioMissing(
    system: Extract<HelperEvent, { type: "meeting.started" }>["system"],
  ): AudioLoss["reason"] | null {
    if (system === "denied") return "permission";
    if (system === "unavailable" && deps.systemAudioSupported()) return "device";
    return null;
  }

  async function dictated() {
    const meeting = store.state().meetings.find(({ status }) => status.kind === "recording");
    if (meeting) await mark(meeting, "dictated");
  }

  async function audioLength(id: MeetingId): Promise<number | null> {
    const sizes = await Promise.all(
      PCM_FILES.map((name) =>
        stat(NodePath.join(folder(id), name)).then(
          ({ size }) => size,
          () => null,
        ),
      ),
    );
    const found = sizes.filter((size) => size !== null);
    return found.length === 0 ? null : Math.max(...found) / PCM_BYTES_PER_MS;
  }

  /** Whether any audio file is on disk. An empty file counts: a start that never recorded leaves one. */
  async function hasAudioFiles(id: MeetingId): Promise<boolean> {
    const names = new Set(await readdir(folder(id)).catch(() => []));
    return AUDIO_FILES.some((name) => names.has(name));
  }

  /** A notice does not outlive the app, so each launch raises it again. */
  function raiseFinalPassNotices(meetings: readonly Meeting[]) {
    for (const meeting of meetings) {
      const reason = meeting.finalPassFailed;
      if (reason && meeting.audio.kind === "present") {
        deps.onNotice(meeting.id, { kind: "finalPassFailed", reason });
      }
    }
  }

  async function audioBase(meeting: Meeting): Promise<number> {
    if ((await audioLength(meeting.id)) === null) {
      return Math.max(recordedMs(meeting, now()), reach(await store.transcript(meeting.id)));
    }
    const saved = await readFile(NodePath.join(folder(meeting.id), "audio.json"), "utf8").then(
      (text) => (JSON.parse(text) as { baseMs?: unknown }).baseMs,
      () => 0,
    );
    return typeof saved === "number" && Number.isFinite(saved) && saved >= 0 ? saved : 0;
  }

  async function audioNow(meeting: Meeting): Promise<number> {
    const length = await audioLength(meeting.id);
    return (await audioBase(meeting)) + (length ?? 0);
  }

  async function cursor(id: MeetingId): Promise<MeetingCursor> {
    const reach: MeetingCursor = { mic: 0, system: 0 };
    for (const entry of await store.transcript(id)) {
      if (entry.kind !== "segment") continue;
      const source: MeetingSource = entry.source;
      reach[source] = Math.max(reach[source], entry.endMs);
    }
    return reach;
  }

  /** Every removal ends before a failure is reported, so a retry starts from what is left. */
  async function deleteAudio(id: MeetingId) {
    const removals = await Promise.allSettled(
      AUDIO_FILES.map((name) => rm(NodePath.join(folder(id), name), { force: true })),
    );
    for (const removal of removals) if (removal.status === "rejected") throw removal.reason;
  }

  /**
   * A resume of a finished meeting whose delete is still owed finishes the delete first, so the
   * new leg starts new files and a relaunch never transcribes the old audio with it.
   */
  async function finishDelete(id: MeetingId): Promise<boolean> {
    await lanes.get(id);
    if (store.get(id)?.audio.kind !== "deleting") return true;
    await dispatch(id, { type: "deleteAudio" });
    await lanes.get(id);
    return store.get(id)?.audio.kind !== "deleting";
  }

  function arm(id: MeetingId, watch: Watch) {
    unwatch(id);
    const watchdog: Watchdog = { watch, timer: null };
    watchdogs.set(id, watchdog);
    if (watch === "start" || recognizing) count(id, watchdog);
  }

  function count(id: MeetingId, watchdog: Watchdog) {
    clearTimeout(watchdog.timer ?? undefined);
    watchdog.timer = setTimeout(() => {
      watchdogs.delete(id);
      background("watchdog", dispatch(id, { type: "stalled", watch: watchdog.watch }));
    }, WATCH_MS[watchdog.watch]);
  }

  function progress(id: MeetingId) {
    const watchdog = watchdogs.get(id);
    if (watchdog?.timer) count(id, watchdog);
  }

  function setRecognizing(next: boolean) {
    recognizing = next;
    for (const [id, watchdog] of watchdogs) {
      if (watchdog.watch === "start") continue;
      if (next && watchdog.timer === null) count(id, watchdog);
      if (!next && watchdog.timer) {
        clearTimeout(watchdog.timer);
        watchdog.timer = null;
      }
    }
  }

  function unwatch(id: MeetingId) {
    clearTimeout(watchdogs.get(id)?.timer ?? undefined);
    watchdogs.delete(id);
  }

  function clearTimers(id: MeetingId) {
    for (const timer of timers.get(id)?.values() ?? []) clearTimeout(timer);
    timers.delete(id);
  }

  function armSilence(id: MeetingId) {
    clearTimeout(silence.get(id));
    silence.set(
      id,
      setTimeout(() => {
        const meeting = store.get(id);
        if (meeting?.status.kind !== "recording") return;
        armSilence(id);
        background("silence", dispatch(id, { type: "silence", leg: meeting.spans.length }));
      }, SILENCE_PROMPT_MS),
    );
  }

  function heard(id: MeetingId) {
    const legTimers = timers.get(id);
    clearTimeout(legTimers?.get("silenceStop"));
    legTimers?.delete("silenceStop");
    armSilence(id);
  }

  function clearSilence(id: MeetingId) {
    clearTimeout(silence.get(id));
    silence.delete(id);
  }

  async function command(id: MeetingId, event: MeetingEvent): Promise<MeetingCommandResult> {
    if (!store.get(id)) return { kind: "refused", message: uiText("meetingGone") };
    if (event.type === "resume") {
      const other = store.state().meetings.find((meeting) => meeting.id !== id && isLive(meeting));
      if (other) return { kind: "refused", message: uiText("meetingStopOtherFirst") };
    }
    if (event.type === "resume" && !(await finishDelete(id))) {
      const message = uiText("meetingOldAudioClearFailed");
      return { kind: "refused", message };
    }
    const applied = await dispatch(id, event);
    const failure = applied === "failed" ? FAILURES[event.type] : undefined;
    if (failure) return { kind: "refused", message: uiText(failure) };
    if (applied !== "unchanged") return { kind: "ok", id };
    return { kind: "refused", message: uiText(REFUSALS[event.type] ?? "meetingCannotNow") };
  }

  async function start(): Promise<MeetingCommandResult> {
    await store.loaded();
    const { meetings } = store.state();
    if (meetings.some(isLive)) {
      return { kind: "refused", message: uiText("meetingAlreadyLive") };
    }
    for (const meeting of meetings) {
      if (meeting.status.kind === "confirmingShort") await dispatch(meeting.id, { type: "keep" });
    }
    const id = randomUUID() as MeetingId;
    await dispatch(id, { type: "start", id });
    await lanes.get(id);
    return store.get(id)
      ? { kind: "ok", id }
      : { kind: "refused", message: uiText("meetingDidNotStart") };
  }

  return {
    start: () => oneAtATime(start),
    toggle: () =>
      oneAtATime(async () => {
        await store.loaded();
        const next = meetingToggle(store.state().meetings);
        switch (next.kind) {
          case "start":
            return start();
          case "stop":
            return command(next.id, { type: "stop" });
          case "wait":
            return { kind: "refused", message: uiText("meetingStillStarting") };
        }
      }),
    pause: (id) => command(id, { type: "pause" }),
    resume: (id) => oneAtATime(() => command(id, { type: "resume" })),
    stop: (id) => command(id, { type: "stop" }),
    keep: (id) => command(id, { type: "keep" }),
    discard: (id) => command(id, { type: "discard" }),
    generateSummary: (id) => command(id, { type: "generateSummary" }),
    retryFinalPass: (id) => command(id, { type: "retryFinalPass" }),
    deleteAudio: (id) => command(id, { type: "deleteAudio" }),
    keepRecording(id) {
      if (silence.has(id)) heard(id);
    },
    async remove(id) {
      const applied = await dispatch(id, { type: "delete" });
      if (applied === "failed") throw new Error("The meeting was not deleted.");
    },
    onHelperEvent(event) {
      switch (event.type) {
        case "ready":
          for (const meeting of store.state().meetings) {
            const { kind } = meeting.status;
            if (kind === "finishing" || kind === "transcribing")
              background("helper ready", dispatch(meeting.id, { type: "helperReady" }));
          }
          return;
        case "asr.status":
          setRecognizing(event.state !== "loading" && event.state !== "downloading");
          return;
        case "capture.started":
          background("dictated marker", dictated());
          return;
        case "meeting.lost": {
          const id = event.id as MeetingId;
          const meeting = store.get(id);
          if (!meeting || !answersLastStart(event)) return;
          const loss = { source: event.source, reason: event.reason };
          log(`meetings: ${id} lost ${loss.source} audio (${loss.reason})`);
          answered(event, { type: "captureLost", leg: meeting.spans.length, loss });
          return;
        }
        case "meeting.started": {
          const id = event.id as MeetingId;
          const meeting = store.get(id);
          if (meeting && !answersLastStart(event)) return;
          starts.delete(id);
          if (!meeting) {
            deps.send({ type: "meeting.cancel", id });
            removeFolderOfDeleted(id);
            return;
          }
          legStart.set(id, event.atMs);
          heardWhole.delete(id);
          const leg = meeting.spans.length;
          answered(event, { type: "captureStarted", leg });
          const reason = systemAudioMissing(event.system);
          if (reason !== null) answered(event, { type: "systemAudioMissing", leg, reason });
          return;
        }
        case "meeting.failed": {
          const id = event.id as MeetingId;
          const meeting = store.get(id);
          if (meeting && !answersLastStart(event)) return;
          starts.delete(id);
          if (!meeting) {
            removeFolderOfDeleted(id);
            return;
          }
          log(`meetings: ${id} capture failed (${event.message})`);
          const message = uiText("meetingStartFailed");
          answered(event, { type: "captureFailed", leg: meeting.spans.length, message });
          return;
        }
        case "meeting.segment": {
          const id = event.id as MeetingId;
          const saved = segment(event);
          background("saving a segment", saved);
          const before = linesSaved.get(id) ?? true;
          linesSaved.set(
            id,
            saved.then(
              async () => await before,
              () => false,
            ),
          );
          return;
        }
        case "meeting.drained": {
          const id = event.id as MeetingId;
          if (!store.get(id)) return;
          const leg = legStart.get(id);
          const drained = async () => {
            const saved = await (linesSaved.get(id) ?? true);
            if (event.failure === null && saved) {
              const meeting = store.get(id);
              if (meeting && !isCapturing(meeting) && legStart.get(id) === leg) heardWhole.add(id);
              return dispatch(id, { type: "drained", words: words(await store.transcript(id)) });
            }
            heardWhole.delete(id);
            const why = event.failure ?? "lines were not saved";
            log(`meetings: ${id} live transcript stalled (${why})`);
            return dispatch(id, { type: "stalled", watch: "drain" });
          };
          background("drain", drained());
          return;
        }
        case "meeting.partial": {
          const id = event.id as MeetingId;
          const meeting = store.get(id);
          if (meeting && takesLiveLines(meeting))
            deps.onPartial?.({ id, source: event.source, text: event.text });
          return;
        }
        case "meeting.finalized":
        case "meeting.finalizeFailed": {
          for (const [id, watchdog] of watchdogs) if (watchdog.watch === "finalPass") progress(id);
          const id = event.id as MeetingId;
          if (event.type === "meeting.finalizeFailed") {
            log(`meetings: ${id} final pass failed: ${event.reason} (${event.message})`);
            const reason = event.reason === "speakerModels" ? "speakerModels" : "other";
            background("final pass", dispatch(id, { type: "finalizeFailed", reason }));
          } else {
            const { segments, speakers } = event;
            const arrived = { type: "finalPass", segments, speakers } as const;
            background("final pass", dispatch(id, arrived));
          }
          return;
        }
        case "calendar.attendees": {
          const { attendees } = event;
          if (attendees === null) return;
          const id = event.id as MeetingId;
          background(
            "attendees",
            store.update(id, (meeting) => ({ ...meeting, attendees })),
          );
          return;
        }
        default:
          return;
      }
    },
    helperExited() {
      starts.clear();
      setRecognizing(false);
      for (const id of watchdogs.keys()) unwatch(id);
      for (const meeting of store.state().meetings) {
        background("helper exit", dispatch(meeting.id, { type: "helperExited" }));
      }
    },
    recover: () =>
      oneAtATime(async () => {
        await store.loaded();
        raiseFinalPassNotices(store.state().meetings);
        for (const { meeting, lastWriteAt } of await store.unfinished()) {
          const hasAudio = ((await audioLength(meeting.id)) ?? 0) > 0;
          await dispatch(meeting.id, { type: "recover", lastAudioAt: lastWriteAt, hasAudio });
        }
        for (const { id, audio } of store.state().meetings) {
          if (audio.kind === "deleting" || (audio.kind === "gone" && (await hasAudioFiles(id)))) {
            await dispatch(id, { type: "audioFound" });
          }
        }
      }),
    async settled() {
      while (lanes.size > 0 || inflight.size > 0) {
        await Promise.all([...lanes.values(), ...inflight]);
      }
    },
    dispose() {
      for (const work of summaries.values()) work.abort(new Error("Voice is closing"));
    },
  };
}

const reach = (transcript: readonly TranscriptEntry[]) =>
  Math.max(0, ...transcript.map((entry) => (entry.kind === "segment" ? entry.endMs : entry.atMs)));

const words = (transcript: readonly TranscriptEntry[]) =>
  transcript.reduce(
    (count, entry) =>
      entry.kind === "segment" ? count + entry.text.split(/\s+/).filter(Boolean).length : count,
    0,
  );
