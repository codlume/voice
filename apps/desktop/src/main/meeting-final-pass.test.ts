import { readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import type {
  Meeting,
  MeetingId,
  PersonId,
  SpeakerId,
  TranscriptEntry,
} from "../shared/meetings.ts";
import { applyFinalPass, type FinalSegment, type FinalSpeaker } from "./meeting-final-pass.ts";
import { addExemplar, newPerson, type Person } from "./people-store.ts";
import { cosine, VOICE_CUTOFFS, type ExemplarId } from "./voice-match.ts";

const meeting: Meeting = {
  id: "11111111-1111-4111-8111-111111111111" as MeetingId,
  title: null,
  createdAt: 0,
  spans: [],
  status: { kind: "transcribing", step: "finalizing" },
  folderIds: [],
  notes: "",
  summary: { kind: "none" },
  speakers: [],
  attendees: null,
  finalPassFailed: null,
  audio: { kind: "present" },
  transcriptRevision: 0,
};

let ids = 0;
const nextId = () => `f${++ids}`;

/** Synthetic voiceprints: each seed is a different voice. */
const voiceprint = (seed: number) =>
  Array.from({ length: 256 }, (_, index) => Math.sin(seed * (index + 1)));

function remembered(name: string, seed: number): Person {
  const id = `person:${name.toLowerCase()}` as PersonId;
  return addExemplar(newPerson(name, [], 0, id), {
    id: `${name}-sample` as ExemplarId,
    embedding: voiceprint(seed),
    voiceModel: "wespeaker",
    addedAt: 0,
    source: {
      meetingId: "22222222-2222-4222-8222-222222222222" as MeetingId,
      speakerId: "s1" as SpeakerId,
    },
  });
}

const heardOnly: FinalSegment[] = [
  { source: "mic", startMs: 0, endMs: 1000, text: "Shall we start?", speaker: null },
  { source: "system", startMs: 1500, endMs: 3000, text: "Yes, the numbers are in.", speaker: 0 },
  { source: "system", startMs: 3500, endMs: 5000, text: "Good, send them over.", speaker: 1 },
];

const spoke = (speaker: number, embedding: number[] | null): FinalSpeaker => ({
  speaker,
  speechMs: 30_000,
  embedding,
  voiceModel: "wespeaker",
});

describe("applying the final pass", () => {
  test("running it again over the same audio gives the same speakers, not more", () => {
    const live: TranscriptEntry[] = [
      {
        kind: "segment",
        id: "l1",
        startMs: 0,
        endMs: 900,
        text: "helo",
        source: "mic",
      },
      { kind: "marker", marker: "dictated", atMs: 1000 },
    ];
    const pass = [
      { source: "system" as const, startMs: 100, endMs: 800, text: "Hi", speaker: 1 },
      { source: "system" as const, startMs: 0, endMs: 90, text: "So", speaker: 0 },
    ];
    const first = applyFinalPass(meeting, live, pass, 0, { newId: nextId });
    const again = applyFinalPass(first.meeting, first.transcript, pass, 0, { newId: nextId });
    expect(again.meeting.speakers.map(({ id }) => id)).toEqual(["s1", "s2"]);
    expect(again.transcript).toEqual([
      { kind: "marker", marker: "dictated", atMs: 1000 },
      expect.objectContaining({ text: "Hi", speakerId: "s2" as SpeakerId }),
      expect.objectContaining({ text: "So", speakerId: "s1" as SpeakerId }),
    ]);
  });

  test("a speaker who introduces themselves and answers to the name comes out named", () => {
    const pass = [
      { source: "mic" as const, startMs: 0, endMs: 1000, text: "Cześć wszystkim.", speaker: null },
      {
        source: "system" as const,
        startMs: 1500,
        endMs: 3000,
        text: "Cześć, jestem Tomek.",
        speaker: 0,
      },
      {
        source: "mic" as const,
        startMs: 3500,
        endMs: 4500,
        text: "Tomku, zaczniesz?",
        speaker: null,
      },
      { source: "system" as const, startMs: 5000, endMs: 6000, text: "Jasne.", speaker: 0 },
    ];
    const attendees = [{ name: "Tomasz Nowak", email: "t.nowak@firma.pl" }];
    const { meeting: named } = applyFinalPass({ ...meeting, attendees }, [], pass, 0, {
      newId: nextId,
    });
    expect(named.speakers[0]!.naming).toEqual(
      expect.objectContaining({ kind: "auto", name: "Tomasz Nowak" }),
    );
  });

  test("a remembered voice names its speaker automatically, with no calendar and no introduction", () => {
    const ola = remembered("Ola", 1);
    // Seed 7 is a stranger: too unlike Ola's voice to even suggest her.
    expect(cosine(voiceprint(1), voiceprint(7))).toBeLessThan(VOICE_CUTOFFS.suggest);
    const result = applyFinalPass(meeting, [], heardOnly, 0, {
      newId: nextId,
      voices: { speakers: [spoke(0, voiceprint(1)), spoke(1, voiceprint(7))], people: [ola] },
    });
    expect(result.meeting.speakers.map(({ naming }) => naming)).toEqual([
      expect.objectContaining({ kind: "auto", name: "Ola", personId: ola.id }),
      { kind: "unnamed" },
    ]);
    expect(result.voices).toEqual([
      {
        speakerId: "s1",
        embedding: voiceprint(1),
        voiceModel: "wespeaker",
        match: { personId: ola.id, exemplarId: "Ola-sample", score: expect.closeTo(1) },
      },
      { speakerId: "s2", embedding: voiceprint(7), voiceModel: "wespeaker", match: null },
    ]);
  });

  test("with Recognize voices off nothing is matched or kept, as before voices", () => {
    const result = applyFinalPass(meeting, [], heardOnly, 0, { newId: nextId });
    expect(result.meeting.speakers.map(({ naming }) => naming)).toEqual([
      { kind: "unnamed" },
      { kind: "unnamed" },
    ]);
    expect(result.voices).toEqual([]);
  });

  test("a speaker kept from before a resume keeps their person, so a new voice is not them too", () => {
    const ola = remembered("Ola", 1);
    const before: Meeting = {
      ...meeting,
      speakers: [
        {
          id: "s1" as SpeakerId,
          label: "Speaker 1",
          naming: { kind: "confirmed", name: "Ola", personId: ola.id },
        },
      ],
    };
    const kept: TranscriptEntry[] = [
      {
        kind: "segment",
        id: "k1",
        startMs: 0,
        endMs: 900,
        text: "Morning",
        source: "system",
        speakerId: "s1" as SpeakerId,
      },
    ];
    const after = [
      { source: "system" as const, startMs: 2000, endMs: 2900, text: "Hi", speaker: 0 },
    ];
    const result = applyFinalPass(before, kept, after, 1000, {
      newId: nextId,
      voices: { speakers: [spoke(0, voiceprint(1))], people: [ola] },
    });
    expect(result.meeting.speakers.map(({ id, naming }) => [id, naming.kind])).toEqual([
      ["s1", "confirmed"],
      ["s2", "unnamed"],
    ]);
    expect(result.voices).toEqual([expect.objectContaining({ speakerId: "s2", match: null })]);
  });

  test("a voice with too little clean speech for a voiceprint is not kept", () => {
    const result = applyFinalPass(meeting, [], heardOnly, 0, {
      newId: nextId,
      voices: {
        speakers: [spoke(0, null), spoke(1, voiceprint(7))],
        people: [remembered("Ola", 1)],
      },
    });
    expect(result.voices.map(({ speakerId }) => speakerId)).toEqual(["s2"]);
  });

  test("naming the speakers of a 90-minute meeting stays off the critical path", () => {
    const lines = readFileSync(
      new URL("../../../../test-fixtures/meetings/pl-90.txt", import.meta.url),
      "utf8",
    )
      .split("\n")
      .flatMap((line) => {
        const match = /^\[(\d+):(\d+):(\d+)\] (You|Speaker (\d+)): (.*)$/u.exec(line);
        if (!match) return [];
        const [, h, m, s, , speaker, text] = match;
        return [{ atMs: ((+h! * 60 + +m!) * 60 + +s!) * 1000, speaker, text: text! }];
      });
    const pass = lines.map(({ atMs, speaker, text }, index): FinalSegment => {
      const endMs = (lines[index + 1]?.atMs ?? atMs + 2000) - 200;
      return speaker === undefined
        ? { source: "mic", startMs: atMs, endMs, text, speaker: null }
        : { source: "system", startMs: atMs, endMs, text, speaker: +speaker - 1 };
    });
    expect(pass.length).toBeGreaterThan(600);
    // The fastest of a few runs, so a busy test machine measures the work and not its scheduler.
    const runs = Array.from({ length: 5 }, () => {
      const started = performance.now();
      applyFinalPass(meeting, [], pass, 0, { newId: nextId });
      return performance.now() - started;
    });
    expect(Math.min(...runs)).toBeLessThan(50);
  });
});
