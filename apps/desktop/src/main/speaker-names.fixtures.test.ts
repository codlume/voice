import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import type { Attendee, Segment, Speaker, SpeakerId, SpeakerName } from "../shared/meetings.ts";
import { nameSpeakers } from "./speaker-names.ts";

type Fixture = {
  id: string;
  language: "pl" | "en" | "mixed";
  set?: "held-out";
  attendees: Attendee[] | null;
  turns: { startMs: number; endMs: number; speaker: "you" | number | null; text: string }[];
  clusters: Record<string, { accept: string[]; nameable: boolean }>;
};

const dir = new URL("../../../../test-fixtures/meetings/naming/", import.meta.url);
const fixtures: Fixture[] = readdirSync(dir)
  .filter((file) => file.endsWith(".json"))
  .toSorted()
  .map((file) => JSON.parse(readFileSync(new URL(file, dir), "utf8")) as Fixture);

const clusterId = (cluster: string | number) => `s${cluster}` as SpeakerId;
const same = (a: string, b: string) =>
  a.normalize("NFC").trim().toLowerCase() === b.normalize("NFC").trim().toLowerCase();

function run(fixture: Fixture) {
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
  const names = nameSpeakers(segments, speakers, fixture.attendees ?? []);
  return Object.entries(fixture.clusters).map(([cluster, truth]) => {
    const naming: SpeakerName = names.get(clusterId(cluster)) ?? { kind: "unnamed" };
    const right =
      naming.kind === "unnamed" ? null : truth.accept.some((name) => same(name, naming.name));
    return { cluster, truth, naming, right };
  });
}

const results = fixtures.map((fixture) => ({ fixture, clusters: run(fixture) }));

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

describe("naming speakers on the fixture meetings", () => {
  test.each(results.map((result) => [result.fixture.id, result] as const))(
    "%s names no one wrongly",
    (_id, { clusters }) => {
      const wrong = clusters.filter(({ naming, right }) => naming.kind === "auto" && !right);
      expect(wrong.map(({ cluster, naming }) => ({ cluster, naming }))).toEqual([]);
    },
  );

  test.each(results.map((result) => [result.fixture.id, result] as const))(
    "%s gives one person one id",
    (_id, { clusters }) => {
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
    },
  );

  test("reports recall", () => {
    if (!process.env.NAMING_REPORT) return;
    const rows = results.map(({ fixture, clusters }) => ({
      id: fixture.id,
      set: fixture.set ?? "tuning",
      ...totals([{ fixture, clusters }]),
      names: clusters
        .map(({ cluster, naming, right }) =>
          naming.kind === "unnamed"
            ? `${cluster}:-`
            : `${cluster}:${naming.kind === "auto" ? "A" : "S"}${right ? "" : "!"}:${naming.name}`,
        )
        .join(" "),
    }));
    console.table(rows);
    for (const set of ["tuning", "held-out"])
      console.log(set, totals(results.filter(({ fixture }) => (fixture.set ?? "tuning") === set)));
  });
});
