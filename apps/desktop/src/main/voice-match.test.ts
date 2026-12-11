import { performance } from "node:perf_hooks";

import { describe, expect, test } from "vite-plus/test";

import type { PersonId, SpeakerId } from "../shared/meetings.ts";
import {
  cosine,
  matchVoices,
  VOICE_CUTOFFS,
  type Exemplar,
  type ExemplarId,
  type VoiceCandidate,
  type Voiceprint,
} from "./voice-match.ts";

const MODEL = "wespeaker-v2";
const DIMS = 6;

/** A print pointing along axis 0, so `like(score, axis)` has exactly `score` cosine with it. */
const print = (speakerId: string, voiceModel = MODEL): Voiceprint => ({
  speakerId: speakerId as SpeakerId,
  embedding: Array.from({ length: DIMS }, (_, i) => (i === 0 ? 1 : 0)),
  voiceModel,
});

/** A unit vector whose cosine with `print` is `score`; distinct axes keep people apart. */
function like(score: number, axis: number): number[] {
  const vector = Array.from({ length: DIMS }, () => 0);
  vector[0] = score;
  vector[axis] = Math.sqrt(1 - score * score);
  return vector;
}

const exemplar = (id: string, embedding: number[], voiceModel = MODEL): Exemplar => ({
  id: id as ExemplarId,
  embedding,
  voiceModel,
});

const person = (id: string, ...exemplars: Exemplar[]): VoiceCandidate => ({
  personId: id as PersonId,
  exemplars,
});

describe("cosine", () => {
  test("scores direction, not length", () => {
    expect(cosine([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 5])).toBeCloseTo(0);
    expect(cosine([1, 0], [-1, 0])).toBeCloseTo(-1);
  });

  test("a mismatched or empty vector shares nothing", () => {
    expect(cosine([1, 0], [1, 0, 0])).toBe(0);
    expect(cosine([0, 0], [1, 0])).toBe(0);
  });
});

describe("matchVoices", () => {
  test("names a voice after the person whose best sample is closest", () => {
    const anna = person("person:anna", exemplar("a1", like(0.5, 1)), exemplar("a2", like(0.9, 2)));
    const bob = person("person:bob", exemplar("b1", like(0.6, 3)));
    expect(matchVoices([print("S1")], [anna, bob])).toEqual([
      {
        speakerId: "S1",
        personId: "person:anna",
        exemplarId: "a2",
        score: expect.closeTo(0.9),
        confident: true,
      },
    ]);
  });

  test("never compares samples from a different voice model", () => {
    const anna = person("person:anna", exemplar("a1", like(0.99, 1), "other-model"));
    const bob = person("person:bob", exemplar("b1", like(0.7, 2)));
    const [match] = matchVoices([print("S1")], [anna, bob]);
    expect(match).toMatchObject({ personId: "person:bob", exemplarId: "b1" });
    expect(matchVoices([print("S1", "other-model")], [bob])).toEqual([]);
  });

  test("a voice below the suggest cutoff matches no one", () => {
    const anna = person("person:anna", exemplar("a1", like(VOICE_CUTOFFS.suggest - 0.01, 1)));
    expect(matchVoices([print("S1")], [anna])).toEqual([]);
  });

  test("a voice between the cutoffs is a suggestion, not a confident name", () => {
    const anna = person("person:anna", exemplar("a1", like(0.7, 1)));
    expect(matchVoices([print("S1")], [anna])).toEqual([
      expect.objectContaining({ personId: "person:anna", confident: false }),
    ]);
  });

  test("a voice above the auto cutoff with a clear lead is confident", () => {
    const anna = person("person:anna", exemplar("a1", like(0.85, 1)));
    const bob = person("person:bob", exemplar("b1", like(0.7, 2)));
    expect(matchVoices([print("S1")], [anna, bob])).toEqual([
      expect.objectContaining({ personId: "person:anna", confident: true }),
    ]);
  });

  test("a close runner-up keeps a strong match from being confident", () => {
    const anna = person("person:anna", exemplar("a1", like(0.88, 1)));
    const bob = person("person:bob", exemplar("b1", like(0.82, 2)));
    expect(matchVoices([print("S1")], [bob, anna])).toEqual([
      expect.objectContaining({ personId: "person:anna", confident: false }),
    ]);
  });

  test("the lead is measured against the next person, not the same person's other samples", () => {
    const anna = person(
      "person:anna",
      exemplar("a1", like(0.88, 1)),
      exemplar("a2", like(0.87, 2)),
    );
    expect(matchVoices([print("S1")], [anna])).toEqual([
      expect.objectContaining({ exemplarId: "a1", confident: true }),
    ]);
  });

  test("a person names at most one voice of a meeting, and the others get no fallback", () => {
    const close = { ...print("S1"), embedding: like(0.95, 1) };
    const farther = { ...print("S2"), embedding: like(0.9, 2) };
    // Both voices sound most like Anna; Bob is above the suggest cutoff for both, yet S2 stays unnamed.
    const anna = person("person:anna", exemplar("a1", [1, 0, 0, 0, 0, 0]));
    const bob = person("person:bob", exemplar("b1", like(0.7, 3)));
    expect(matchVoices([farther, close], [anna, bob])).toEqual([
      expect.objectContaining({ speakerId: "S1", personId: "person:anna" }),
    ]);
  });

  test("two voices nearly as close to one person leave the closer one only a suggestion", () => {
    const anna = person("person:anna", exemplar("a1", [1, 0, 0, 0, 0, 0]));
    const s1 = { ...print("S1"), embedding: like(0.9, 1) };
    const close = { ...print("S2"), embedding: like(0.85, 2) };
    const far = { ...print("S2"), embedding: like(0.7, 2) };
    expect(matchVoices([s1, close], [anna])).toEqual([
      expect.objectContaining({ speakerId: "S1", personId: "person:anna", confident: false }),
    ]);
    expect(matchVoices([s1, far], [anna])).toEqual([
      expect.objectContaining({ speakerId: "S1", confident: true }),
    ]);
  });

  test("output follows the order of the voices", () => {
    const voices = [print("S2"), { ...print("S1"), embedding: like(0.1, 5) }];
    const anna = person("person:anna", exemplar("a1", like(0.9, 1)));
    const bob = person("person:bob", exemplar("b1", [0, 0, 0, 0, 0, 1]));
    const matches = matchVoices(voices, [anna, bob]);
    expect(matches.map(({ speakerId, personId }) => [speakerId, personId])).toEqual([
      ["S2", "person:anna"],
      ["S1", "person:bob"],
    ]);
  });

  test("no remembered people means no matches", () => {
    expect(matchVoices([print("S1")], [])).toEqual([]);
    expect(matchVoices([print("S1")], [person("person:anna")])).toEqual([]);
  });

  test("matches 20 people of 8 samples against 6 voices in well under the latency budget", () => {
    let seed = 42;
    const random = () => {
      seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
      return seed / 2 ** 32 - 0.5;
    };
    const vector = () => Array.from({ length: 256 }, random);
    const people = Array.from({ length: 20 }, (_, p) =>
      person(
        `person:${p}`,
        ...Array.from({ length: 8 }, (_sample, e) => exemplar(`${p}-${e}`, vector())),
      ),
    );
    const voices = Array.from({ length: 6 }, (_, s) => ({
      ...print(`S${s}`),
      embedding: vector(),
    }));
    const runs = Array.from({ length: 50 }, () => {
      const start = performance.now();
      matchVoices(voices, people);
      return performance.now() - start;
    }).toSorted((a, b) => a - b);
    const median = (runs[24]! + runs[25]!) / 2;
    console.log(`matchVoices 20x8 people, 6 voices, 256-d: median ${median.toFixed(3)} ms`);
    expect(median).toBeLessThan(5);
  });
});
