import { randomUUID } from "node:crypto";

import {
  addSpeakers,
  type Meeting,
  type PersonId,
  type Segment,
  type SpeakerId,
  type TranscriptEntry,
} from "../shared/meetings.ts";
import { voiceCandidates, type Person } from "./people-store.ts";
import type { HelperEvent } from "./protocol.ts";
import { nameSpeakers, type HeardVoice } from "./speaker-names.ts";
import { matchVoices, type ExemplarId, type Voiceprint } from "./voice-match.ts";

type Finalized = Extract<HelperEvent, { type: "meeting.finalized" }>;
export type FinalSegment = Finalized["segments"][number];
export type FinalSpeaker = Finalized["speakers"][number];

/** What voices.json holds for one speaker of the meeting. */
export type MeetingVoice = {
  speakerId: SpeakerId;
  embedding: readonly number[];
  voiceModel: string;
  match: { personId: PersonId; exemplarId: ExemplarId; score: number } | null;
};

/**
 * Rebuilds the meeting's transcript and speakers from a final pass. With `voices` (Recognize
 * voices on), each voice is matched against the people the user chose to remember, and a match
 * counts as naming evidence like an introduction does.
 */
export function applyFinalPass(
  meeting: Meeting,
  transcript: readonly TranscriptEntry[],
  segments: readonly FinalSegment[],
  fromMs: number,
  options: {
    newId?: () => string;
    voices?: { speakers: readonly FinalSpeaker[]; people: readonly Person[] };
  } = {},
): { meeting: Meeting; transcript: TranscriptEntry[]; voices: MeetingVoice[] } {
  const newId = options.newId ?? randomUUID;
  const kept = transcript.filter((entry) => entry.kind === "marker" || entry.startMs < fromMs);
  const named = new Set(
    kept.flatMap((entry) =>
      entry.kind === "segment" && entry.source === "system" && entry.speakerId
        ? [entry.speakerId]
        : [],
    ),
  );
  const last = meeting.speakers.findLastIndex(({ id }) => named.has(id));
  const keptSpeakers = meeting.speakers.slice(0, last + 1);
  const clusters = Math.max(-1, ...segments.map(({ speaker }) => speaker ?? -1)) + 1;
  const { meeting: next, ids } = addSpeakers({ ...meeting, speakers: keptSpeakers }, clusters);
  const final = segments.map((segment): Segment => {
    const base = {
      kind: "segment",
      id: newId(),
      startMs: segment.startMs,
      endMs: segment.endMs,
      text: segment.text,
    } as const;
    return segment.source === "mic"
      ? { ...base, source: "mic" }
      : {
          ...base,
          source: "system",
          speakerId: segment.speaker === null ? null : ids[segment.speaker]!,
        };
  });
  const entries = [...kept, ...final];

  const prints = (options.voices?.speakers ?? []).flatMap(
    ({ speaker, embedding, voiceModel }): Voiceprint[] => {
      const speakerId = ids[speaker];
      return speakerId && embedding ? [{ speakerId, embedding, voiceModel }] : [];
    },
  );
  const people = options.voices?.people ?? [];
  // A speaker kept from before a resume already stands for their person, who cannot speak twice.
  const carried = new Set(
    keptSpeakers.flatMap(({ naming }) =>
      naming.kind !== "unnamed" && naming.personId ? [naming.personId] : [],
    ),
  );
  const candidates = voiceCandidates(people).filter(({ personId }) => !carried.has(personId));
  const matches = matchVoices(prints, candidates);
  const heard = matches.flatMap(({ speakerId, personId, confident }): HeardVoice[] => {
    const person = people.find(({ id }) => id === personId);
    if (!person) return [];
    const { id, name, aliases } = person;
    return [{ speakerId, person: { id, name, aliases }, confident }];
  });

  const names = nameSpeakers(
    entries.filter((entry) => entry.kind === "segment"),
    next.speakers,
    next.attendees ?? [],
    heard,
  );
  const speakers = next.speakers.map((speaker) => ({
    ...speaker,
    naming: names.get(speaker.id) ?? speaker.naming,
  }));
  const voices = prints.map(({ speakerId, embedding, voiceModel }): MeetingVoice => {
    const match = matches.find((each) => each.speakerId === speakerId);
    return {
      speakerId,
      embedding,
      voiceModel,
      match: match
        ? { personId: match.personId, exemplarId: match.exemplarId, score: match.score }
        : null,
    };
  });
  return { meeting: { ...next, speakers }, transcript: entries, voices };
}
