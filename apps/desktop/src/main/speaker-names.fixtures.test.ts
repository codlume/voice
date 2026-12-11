import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import type {
  Attendee,
  PersonId,
  Segment,
  Speaker,
  SpeakerId,
  SpeakerName,
} from "../shared/meetings.ts";
import { type HeardVoice, nameSpeakers } from "./speaker-names.ts";
import {
  cosine,
  type ExemplarId,
  matchVoices,
  VOICE_CUTOFFS,
  type VoiceCandidate,
  type Voiceprint,
} from "./voice-match.ts";

/** Names a synthetic voice; equal labels sound alike, different ones do not. */
type Label = string;
type Voices = {
  /** The people the user chose to remember, each with one sample of their voice. */
  known: { name: string; aliases?: string[]; voice: Label }[];
  /**
   * How each cluster sounds: one voice, or a weighted mix for a cluster that merged several
   * people. A cluster left out sounds like no one known.
   */
  clusters?: Record<string, Label | Record<Label, number>>;
  /**
   * A voice made to sound like another: what a take of it scores against a take of that voice,
   * as a cosine or as an offset from a match cutoff, so a probe stays where it is meant to be
   * when the cutoffs move.
   */
  like?: Record<
    Label,
    { of: Label; score: number | { cutoff: keyof typeof VOICE_CUTOFFS; offset: number } }
  >;
  /** What matching must make of each listed cluster, so a probe tests what it claims to. */
  heard?: Record<string, Heard>;
};
type Heard = "confident" | "unsure" | "none";
type Fixture = {
  id: string;
  language: "pl" | "en" | "mixed";
  set?: "held-out" | "d2-probes";
  attendees: Attendee[] | null;
  turns: { startMs: number; endMs: number; speaker: "you" | number | null; text: string }[];
  clusters: Record<string, { accept: string[]; nameable: boolean }>;
  voices?: Voices;
};
type Mode = "voice off" | "voice on";

const dir = new URL("../../../../test-fixtures/meetings/naming/", import.meta.url);
const fixtures: Fixture[] = readdirSync(dir)
  .filter((file) => file.endsWith(".json"))
  .toSorted()
  .map((file) => JSON.parse(readFileSync(new URL(file, dir), "utf8")) as Fixture);

const clusterId = (cluster: string | number) => `s${cluster}` as SpeakerId;
const same = (a: string, b: string) =>
  a.normalize("NFC").trim().toLowerCase() === b.normalize("NFC").trim().toLowerCase();

const DIMENSIONS = 256;
/** Noise this long on a unit voice puts two takes of one voice near cosine 0.9. */
const NOISE = 0.33;
const VOICE_MODEL = "synthetic";

/** A seeded uniform generator (FNV-1a seed, mulberry32 steps), so every run hears the same voices. */
function random(seed: string): () => number {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const unit = (vector: readonly number[]) => {
  const length = Math.hypot(...vector);
  return vector.map((value) => value / length);
};
const dot = (a: readonly number[], b: readonly number[]) =>
  a.reduce((sum, value, index) => sum + value * b[index]!, 0);

/** A direction uniform on the sphere: gaussian coordinates, normalized. */
function direction(seed: string): number[] {
  const next = random(seed);
  return unit(
    Array.from(
      { length: DIMENSIONS },
      () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
    ),
  );
}

function voice(label: Label, like: Voices["like"] = {}): number[] {
  const own = direction(`voice:${label}`);
  const alike = like[label];
  if (!alike) return own;
  const base = voice(alike.of, like);
  const along = dot(own, base);
  const away = unit(own.map((value, index) => value - along * base[index]!));
  const { score } = alike;
  const target = typeof score === "number" ? score : VOICE_CUTOFFS[score.cutoff] + score.offset;
  // Noise on both takes scales their cosine by about 1 / (1 + NOISE²).
  const cosineToBase = Math.min(target * (1 + NOISE ** 2), 1);
  const rest = Math.sqrt(1 - cosineToBase ** 2);
  return base.map((value, index) => cosineToBase * value + rest * away[index]!);
}

/** One recording of a voice: the voice plus noise of its own. */
const take = (vector: readonly number[], seed: string) =>
  unit(direction(seed).map((noise, index) => vector[index]! + NOISE * noise));

/**
 * The voices of a fixture that declares none: each nameable cluster is the person its first
 * accepted name says, known to the user under that name with the email of their attendee, and
 * clusters of one person share a voice.
 */
function defaultVoices({ clusters, attendees }: Fixture): Voices {
  const known = new Map<string, Voices["known"][number]>();
  const voices: Record<string, Label> = {};
  for (const [cluster, { accept, nameable }] of Object.entries(clusters)) {
    if (!nameable || accept.length === 0) continue;
    const person = accept.join("|");
    voices[cluster] = person;
    const aliases = (attendees ?? []).flatMap(({ name, email }) =>
      email && accept.some((accepted) => same(accepted, name) || same(accepted, email))
        ? [email.toLowerCase()]
        : [],
    );
    known.set(person, { name: accept[0]!, aliases, voice: person });
  }
  return { known: [...known.values()], clusters: voices };
}

function hear(fixture: Fixture) {
  const { known, clusters = {}, like } = fixture.voices ?? defaultVoices(fixture);
  const people = known.map(({ name, aliases = [], voice: label }, index) => ({
    person: { id: `person:${index + 1}` as PersonId, name, aliases },
    label,
  }));
  const candidates = people.map(({ person, label }): VoiceCandidate => ({
    personId: person.id,
    exemplars: [
      {
        id: `${person.id}#1` as ExemplarId,
        embedding: take(voice(label, like), `${fixture.id} sample ${person.name}`),
        voiceModel: VOICE_MODEL,
      },
    ],
  }));
  const prints = Object.keys(fixture.clusters).map((cluster): Voiceprint => {
    const sound = clusters[cluster] ?? `${fixture.id} stranger ${cluster}`;
    const mix = typeof sound === "string" ? { [sound]: 1 } : sound;
    const blend = Object.entries(mix).reduce<number[]>(
      (sum, [label, weight]) => {
        const vector = voice(label, like);
        return sum.map((value, index) => value + weight * vector[index]!);
      },
      Array.from({ length: DIMENSIONS }, () => 0),
    );
    return {
      speakerId: clusterId(cluster),
      embedding: take(blend, `${fixture.id} cluster ${cluster}`),
      voiceModel: VOICE_MODEL,
    };
  });
  const matches = matchVoices(prints, candidates);
  const heard = matches.map(({ speakerId, personId, confident }): HeardVoice => ({
    speakerId,
    person: people.find(({ person }) => person.id === personId)!.person,
    confident,
  }));
  return { heard, matches };
}

function run(fixture: Fixture, mode: Mode) {
  const segments = fixture.turns.map(({ startMs, endMs, speaker, text }, index): Segment => {
    const base = { kind: "segment", id: `t${index}`, startMs, endMs, text } as const;
    if (speaker === "you") return { ...base, source: "mic" };
    return { ...base, source: "system", speakerId: speaker === null ? null : clusterId(speaker) };
  });
  const speakers = Object.keys(fixture.clusters).map((cluster): Speaker => ({
    id: clusterId(cluster),
    label: `Speaker ${cluster}`,
    naming: { kind: "unnamed" },
  }));
  const { heard, matches } = mode === "voice on" ? hear(fixture) : { heard: [], matches: [] };
  const names = nameSpeakers(segments, speakers, fixture.attendees ?? [], heard);
  return Object.entries(fixture.clusters).map(([cluster, truth]) => {
    const naming: SpeakerName = names.get(clusterId(cluster)) ?? { kind: "unnamed" };
    const right =
      naming.kind === "unnamed" ? null : truth.accept.some((name) => same(name, naming.name));
    const match = matches.find(({ speakerId }) => speakerId === clusterId(cluster)) ?? null;
    return { cluster, truth, naming, right, match };
  });
}

const modes: readonly Mode[] = ["voice off", "voice on"];
const results = fixtures.flatMap((fixture) =>
  modes.map((mode) => ({ fixture, mode, clusters: run(fixture, mode) })),
);
const cases = results.map((result) => [result.fixture.id, result.mode, result] as const);

function totals(set: typeof results) {
  const clusters = set.flatMap((result) => result.clusters);
  const nameable = clusters.filter(({ truth }) => truth.nameable).length;
  const count = (kind: "auto" | "suggested", right: boolean) =>
    clusters.filter(({ naming, right: r }) => naming.kind === kind && r === right).length;
  return {
    nameable,
    autoRight: count("auto", true),
    autoWrong: count("auto", false),
    suggestedRight: count("suggested", true),
    suggestedWrong: count("suggested", false),
  };
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** How alike takes of one voice, and of different voices, sound in this synthetic world. */
function calibration() {
  const labels = Array.from({ length: 24 }, (_, index) => `calibration ${index}`);
  const takes = labels.map((label) => [
    take(voice(label), `${label} a`),
    take(voice(label), `${label} b`),
  ]);
  const sameVoice = takes.map(([a, b]) => cosine(a!, b!));
  const otherVoices = takes.flatMap(([a], index) =>
    takes.slice(index + 1).map(([b]) => cosine(a!, b!)),
  );
  return {
    sameVoice: { min: Math.min(...sameVoice), mean: mean(sameVoice), max: Math.max(...sameVoice) },
    otherVoices: {
      min: Math.min(...otherVoices),
      mean: mean(otherVoices),
      max: Math.max(...otherVoices),
    },
  };
}

describe("naming speakers on the fixture meetings", () => {
  test("synthetic voices sound like themselves and not like each other", () => {
    const { sameVoice, otherVoices } = calibration();
    expect(sameVoice.min).toBeGreaterThan(0.85);
    expect(sameVoice.max).toBeLessThan(0.95);
    expect(Math.abs(otherVoices.mean)).toBeLessThan(0.05);
    expect(Math.max(-otherVoices.min, otherVoices.max)).toBeLessThan(0.3);
  });

  test.each(
    fixtures.flatMap(({ id, voices }) =>
      Object.entries(voices?.heard ?? {}).map(([cluster, heard]) => [id, cluster, heard] as const),
    ),
  )("%s cluster %s sounds %s", (id, cluster, heard) => {
    const { matches } = hear(fixtures.find((fixture) => fixture.id === id)!);
    const match = matches.find(({ speakerId }) => speakerId === clusterId(cluster));
    const actual: Heard = !match ? "none" : match.confident ? "confident" : "unsure";
    expect(actual).toBe(heard);
  });

  test.each(cases)("%s names no one wrongly (%s)", (_id, _mode, { clusters }) => {
    const wrong = clusters.filter(({ naming, right }) => naming.kind === "auto" && !right);
    expect(wrong.map(({ cluster, naming }) => ({ cluster, naming }))).toEqual([]);
  });

  test.each(cases)("%s gives one person one id (%s)", (_id, _mode, { clusters }) => {
    const named = clusters.flatMap(({ truth, naming, right }) =>
      naming.kind === "unnamed" || !right
        ? []
        : [{ person: truth.accept.join("|"), id: naming.personId }],
    );
    for (const a of named)
      for (const b of named) {
        expect(a.id).not.toBeNull();
        expect(a.id === b.id).toBe(a.person === b.person);
      }
  });

  test("reports recall", () => {
    if (!process.env.NAMING_REPORT) return;
    console.log("synthetic voices", calibration());
    const rows = results.map(({ fixture, mode, clusters }) => ({
      id: fixture.id,
      set: fixture.set ?? "tuning",
      mode,
      ...totals([{ fixture, mode, clusters }]),
      names: clusters
        .map(({ cluster, naming, right }) =>
          naming.kind === "unnamed"
            ? `${cluster}:-`
            : `${cluster}:${naming.kind === "auto" ? "A" : "S"}${right ? "" : "!"}:${naming.name}`,
        )
        .join(" "),
      voices: clusters
        .flatMap(({ cluster, match }) =>
          match ? [`${cluster}:${match.score.toFixed(2)}${match.confident ? "*" : ""}`] : [],
        )
        .join(" "),
    }));
    console.table(rows);
    for (const set of ["tuning", "held-out", "d2-probes"])
      for (const mode of modes)
        console.log(
          set,
          mode,
          totals(
            results.filter(
              (result) => (result.fixture.set ?? "tuning") === set && result.mode === mode,
            ),
          ),
        );
  });
});
