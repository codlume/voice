import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as NodePath from "node:path";

import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";

import type { Meeting, MeetingId, PersonId, SpeakerId, SpeakerName } from "../shared/meetings.ts";
import type { MeetingVoice } from "./meeting-final-pass.ts";
import { createMeetingVoices } from "./meeting-voices.ts";
import { createMeetingsStore } from "./meetings-store.ts";
import {
  addExemplar,
  forgetVoice,
  newPerson,
  openPeopleStore,
  renamePerson,
  type PeopleStore,
  type Person,
} from "./people-store.ts";
import type { ExemplarId } from "./voice-match.ts";

const FIRST = "11111111-1111-4111-8111-111111111111" as MeetingId;
const SECOND = "22222222-2222-4222-8222-222222222222" as MeetingId;
const EARLIER = "33333333-3333-4333-8333-333333333333" as MeetingId;
const S1 = "s1" as SpeakerId;
const S2 = "s2" as SpeakerId;
const OLA = "person:ola" as PersonId;

/** Synthetic voiceprints: each seed is a different voice. */
const voiceprint = (seed: number) =>
  Array.from({ length: 256 }, (_, index) => Math.sin(seed * (index + 1)));

const voice = (speakerId: SpeakerId, match: MeetingVoice["match"] = null): MeetingVoice => ({
  speakerId,
  embedding: voiceprint(speakerId === S1 ? 1 : 2),
  voiceModel: "wespeaker",
  match,
});

const sample = (id: string) => ({
  id: id as ExemplarId,
  embedding: voiceprint(9),
  voiceModel: "wespeaker",
  // A year unmatched expires a sample, so a fixture sample is a fresh one.
  addedAt: Date.now(),
  source: { meetingId: EARLIER, speakerId: id as SpeakerId },
});

const meetingWith = (id: MeetingId, namings: SpeakerName[] = []): Meeting => ({
  id,
  title: null,
  createdAt: 0,
  spans: [],
  status: { kind: "ready" },
  folderIds: [],
  notes: "",
  summary: { kind: "none" },
  speakers: namings.map((naming, index) => ({
    id: `s${index + 1}` as SpeakerId,
    label: `Speaker ${index + 1}`,
    naming,
  })),
  attendees: null,
  finalPassFailed: null,
  audio: { kind: "gone" },
  transcriptRevision: 0,
});

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(NodePath.join(tmpdir(), "voice-meeting-voices-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function setup({ recognizing = true, people = [] as Person[] } = {}) {
  let changes = 0;
  const meetings = createMeetingsStore({
    dir: NodePath.join(dir, "meetings"),
    log: () => {},
    onChange: () => {
      changes += 1;
    },
  });
  await meetings.loaded();
  await meetings.updateSettings({ recognizeVoices: recognizing });
  const store = openPeopleStore({
    file: NodePath.join(dir, "people.json"),
    crypto: {
      available: () => true,
      encrypt: (text) => Buffer.from(text),
      decrypt: (data) => data.toString(),
    },
    log: () => {},
  });
  if (people.length > 0) await store.update(() => people);
  const voices = createMeetingVoices({
    dir: NodePath.join(dir, "meetings"),
    meetings,
    people: store,
    log: () => {},
  });
  return {
    meetings,
    people: store,
    voices,
    changes: () => changes,
    voicesFile: (id: MeetingId) => NodePath.join(dir, "meetings", id, "voices.json"),
    folder: (id: MeetingId) => NodePath.join(dir, "meetings", id),
    async add(meeting: Meeting) {
      await meetings.upsert(meeting.id, () => ({ meeting, mustPersist: true }));
    },
    turnOff: () => meetings.updateSettings({ recognizeVoices: false }),
  };
}

describe("meeting voices", () => {
  test("nothing is kept or learned while Recognize voices is off", async () => {
    const v = await setup({ recognizing: false, people: [newPerson("Ola", [], 0, OLA)] });
    await v.add(meetingWith(FIRST));
    await v.voices.save(FIRST, [voice(S1)]);
    expect(existsSync(v.voicesFile(FIRST))).toBe(false);
    expect(await v.voices.people()).toEqual([]);
    expect(await v.voices.confirmed(FIRST, S1, { name: "Bea", personId: null })).toBeNull();
    expect((await v.people.list()).map(({ name }) => name)).toEqual(["Ola"]);
  });

  test("a meeting deleted before its voices are saved stays deleted", async () => {
    const v = await setup();
    await v.add(meetingWith(FIRST));
    await v.meetings.remove(FIRST);
    await v.meetings.settled();
    expect(existsSync(v.folder(FIRST))).toBe(false);
    await v.voices.save(FIRST, [voice(S1)]);
    expect(existsSync(v.folder(FIRST))).toBe(false);
  });

  test("saving again keeps the voices of speakers the new pass did not hear", async () => {
    const v = await setup();
    await v.add(meetingWith(FIRST));
    await v.voices.save(FIRST, [voice(S1)]);
    const matched = { personId: OLA, exemplarId: "e1" as ExemplarId, score: 0.9 };
    await v.voices.save(FIRST, [voice(S1, matched), voice(S2)]);
    expect(await v.voices.read(FIRST)).toEqual([voice(S1, matched), voice(S2)]);
  });

  test("forgetting every voice removes each meeting's voices.json and every person's samples, and again changes nothing", async () => {
    const v = await setup();
    await v.add(meetingWith(FIRST));
    await v.add(meetingWith(SECOND));
    await v.voices.save(FIRST, [voice(S1)]);
    await v.voices.save(SECOND, [voice(S2)]);
    const ola = await v.voices.confirmed(FIRST, S1, { name: "Ola Nowak", personId: null });
    expect(ola?.voice?.exemplars).toHaveLength(1);
    await v.voices.forgetAll();
    expect(existsSync(v.voicesFile(FIRST))).toBe(false);
    expect(existsSync(v.voicesFile(SECOND))).toBe(false);
    expect(await v.people.list()).toEqual([
      expect.objectContaining({
        name: "Ola Nowak",
        voice: expect.objectContaining({ exemplars: [] }),
      }),
    ]);
    await v.voices.forgetAll();
    expect(
      v.meetings
        .state()
        .meetings.map(({ id }) => id)
        .toSorted(),
    ).toEqual([FIRST, SECOND]);
  });

  test("no save outlives turning Recognize voices off", async () => {
    const v = await setup();
    await v.add(meetingWith(FIRST));
    const before = v.voices.save(FIRST, [voice(S1)]);
    await v.turnOff();
    const sweep = v.voices.forgetAll();
    // A final pass that read the setting while it was on saves after the sweep started.
    const after = v.voices.save(FIRST, [voice(S2)]);
    await Promise.all([before, sweep, after]);
    expect(existsSync(v.voicesFile(FIRST))).toBe(false);
  });

  test("a confirm that began before Recognize voices went off leaves no sample behind", async () => {
    const v = await setup();
    await v.add(meetingWith(FIRST));
    await v.voices.save(FIRST, [voice(S1)]);
    // The confirm reaches the people file only after the off forgot every sample.
    const { promise: held, resolve: release } = Promise.withResolvers<void>();
    const late: PeopleStore = {
      list: () => v.people.list(),
      update: async (change) => {
        await held;
        return v.people.update(change);
      },
    };
    const voices = createMeetingVoices({
      dir: NodePath.join(dir, "meetings"),
      meetings: v.meetings,
      people: late,
      log: () => {},
    });
    const confirm = voices.confirmed(FIRST, S1, { name: "Ola Nowak", personId: null });
    await v.turnOff();
    await v.voices.forgetAll();
    release();
    await confirm;
    expect((await v.people.list()).flatMap((person) => person.voice?.exemplars ?? [])).toEqual([]);
  });

  test("confirming a speaker remembers the person with that speaker's voice, once", async () => {
    const v = await setup();
    await v.add(meetingWith(FIRST));
    await v.voices.save(FIRST, [voice(S1)]);
    const naming = { name: "Ola Nowak", personId: "email:ola@example.com" as PersonId };
    const person = await v.voices.confirmed(FIRST, S1, naming);
    await v.voices.confirmed(FIRST, S1, naming);
    const people = await v.people.list();
    expect(people).toEqual([
      expect.objectContaining({
        id: person?.id,
        name: "Ola Nowak",
        aliases: ["ola@example.com"],
      }),
    ]);
    expect(people[0]?.voice?.exemplars).toEqual([
      expect.objectContaining({
        embedding: voiceprint(1),
        source: { meetingId: FIRST, speakerId: S1 },
      }),
    ]);
  });

  test("a speaker renamed to someone else takes their voice sample along", async () => {
    const v = await setup();
    await v.add(meetingWith(FIRST));
    await v.voices.save(FIRST, [voice(S1)]);
    await v.voices.confirmed(FIRST, S1, { name: "Ola", personId: null });
    await v.voices.confirmed(FIRST, S1, { name: "Bea", personId: null });
    const samples = (await v.people.list()).map((person) => [
      person.name,
      person.voice?.exemplars.length,
    ]);
    expect(samples).toEqual([
      ["Ola", 0],
      ["Bea", 1],
    ]);
  });

  test("confirming someone whose voice the user forgot learns no sample", async () => {
    const forgotten = forgetVoice([newPerson("Ola", [], 0, OLA)], OLA);
    const v = await setup({ people: forgotten });
    await v.add(meetingWith(FIRST));
    await v.voices.save(FIRST, [voice(S1)]);
    const person = await v.voices.confirmed(FIRST, S1, { name: "ola", personId: null });
    expect(person).toEqual(expect.objectContaining({ id: OLA, name: "Ola", voice: null }));
    expect(await v.people.list()).toEqual(forgotten);
  });

  test("rejecting a name a voice gave forgets the sample that matched, and only it", async () => {
    const ola = addExemplar(addExemplar(newPerson("Ola", [], 0, OLA), sample("e1")), sample("e2"));
    const v = await setup({ people: [ola] });
    await v.add(meetingWith(FIRST));
    const matched = { personId: OLA, exemplarId: "e1" as ExemplarId, score: 0.8 };
    await v.voices.save(FIRST, [voice(S1, matched), voice(S2)]);
    await v.voices.rejected(FIRST, S1);
    await v.voices.rejected(FIRST, S2);
    const [person] = await v.people.list();
    expect(person?.voice?.exemplars.map(({ id }) => id)).toEqual(["e2"]);
  });

  test("a renamed person's new name reaches every meeting speaker linked to them, once", async () => {
    const v = await setup({ people: [newPerson("Ola", [], 0, OLA)] });
    const linked: SpeakerName = { kind: "confirmed", name: "Ola", personId: OLA };
    const auto: SpeakerName = { kind: "auto", name: "Ola", personId: OLA, reasons: [] };
    const other: SpeakerName = { kind: "confirmed", name: "Ola", personId: null };
    await v.add(meetingWith(FIRST, [linked, other]));
    await v.add(meetingWith(SECOND, [{ kind: "unnamed" }, auto]));
    await v.people.update((people) => renamePerson(people, OLA, "Aleksandra"));
    await v.voices.syncNames();
    const namesIn = (id: MeetingId) =>
      v.meetings
        .get(id)
        ?.speakers.map(({ naming }) => (naming.kind === "unnamed" ? null : naming.name));
    expect(namesIn(FIRST)).toEqual(["Aleksandra", "Ola"]);
    expect(namesIn(SECOND)).toEqual([null, "Aleksandra"]);
    const changes = v.changes();
    await v.voices.syncNames();
    expect(v.changes()).toBe(changes);
  });
});
