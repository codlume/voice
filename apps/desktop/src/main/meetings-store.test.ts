import { existsSync } from "node:fs";
import { appendFile, chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as NodePath from "node:path";

import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";

import {
  applyMeetingsChange,
  renameSpeaker,
  type Meeting,
  type MeetingId,
  type MeetingsChange,
  type MeetingsState,
  type PersonId,
  type Segment,
  type Speaker,
  type SpeakerId,
  type Summary,
  type TranscriptEntry,
} from "../shared/meetings.ts";
import { createMeetingsStore, type MeetingsStore } from "./meetings-store.ts";
import { fixtureText } from "../shared/testing/ui-text.ts";
import { setUiLocale } from "./ui-text.ts";

const DAY = 86_400_000;
const START = Date.UTC(2026, 9, 31, 9, 0);
const ids = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
] as MeetingId[];
const [A, B, C] = ids as [MeetingId, MeetingId, MeetingId];

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(NodePath.join(tmpdir(), "voice-meetings-"));
});

afterEach(async () => {
  setUiLocale("en");
  await rm(dir, { recursive: true, force: true });
});

const seed = (store: MeetingsStore, saved: Meeting) =>
  store.upsert(saved.id, () => ({ meeting: saved, mustPersist: false }));

function meeting(id: MeetingId, overrides: Partial<Meeting> = {}): Meeting {
  return {
    id,
    title: "Weekly sync",
    createdAt: START,
    spans: [{ startedAt: START, endedAt: START + 30 * 60_000 }],
    status: { kind: "ready" },
    folderIds: [],
    notes: "",
    summary: { kind: "none" },
    speakers: [],
    attendees: null,
    finalPassFailed: null,
    audio: { kind: "gone" },
    transcriptRevision: 0,
    ...overrides,
  };
}

const segment = (id: string, text: string, startMs = 0): Segment => ({
  kind: "segment",
  id,
  source: "mic",
  startMs,
  endMs: startMs + 1000,
  text,
});

function harness(options: { now?: number } = {}) {
  const clock = { now: options.now ?? START };
  const logs: string[] = [];
  let hub: MeetingsState | null = null;
  const changes: MeetingsChange[] = [];
  const store = createMeetingsStore({
    dir,
    log: (message) => logs.push(message),
    now: () => clock.now,
    onChange: (change) => {
      changes.push(change);
      hub = applyMeetingsChange(hub, change);
    },
  });
  const loaded = store.loaded().then(() => {
    hub = store.state();
  });
  return { store, clock, logs, changes, loaded, hub: () => hub };
}

async function relaunch(options: { now?: number } = {}) {
  const next = harness(options);
  await next.loaded;
  await next.store.settled();
  return next;
}

const rule = (text: string) => ({ kind: "titleContains", text }) as const;
const meetingDir = (id: MeetingId) => NodePath.join(dir, id);
const mode = async (file: string) => (await stat(file)).mode & 0o777;

const snippet = (before: string, match: string, after: string) => ({ before, match, after });

/** Writes a meeting as builds before the `audio` field saved it. */
async function legacy(
  id: MeetingId,
  overrides: Partial<Meeting>,
  audio: string[],
  lines: Segment[],
) {
  const { audio: _audio, ...saved } = meeting(id, overrides);
  await mkdir(meetingDir(id), { recursive: true });
  await writeFile(
    NodePath.join(meetingDir(id), "meeting.json"),
    JSON.stringify({ version: 1, meeting: saved }),
  );
  for (const name of audio)
    await writeFile(NodePath.join(meetingDir(id), name), Buffer.alloc(3200));
  for (const line of lines)
    await appendFile(
      NodePath.join(meetingDir(id), "transcript.ndjson"),
      `${JSON.stringify(line)}\n`,
    );
}

describe("meetings store", () => {
  test("a meeting and its transcript survive a relaunch", async () => {
    const first = harness();
    await first.loaded;
    const saved = meeting(A, { notes: "Ask about the budget" });
    await seed(first.store, saved);
    await first.store.append(A, [segment("s1", "Hello"), segment("s2", "Budget is fine", 1000)]);
    await first.store.append(A, [{ kind: "marker", marker: "paused", atMs: 2000 }]);

    const second = await relaunch();
    expect(second.store.state().meetings).toEqual([saved]);
    expect(await second.store.transcript(A)).toEqual([
      segment("s1", "Hello"),
      segment("s2", "Budget is fine", 1000),
      { kind: "marker", marker: "paused", atMs: 2000 },
    ]);
  });

  test("a renamed speaker and the segments that name it survive a relaunch", async () => {
    const first = harness();
    await first.loaded;
    const s1 = "s1" as SpeakerId;
    await seed(
      first.store,
      meeting(A, { speakers: [{ id: s1, label: "Speaker 1", naming: { kind: "unnamed" } }] }),
    );
    const said: Segment = { ...segment("x", "Hi"), source: "system", speakerId: s1 };
    await first.store.append(A, [said]);
    await first.store.update(A, (saved) => renameSpeaker(saved, s1, "  Ania "));

    const second = await relaunch();
    expect(second.store.get(A)?.speakers).toEqual([
      { id: s1, label: "Speaker 1", naming: { kind: "confirmed", name: "Ania", personId: null } },
    ]);
    expect(await second.store.transcript(A)).toEqual([said]);
  });

  test("files are owner-only and the hub hears each change as a patch", async () => {
    const { store, loaded, changes, hub } = harness();
    await loaded;
    await seed(store, meeting(A));
    await store.append(A, [segment("s1", "Hello")]);
    expect(await mode(meetingDir(A))).toBe(0o700);
    expect(await mode(NodePath.join(meetingDir(A), "meeting.json"))).toBe(0o600);
    expect(await mode(NodePath.join(meetingDir(A), "transcript.ndjson"))).toBe(0o600);
    expect(changes.map((change) => change.kind)).toEqual(["patch"]);
    expect(hub()?.meetings).toEqual([meeting(A)]);
  });

  test("appends grow the file one line per entry, read back in time order", async () => {
    const { store, loaded } = harness();
    await loaded;
    await seed(store, meeting(A));
    const later = { ...segment("s2", "there"), startMs: 2000, endMs: 3000 };
    await store.append(A, [later]);
    await store.append(A, [segment("s1", "Hello")]);
    const file = await readFile(NodePath.join(meetingDir(A), "transcript.ndjson"), "utf8");
    expect(file.trimEnd().split("\n")).toHaveLength(2);
    expect(await store.transcript(A)).toEqual([segment("s1", "Hello"), later]);
  });

  test("a line a crash tore is skipped and the next append does not join it", async () => {
    await mkdir(meetingDir(A), { recursive: true });
    await writeFile(
      NodePath.join(meetingDir(A), "meeting.json"),
      JSON.stringify({ version: 1, meeting: meeting(A) }),
    );
    const file = NodePath.join(meetingDir(A), "transcript.ndjson");
    await writeFile(file, `${JSON.stringify(segment("s1", "Kept"))}\n{"kind":"segm`);
    const { store, loaded } = harness();
    await loaded;
    await store.append(A, [segment("s2", "After the crash", 2000)]);
    expect(await store.transcript(A)).toEqual([
      segment("s1", "Kept"),
      segment("s2", "After the crash", 2000),
    ]);
  });

  test("replacing the transcript swaps in the final pass whole, with its meeting", async () => {
    const { store, loaded, hub } = harness();
    await loaded;
    await seed(store, meeting(A));
    await store.append(A, [segment("live", "helo wrld")]);
    const speakers: Speaker[] = [
      { id: "s1" as SpeakerId, label: "Speaker 1", naming: { kind: "unnamed" } },
    ];
    const seen: TranscriptEntry[][] = [];
    const replaced = await store.replaceTranscript(A, (current, transcript) => {
      seen.push(transcript);
      return { meeting: { ...current, speakers }, transcript: [segment("final", "Hello world")] };
    });
    await store.append(A, [{ kind: "marker", marker: "resumed", atMs: 5000 }]);
    expect(replaced).toBe(true);
    expect(seen).toEqual([[segment("live", "helo wrld")]]);
    expect(await store.transcript(A)).toEqual([
      segment("final", "Hello world"),
      { kind: "marker", marker: "resumed", atMs: 5000 },
    ]);
    expect(hub()?.meetings[0]?.speakers).toEqual(speakers);
    expect((await relaunch()).store.get(A)?.speakers).toEqual(speakers);
    expect(await store.replaceTranscript(B, (m) => ({ meeting: m, transcript: [] }))).toBe(false);
  });

  test("every write to the transcript moves its revision on; only a rewrite publishes it", async () => {
    const { store, loaded, hub } = harness();
    await loaded;
    await seed(store, meeting(A));
    expect(await store.append(A, [segment("s1", "Hello")])).toBe(1);
    expect(await store.append(A, [segment("s2", "again", 2000)])).toBe(2);
    expect(store.get(A)?.transcriptRevision).toBe(2);
    expect(hub()?.meetings[0]?.transcriptRevision).toBe(0);
    await store.replaceTranscript(A, (current) => ({ meeting: current, transcript: [] }));
    expect(hub()?.meetings[0]?.transcriptRevision).toBe(3);
    expect((await relaunch()).store.get(A)?.transcriptRevision).toBe(3);
    expect(await store.append(B, [segment("s1", "Hello")])).toBeNull();
  });

  test("interleaved changes each see the one queued before, so none is lost", async () => {
    const { store, loaded } = harness();
    await loaded;
    await seed(store, meeting(A, { status: { kind: "recording", since: START } }));
    const folder = await store.createFolder({ name: "Work", kind: "manual" });
    const s1 = "s1" as SpeakerId;
    await Promise.all([
      store.setInFolder(A, folder.id, true),
      store.update(A, (m) => ({ ...m, notes: "ship it" })),
      store.upsert(A, (m) => ({
        meeting: m && { ...m, status: { kind: "paused" } },
        mustPersist: false,
      })),
      store.update(A, (m) => ({ ...m, title: "Roadmap" })),
      store.upsert(A, (m) => ({
        meeting: m && {
          ...m,
          speakers: [{ id: s1, label: "Speaker 1", naming: { kind: "unnamed" } }],
        },
        mustPersist: false,
      })),
      store.update(A, (m) => renameSpeaker(m, s1, "Ania")),
    ]);
    const expected = {
      status: { kind: "paused" },
      folderIds: [folder.id],
      notes: "ship it",
      title: "Roadmap",
      speakers: [
        { id: s1, label: "Speaker 1", naming: { kind: "confirmed", name: "Ania", personId: null } },
      ],
    };
    expect(store.get(A)).toMatchObject(expected);
    expect((await relaunch()).store.get(A)).toMatchObject(expected);
  });

  test("deleting a meeting removes its folder, audio included, and late writes do not bring it back", async () => {
    const { store, loaded, hub } = harness();
    await loaded;
    await seed(store, meeting(A));
    await writeFile(NodePath.join(meetingDir(A), "mic.pcm"), "audio");
    await store.remove(A);
    await store.settled();
    expect(existsSync(meetingDir(A))).toBe(false);
    await store.append(A, [segment("s1", "late")]);
    await seed(store, meeting(A));
    expect(existsSync(meetingDir(A))).toBe(false);
    expect(hub()?.meetings).toEqual([]);
  });

  test("a delete that fails part way still deletes the meeting, and the next launch removes the rest", async () => {
    const { store, loaded, hub } = harness();
    await loaded;
    await seed(store, meeting(A, { status: { kind: "recording", since: START }, spans: [] }));
    const locked = NodePath.join(meetingDir(A), "audio");
    await mkdir(locked);
    await writeFile(NodePath.join(locked, "mic.pcm"), "audio");
    await chmod(locked, 0o500);
    try {
      await store.remove(A);
      await store.settled();
    } finally {
      await chmod(locked, 0o700);
    }
    expect(store.get(A)).toBeNull();
    expect(hub()?.meetings).toEqual([]);
    await store.append(A, [segment("s1", "late")]);

    const second = await relaunch();
    expect(second.store.get(A)).toBeNull();
    expect(existsSync(meetingDir(A))).toBe(false);
  });

  test("a meeting whose delete cannot begin stays listed and keeps taking edits", async () => {
    const { store, loaded } = harness();
    await loaded;
    await seed(store, meeting(A));
    await chmod(meetingDir(A), 0o500);
    try {
      await expect(store.remove(A)).rejects.toThrow();
    } finally {
      await chmod(meetingDir(A), 0o700);
    }
    expect(store.get(A)).not.toBeNull();

    await store.upsert(A, (saved) => ({
      meeting: saved && { ...saved, notes: "typed after the failed delete" },
      mustPersist: false,
    }));
    expect(store.get(A)?.notes).toBe("typed after the failed delete");
    expect(await store.append(A, [segment("s1", "still recording")])).not.toBeNull();
  });

  test("the recovery scan returns meetings a crash left mid-lifecycle, with their newest write", async () => {
    const first = harness();
    await first.loaded;
    await seed(first.store, meeting(A, { status: { kind: "recording", since: START }, spans: [] }));
    await seed(first.store, meeting(B, { status: { kind: "paused" } }));
    await seed(first.store, meeting(C));
    const audio = NodePath.join(meetingDir(A), "mic.pcm");
    await writeFile(audio, "audio");
    const audioAt = (await stat(audio)).mtimeMs;

    const second = await relaunch();
    const found = await second.store.unfinished();
    expect(found.map(({ meeting: { id } }) => id).toSorted()).toEqual([A, B]);
    expect(found.find(({ meeting: { id } }) => id === A)?.lastWriteAt).toBeGreaterThanOrEqual(
      audioAt,
    );
  });

  test("retention deletes ready meetings past their window, and only those", async () => {
    const first = harness();
    await first.loaded;
    await seed(first.store, meeting(A));
    await seed(first.store, meeting(B, { status: { kind: "transcribing", step: "finalizing" } }));
    await seed(
      first.store,
      meeting(C, {
        createdAt: START + 20 * DAY,
        spans: [{ startedAt: START + 20 * DAY, endedAt: START + 20 * DAY + 1 }],
      }),
    );
    await first.store.updateSettings({ retention: "week" });
    expect(
      first.store
        .state()
        .meetings.map(({ id }) => id)
        .toSorted(),
    ).toEqual([A, B, C]);

    const later = await relaunch({ now: START + 8 * DAY });
    expect(
      later.store
        .state()
        .meetings.map(({ id }) => id)
        .toSorted(),
    ).toEqual([B, C]);
    expect(existsSync(meetingDir(A))).toBe(false);
    expect(later.logs).toContain("meetings: deleted 1 past the week retention");

    await later.store.updateSettings({ retention: "forever" });
    later.clock.now = START + 400 * DAY;
    await later.store.expire();
    expect(later.store.state().meetings).toHaveLength(2);
  });

  test("a meeting a crash left unfinished is not deleted in the launch that finishes it", async () => {
    const first = harness();
    await first.loaded;
    await seed(first.store, meeting(A, { status: { kind: "paused" } }));
    await first.store.updateSettings({ retention: "day" });

    const later = await relaunch({ now: START + 30 * DAY });
    await later.store.upsert(A, (found) => ({
      meeting: found && { ...found, status: { kind: "ready" } },
      mustPersist: false,
    }));
    await later.store.expire();
    expect(later.store.get(A)?.status.kind).toBe("ready");

    const next = await relaunch({ now: START + 30 * DAY });
    expect(next.store.get(A)).toBeNull();
  });

  test("forever is the default and keeps old meetings", async () => {
    const first = harness();
    await first.loaded;
    await seed(first.store, meeting(A));
    const later = await relaunch({ now: START + 3000 * DAY });
    expect(later.store.state().settings.retention).toBe("forever");
    expect(later.store.state().meetings).toHaveLength(1);
  });

  test("search finds titles, summaries, notes and full transcripts, ignoring case", async () => {
    const { store, loaded } = harness();
    await loaded;
    await seed(store, meeting(A, { title: "Roadmap review" }));
    await seed(
      store,
      meeting(B, {
        createdAt: START + 1,
        title: null,
        notes: "Remember the hiring plan",
        summary: {
          kind: "ready",
          summary: {
            markdown: "We chose Postgres with {{speaker:you}}.",
            coversUntilMs: 1,
          },
        },
      }),
    );
    await seed(store, meeting(C, { createdAt: START + 2, title: null }));
    await store.append(C, [segment("s1", "The quarterly ROADMAP slipped by a week")]);

    expect(await store.search("roadmap")).toEqual([
      {
        id: C,
        field: "transcript",
        snippet: snippet("You: The quarterly ", "ROADMAP", " slipped by a week"),
      },
      { id: A, field: "title", snippet: snippet("", "Roadmap", " review") },
    ]);
    expect(await store.search("postgres with you")).toEqual([
      { id: B, field: "summary", snippet: snippet("We chose ", "Postgres with You", ".") },
    ]);
    expect(await store.search("speaker:")).toEqual([]);
    expect((await store.search("hiring")).map(({ field }) => field)).toEqual(["notes"]);
    expect(await store.search("   ")).toEqual([]);
  });

  test("search sees lines, rewrites and speaker names that changed since the last search", async () => {
    const { store, loaded } = harness();
    await loaded;
    const s1 = "s1" as SpeakerId;
    await seed(
      store,
      meeting(A, { speakers: [{ id: s1, label: "Speaker 1", naming: { kind: "unnamed" } }] }),
    );
    const said = (id: string, text: string): Segment => ({
      ...segment(id, text),
      source: "system",
      speakerId: s1,
    });
    await store.append(A, [said("l1", "The budget is approved")]);
    expect(await store.search("hiring")).toEqual([]);

    await store.append(A, [said("l2", "Next we discuss hiring")]);
    expect((await store.search("hiring")).map(({ id }) => id)).toEqual([A]);

    await store.update(A, (current) => renameSpeaker(current, s1, "Ada"));
    expect((await store.search("ada: next")).map(({ id }) => id)).toEqual([A]);

    await store.replaceTranscript(A, (current) => ({
      meeting: current,
      transcript: [said("l3", "Only the roadmap")],
    }));
    expect(await store.search("hiring")).toEqual([]);
    expect((await store.search("roadmap")).map(({ id }) => id)).toEqual([A]);
  });

  test("search reads speaker names in the current UI language", async () => {
    const { store, loaded } = harness();
    await loaded;
    const s2 = "s2" as SpeakerId;
    await seed(
      store,
      meeting(A, {
        speakers: [{ id: s2, label: "Speaker 2", naming: { kind: "unnamed" } }],
        summary: {
          kind: "ready",
          summary: { markdown: "{{speaker:you}} owns the budget.", coversUntilMs: 1 },
        },
      }),
    );
    await store.append(A, [
      { ...segment("l1", "The budget is approved"), source: "system", speakerId: s2 },
    ]);
    expect((await store.search("speaker 2: the budget")).map(({ id }) => id)).toEqual([A]);
    expect(await store.search("mówca 2")).toEqual([]);

    setUiLocale("pl");

    expect(await store.search("mówca 2: the budget")).toEqual([
      { id: A, field: "transcript", snippet: snippet("", "Mówca 2: The budget", " is approved") },
    ]);
    expect(await store.search("speaker 2")).toEqual([]);
    expect(await store.search("ty owns")).toEqual([
      { id: A, field: "summary", snippet: snippet("", "Ty owns", " the budget.") },
    ]);
  });

  test("deleting a folder takes its meetings out of it and keeps them", async () => {
    const first = harness();
    await first.loaded;
    await seed(first.store, meeting(A));
    const folder = await first.store.createFolder({ name: " Clients ", kind: "manual" });
    expect(folder.name).toBe("Clients");
    await first.store.setInFolder(A, folder.id, true);
    expect(first.store.get(A)?.folderIds).toEqual([folder.id]);

    await first.store.removeFolder(folder.id);
    const second = await relaunch();
    expect(second.store.state().folders).toEqual([]);
    expect(second.store.get(A)?.folderIds).toEqual([]);
  });

  test("auto folders keep their rule across a relaunch", async () => {
    const first = harness();
    await first.loaded;
    const folder = await first.store.createFolder({
      name: "1:1s",
      kind: "auto",
      rule: { kind: "titleContains", text: "1:1" },
    });
    const second = await relaunch();
    expect(second.store.state().folders).toEqual([folder]);
  });

  test("a new or edited automatic folder files the existing meetings its rule matches", async () => {
    const first = harness();
    await first.loaded;
    await seed(first.store, meeting(A, { title: "Ana 1:1" }));
    await seed(first.store, meeting(B, { title: "Weekly sync" }));
    await seed(first.store, meeting(C, { title: null }));
    const folder = await first.store.createFolder({
      name: "1:1s",
      kind: "auto",
      rule: rule("1:1"),
    });
    expect(ids.map((id) => first.store.get(id)?.folderIds)).toEqual([[folder.id], [], []]);

    await first.store.setInFolder(C, folder.id, true);
    await first.store.updateFolder(folder.id, { name: "Syncs", kind: "auto", rule: rule("Sync") });
    expect(ids.map((id) => first.store.get(id)?.folderIds)).toEqual([[], [folder.id], [folder.id]]);

    const before = first.changes.length;
    await first.store.updateFolder(folder.id, { name: "Syncs", kind: "auto", rule: rule("Sync") });
    const repeat = first.changes.slice(before);
    expect(repeat.map((change) => change.kind === "patch" && change.upsert.length)).toEqual([0]);

    const second = await relaunch();
    expect(ids.map((id) => second.store.get(id)?.folderIds)).toEqual([
      [],
      [folder.id],
      [folder.id],
    ]);
    expect(second.hub()?.folders).toEqual([{ ...folder, name: "Syncs", rule: rule("Sync") }]);
  });

  test("a folder turned manual keeps its meetings and drops its rule", async () => {
    const first = harness();
    await first.loaded;
    await seed(first.store, meeting(A, { title: "Ana 1:1" }));
    const folder = await first.store.createFolder({
      name: "1:1s",
      kind: "auto",
      rule: { kind: "titleContains", text: "1:1" },
    });
    await first.store.updateFolder(folder.id, { name: "1:1s", kind: "manual" });
    expect(first.store.get(A)?.folderIds).toEqual([folder.id]);
    expect(first.store.state().folders).toEqual([
      { id: folder.id, name: "1:1s", kind: "manual", createdAt: folder.createdAt },
    ]);
  });

  test("turning automatic folders on files existing meetings; off files nothing", async () => {
    const first = harness();
    await first.loaded;
    await first.store.updateSettings({ autoFolders: false });
    await seed(first.store, meeting(A, { title: "Ana 1:1" }));
    const folder = await first.store.createFolder({
      name: "1:1s",
      kind: "auto",
      rule: { kind: "titleContains", text: "1:1" },
    });
    expect(first.store.get(A)?.folderIds).toEqual([]);

    await first.store.updateSettings({ autoFolders: true });
    expect(first.store.get(A)?.folderIds).toEqual([folder.id]);
    expect(first.hub()?.meetings.find(({ id }) => id === A)?.folderIds).toEqual([folder.id]);

    await first.store.setInFolder(A, folder.id, false);
    await first.store.updateSettings({ autoFolders: true });
    expect(first.store.get(A)?.folderIds).toEqual([]);
    await first.store.updateSettings({ autoFolders: false });
    const second = await relaunch();
    expect(second.store.get(A)?.folderIds).toEqual([]);
  });

  test("a meeting retention cannot delete leaves the store working and the meeting listed", async () => {
    const first = harness();
    await first.loaded;
    await seed(first.store, meeting(A));
    await first.store.updateSettings({ retention: "week" });
    await chmod(meetingDir(A), 0o500);
    try {
      const later = await relaunch({ now: START + 8 * DAY });
      expect(later.store.state().meetings.map(({ id }) => id)).toEqual([A]);
      expect(later.logs.some((line) => line.startsWith(`meetings: could not delete ${A}`))).toBe(
        true,
      );
      await later.store.updateSettings({ retention: "forever" });
      expect(later.store.state().settings.retention).toBe("forever");
    } finally {
      await chmod(meetingDir(A), 0o700);
    }
  });

  test("a write that fails keeps an existing meeting moving in memory, and disk catches up later", async () => {
    const { store, loaded, logs, hub } = harness();
    await loaded;
    await seed(store, meeting(A, { status: { kind: "recording", since: START } }));
    const file = NodePath.join(meetingDir(A), "meeting.json");
    const onDisk = async () =>
      (JSON.parse(await readFile(file, "utf8")) as { meeting: Meeting }).meeting;
    const paused = meeting(A, { status: { kind: "paused" } });
    await chmod(meetingDir(A), 0o500);
    try {
      await store.upsert(A, () => ({ meeting: paused, mustPersist: false }));
      expect(store.get(A)).toEqual(paused);
      expect(hub()?.meetings).toEqual([paused]);
      expect(logs).toContainEqual(expect.stringContaining(`meetings: ${A} could not be written`));
      expect((await onDisk()).status).toEqual({ kind: "recording", since: START });

      const released = meeting(A, { status: { kind: "ready" } });
      await expect(
        store.upsert(A, () => ({ meeting: released, mustPersist: true })),
      ).rejects.toThrow();
      expect(store.get(A)).toEqual(paused);
    } finally {
      await chmod(meetingDir(A), 0o700);
    }
    await store.update(A, (saved) => ({ ...saved, notes: "Budget" }));
    expect(await onDisk()).toEqual({ ...paused, notes: "Budget" });
    const second = await relaunch();
    expect(second.store.get(A)).toEqual({ ...paused, notes: "Budget" });
  });

  test("a new meeting whose first write fails does not exist", async () => {
    const { store, loaded, hub } = harness();
    await loaded;
    await chmod(dir, 0o500);
    try {
      await expect(
        store.upsert(B, () => ({ meeting: meeting(B), mustPersist: false })),
      ).rejects.toThrow();
      expect(store.get(B)).toBeNull();
      expect(hub()?.meetings).toEqual([]);
    } finally {
      await chmod(dir, 0o700);
    }
  });

  test("an unreadable meeting is left alone and never overwritten or expired", async () => {
    await mkdir(meetingDir(A), { recursive: true });
    const file = NodePath.join(meetingDir(A), "meeting.json");
    await writeFile(file, "{ not json");
    const { store, loaded, logs } = harness({ now: START + 3000 * DAY });
    await loaded;
    await store.updateSettings({ retention: "day" });
    expect(store.state().meetings).toEqual([]);
    expect(await readFile(file, "utf8")).toBe("{ not json");
    expect(logs.some((line) => line.includes(A))).toBe(true);
  });

  test("an unreadable folders file is left alone and folder changes are refused", async () => {
    await mkdir(dir, { recursive: true });
    await writeFile(NodePath.join(dir, "folders.json"), JSON.stringify({ version: 99 }));
    const { store, loaded } = harness();
    await loaded;
    await expect(store.createFolder({ name: "New", kind: "manual" })).rejects.toThrow();
    expect(JSON.parse(await readFile(NodePath.join(dir, "folders.json"), "utf8"))).toEqual({
      version: 99,
    });
  });

  test("a meeting saved before audio was a field reads it once from its status and files", async () => {
    const said = segment("m", "Hello");
    const heard: Segment = { ...segment("s", "Hi there", 2000), source: "system", speakerId: null };
    await legacy(A, { status: { kind: "paused" } }, ["mic.pcm", "system.pcm"], [said]);
    await legacy(B, { finalPassFailed: "other" }, ["mic.pcm"], [said]);
    await legacy(C, { finalPassFailed: "other" }, ["mic.pcm"], [said, heard]);
    const D = "44444444-4444-4444-8444-444444444444" as MeetingId;
    await legacy(D, {}, ["mic.pcm", "system.pcm"], [said, heard]);

    const { store } = await relaunch();
    expect(store.get(A)).toMatchObject({ audio: { kind: "present" } });
    expect(store.get(B)).toMatchObject({ audio: { kind: "present" }, finalPassFailed: "other" });
    expect(store.get(C)).toMatchObject({ audio: { kind: "deleting" }, finalPassFailed: null });
    expect(store.get(D)).toMatchObject({ audio: { kind: "deleting" }, finalPassFailed: null });
  });

  test("ignores directories and lines that are not meetings", async () => {
    await mkdir(NodePath.join(dir, "not-a-meeting"), { recursive: true });
    const { store, loaded } = harness();
    await loaded;
    await seed(store, meeting(A));
    await appendFile(
      NodePath.join(meetingDir(A), "transcript.ndjson"),
      `${JSON.stringify({ kind: "segment", id: "x" })}\n`,
    );
    const entries: TranscriptEntry[] = await store.transcript(A);
    expect(entries).toEqual([]);
    expect(store.state().meetings.map(({ id }) => id)).toEqual([A]);
  });
});

const meetingFile = () => NodePath.join(meetingDir(A), "meeting.json");

async function writeRaw(fields: Record<string, unknown>) {
  const { attendees: _attendees, ...saved } = meeting(A);
  await mkdir(meetingDir(A), { recursive: true });
  await writeFile(meetingFile(), JSON.stringify({ version: 1, meeting: { ...saved, ...fields } }));
}

const speaker = (n: number, fields: Record<string, unknown>) => ({
  id: `s${n}`,
  label: `Speaker ${n}`,
  ...fields,
});

const loadedMeeting = async () => (await relaunch()).store.get(A);

describe("saved speakers and attendees", () => {
  test("a speaker saved with only a name loads as the user's rename, and a null or missing name as unnamed", async () => {
    await writeRaw({
      speakers: [speaker(1, { name: "Anna" }), speaker(2, { name: null }), speaker(3, {})],
    });

    expect((await loadedMeeting())?.speakers).toEqual([
      { id: "s1", label: "Speaker 1", naming: { kind: "confirmed", name: "Anna", personId: null } },
      { id: "s2", label: "Speaker 2", naming: { kind: "unnamed" } },
      { id: "s3", label: "Speaker 3", naming: { kind: "unnamed" } },
    ]);
  });

  test("an old meeting is saved back with naming, and a name older builds can read", async () => {
    await writeRaw({ speakers: [speaker(1, { name: "Anna" })] });
    const { store } = await relaunch();
    await store.update(A, (saved) => ({ ...saved, notes: "follow up" }));
    await store.settled();

    const onDisk = JSON.parse(await readFile(meetingFile(), "utf8"));
    expect(onDisk.meeting.speakers).toEqual([
      {
        id: "s1",
        label: "Speaker 1",
        naming: { kind: "confirmed", name: "Anna", personId: null },
        name: "Anna",
      },
    ]);
    expect(onDisk.meeting.attendees).toBeNull();
  });

  test("every kind of naming survives a save and a relaunch", async () => {
    const speakers: Speaker[] = [
      { id: "s1" as SpeakerId, label: "Speaker 1", naming: { kind: "unnamed" } },
      {
        id: "s2" as SpeakerId,
        label: "Speaker 2",
        naming: {
          kind: "suggested",
          name: "Ola",
          personId: null,
          reasons: [{ kind: "addressed", atMs: 4200 }],
        },
      },
      {
        id: "s3" as SpeakerId,
        label: "Speaker 3",
        naming: {
          kind: "auto",
          name: "Tom",
          personId: "person-tom" as PersonId,
          reasons: [
            { kind: "introduced", atMs: 1000 },
            { kind: "attendee", atMs: null },
          ],
        },
      },
      {
        id: "s4" as SpeakerId,
        label: "Speaker 4",
        naming: { kind: "confirmed", name: "Priya", personId: "person-priya" as PersonId },
      },
    ];
    await writeRaw({ speakers });
    expect((await loadedMeeting())?.speakers).toEqual(speakers);

    const { store } = await relaunch();
    await store.update(A, (saved) => ({ ...saved, notes: "follow up" }));
    await store.settled();
    const onDisk = JSON.parse(await readFile(meetingFile(), "utf8"));
    expect(onDisk.meeting.speakers.map(({ name }: { name: unknown }) => name)).toEqual([
      null,
      null,
      null,
      "Priya",
    ]);
    expect((await loadedMeeting())?.speakers).toEqual(speakers);
  });

  test("a speaker whose naming does not parse is kept unnamed, and bad reasons are dropped", async () => {
    await writeRaw({
      speakers: [
        speaker(1, { naming: { kind: "famous", name: "Ann", personId: null } }),
        speaker(2, { naming: { kind: "confirmed", name: 7, personId: null } }),
        speaker(3, { naming: { kind: "auto", name: "Ann", personId: 3, reasons: [] } }),
        speaker(4, { naming: { kind: "suggested", name: "Ann", personId: null } }),
        speaker(5, { naming: "Ann" }),
        speaker(6, { name: 42 }),
        speaker(7, {
          naming: {
            kind: "suggested",
            name: "Ann",
            personId: null,
            reasons: [
              { kind: "thanked", atMs: 900 },
              { kind: "guessed", atMs: 900 },
              { kind: "voice", atMs: -1 },
              { kind: "voice" },
              "introduced",
            ],
          },
        }),
        { id: "s8", name: "No label" },
      ],
    });

    const unnamed = { naming: { kind: "unnamed" } };
    expect((await loadedMeeting())?.speakers).toEqual([
      speaker(1, unnamed),
      speaker(2, unnamed),
      speaker(3, unnamed),
      speaker(4, unnamed),
      speaker(5, unnamed),
      speaker(6, unnamed),
      {
        id: "s7",
        label: "Speaker 7",
        naming: {
          kind: "suggested",
          name: "Ann",
          personId: null,
          reasons: [{ kind: "thanked", atMs: 900 }],
        },
      },
    ]);
  });

  test("a meeting saved without attendees, or with attendees that are not a list, has none", async () => {
    await writeRaw({});
    expect((await loadedMeeting())?.attendees).toBeNull();

    await writeRaw({ attendees: { name: "Ann" } });
    expect((await loadedMeeting())?.attendees).toBeNull();
  });

  test("attendees survive a save and a relaunch, and entries that do not parse are dropped", async () => {
    await writeRaw({
      attendees: [
        { name: "Ann Lee", email: "ann@example.com" },
        { name: "Tom", email: null },
        { name: "No email field" },
        { name: 5, email: null },
        { email: "nameless@example.com" },
        "Priya",
      ],
    });
    const kept = [
      { name: "Ann Lee", email: "ann@example.com" },
      { name: "Tom", email: null },
    ];
    expect((await loadedMeeting())?.attendees).toEqual(kept);

    const { store } = await relaunch();
    await store.update(A, (saved) => ({ ...saved, notes: "follow up" }));
    await store.settled();
    expect((await loadedMeeting())?.attendees).toEqual(kept);
  });
});

async function writeSummary(id: MeetingId, summary: unknown) {
  const { attendees: _attendees, ...saved } = meeting(id);
  await mkdir(meetingDir(id), { recursive: true });
  await writeFile(
    NodePath.join(meetingDir(id), "meeting.json"),
    JSON.stringify({ version: 1, meeting: { ...saved, summary } }),
  );
}

describe("saved summaries", () => {
  const structured: Summary = {
    version: 2,
    tldr: "{{speaker:s1}} ships the hotfix today.",
    decisions: [{ text: "Ship 4.12.1 today.", startMs: 1000 }],
    actionItems: [
      { owner: "s1", task: "Open the PR.", due: "by 2 pm", startMs: 754_000 },
      { owner: null, task: "Tell support.", due: null, startMs: 0 },
    ],
    openQuestions: [{ text: "Does the export need a migration?", startMs: 2000 }],
    topics: [{ title: "The export bug", startMs: 3000 }],
    partial: true,
    coversUntilMs: 30 * 60_000,
  };

  test("a markdown summary saved by an older build still loads as it was", async () => {
    const old = { markdown: "### Decisions\n- Ship it.", coversUntilMs: 60_000 };
    await writeRaw({ summary: { kind: "ready", summary: old } });

    expect((await loadedMeeting())?.summary).toEqual({ kind: "ready", summary: old });
  });

  test("a structured summary survives a save and a relaunch, ready or kept behind a failure", async () => {
    const first = harness();
    await first.loaded;
    await seed(first.store, meeting(A, { summary: { kind: "ready", summary: structured } }));
    await seed(
      first.store,
      meeting(B, {
        summary: { kind: "failed", message: fixtureText("Timed out"), previous: structured },
      }),
    );

    const { store } = await relaunch();
    expect(store.get(A)?.summary).toEqual({ kind: "ready", summary: structured });
    expect(store.get(B)?.summary).toEqual({
      kind: "failed",
      message: "Timed out",
      previous: structured,
    });
  });

  test.each([
    ["an item without a time", { decisions: [{ text: "Ship it." }] }],
    [
      "an owner that is not text",
      { actionItems: [{ owner: 1, task: "x", due: null, startMs: 0 }] },
    ],
    ["a list that is not a list", { topics: "The export bug" }],
    ["no partial flag", { partial: undefined }],
    ["an unknown version", { version: 3 }],
  ])(
    "a structured summary with %s is malformed, as a markdown one without text is",
    async (_, broken) => {
      const malformed = { ...structured, ...broken };
      const noText = { coversUntilMs: 60_000 };
      await writeSummary(A, { kind: "ready", summary: malformed });
      await writeSummary(B, { kind: "ready", summary: noText });
      await writeSummary(C, { kind: "failed", message: "Timed out", previous: malformed });
      const D = "44444444-4444-4444-8444-444444444444" as MeetingId;
      await writeSummary(D, { kind: "failed", message: "Timed out", previous: noText });

      const { store } = await relaunch();
      expect(store.get(A)).toBeNull();
      expect(store.get(B)).toBeNull();
      expect(store.get(C)?.summary).toEqual({
        kind: "failed",
        message: "Timed out",
        previous: null,
      });
      expect(store.get(D)?.summary).toEqual({
        kind: "failed",
        message: "Timed out",
        previous: null,
      });
    },
  );
});
