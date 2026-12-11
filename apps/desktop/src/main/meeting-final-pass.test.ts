import { readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import type { Meeting, MeetingId, SpeakerId, TranscriptEntry } from "../shared/meetings.ts";
import { applyFinalPass, type FinalSegment } from "./meeting-final-pass.ts";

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
    const first = applyFinalPass(meeting, live, pass, 0, nextId);
    const again = applyFinalPass(first.meeting, first.transcript, pass, 0, nextId);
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
    const { meeting: named } = applyFinalPass({ ...meeting, attendees }, [], pass, 0, nextId);
    expect(named.speakers[0]!.naming).toEqual(
      expect.objectContaining({ kind: "auto", name: "Tomasz Nowak" }),
    );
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
      applyFinalPass(meeting, [], pass, 0, nextId);
      return performance.now() - started;
    });
    expect(Math.min(...runs)).toBeLessThan(50);
  });
});
