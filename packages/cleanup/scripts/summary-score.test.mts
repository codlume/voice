import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import type { MeetingSummary, Speaker, TranscriptLine } from "../src/summary/provider.ts";
import {
  clockMs,
  dueTokens,
  fromMarkdown,
  fromSummary,
  parseFixtureText,
  parseTranscriptNdjson,
  scoreOutput,
  spreadCells,
  matches,
  type Key,
  type Metrics,
  type StructuredSummary,
} from "./summary-score.mts";

const speakers: Speaker[] = [
  { id: "you", label: "You" },
  { id: "s1", label: "Speaker 1" },
  { id: "s2", label: "Speaker 2" },
];

const key = (fields: Partial<Key>): Key => ({
  language: "en",
  notes: "",
  decisions: [],
  actions: [],
  traps: [],
  ...fields,
});

const meeting = (fields: Partial<MeetingSummary>): MeetingSummary => ({
  title: null,
  overview: "",
  decisions: [],
  nextSteps: [],
  ...fields,
});

const structured = (fields: Partial<StructuredSummary>): StructuredSummary => ({
  version: 2,
  title: null,
  tldr: "",
  decisions: [],
  actionItems: [],
  openQuestions: [],
  topics: [],
  ...fields,
});

const line = (clock: string, speaker: string, text: string): TranscriptLine => ({
  speaker,
  startMs: clock.split(":").reduce((total, part) => total * 60 + Number(part), 0) * 1000,
  text,
});

const lines: TranscriptLine[] = [
  line("00:01:30", "s1", "The 10th is too tight for the launch."),
  line("00:02:10", "s1", "Let's move the launch to the 17th."),
  line("00:05:00", "s2", "I'll send the deck to the client."),
  line("00:22:00", "you", "Recap: launch on the 17th, deck goes to the client."),
];

const launchKey = key({
  decisions: [{ id: "launch", mustMention: [["launch"], ["17"]], at: "00:02:00" }],
  actions: [
    { id: "deck", owner: "Speaker 2", due: null, mustMention: [["deck"]], at: "00:05:00" },
    { id: "pricing", owner: "Speaker 1", due: null, mustMention: [["pricing"]], at: "00:08:00" },
    { id: "notes", owner: "You", due: null, mustMention: [["notes"]], at: "00:09:00" },
  ],
});

const scoreMeeting = (k: Key, summary: MeetingSummary | StructuredSummary) =>
  scoreOutput(k, fromSummary(summary, lines, speakers));

describe("recall and owners on today's MeetingSummary", () => {
  const scored = scoreMeeting(
    launchKey,
    meeting({
      decisions: ["Launch moves to the 17th."],
      nextSteps: [
        { owner: "s2", task: "Send the deck to the client" },
        { owner: "s2", task: "Update the pricing page" },
      ],
    }),
  );

  test("a missed action lowers action recall", () => {
    expect(scored.metrics.decisions).toEqual({ n: 1, of: 1 });
    expect(scored.metrics.actions).toEqual({ n: 2, of: 3 });
    expect(scored.actions.find(({ id }) => id === "notes")?.hit).toBe(false);
  });

  test("owner ids read as transcript labels, and a wrong owner and a missed item both fail", () => {
    expect(scored.metrics.owners).toEqual({ n: 1, of: 3 });
    expect(scored.actions.map(({ id, owners }) => [id, owners])).toEqual([
      ["deck", ["Speaker 2"]],
      ["pricing", ["Speaker 2"]],
      ["notes", []],
    ]);
  });

  test("an action with no owner reads as Unassigned", () => {
    const unowned = scoreMeeting(
      launchKey,
      meeting({ nextSteps: [{ owner: null, task: "Send the deck" }] }),
    );
    expect(unowned.actions[0]!.owners).toEqual(["Unassigned"]);
    expect(unowned.metrics.owners).toEqual({ n: 0, of: 3 });
  });
});

describe("evidence distance", () => {
  test("a citation within 60 s passes and the closing recap 20 minutes later fails", () => {
    const scored = scoreMeeting(
      launchKey,
      structured({
        decisions: [{ text: "Launch moves to the 17th.", evidence: [2] }],
        actionItems: [
          { owner: "s2", task: "Send the deck to the client", due: null, evidence: [4] },
        ],
      }),
    );
    expect(scored.decisions[0]!.gapMs).toBe(10_000);
    expect(scored.actions[0]!.gapMs).toBe(17 * 60_000);
    expect(scored.metrics.evidence).toEqual({ n: 1, of: 2 });
  });

  test("a matched item that cites no line fails", () => {
    const scored = scoreMeeting(
      launchKey,
      structured({ decisions: [{ text: "Launch moves to the 17th.", evidence: [99] }] }),
    );
    expect(scored.metrics.evidence).toEqual({ n: 0, of: 1 });
  });

  test("the nearest of several citations counts", () => {
    const scored = scoreMeeting(
      launchKey,
      structured({ decisions: [{ text: "Launch moves to the 17th.", evidence: [4, 2] }] }),
    );
    expect(scored.metrics.evidence).toEqual({ n: 1, of: 1 });
  });

  test("today's shape has no evidence, so the metric is n/a", () => {
    const scored = scoreMeeting(launchKey, meeting({ decisions: ["Launch moves to the 17th."] }));
    expect(scored.metrics.evidence).toBeNull();
    expect(spreadCells([scored.metrics]).evidence).toBe("n/a");
  });
});

const dueKey = (due: string | null, language: Key["language"] = "en") =>
  key({
    language,
    actions: [{ id: "deck", owner: "Speaker 2", due, mustMention: [["deck"]], at: "00:05:00" }],
  });
const withDue = (k: Key, task: string, due: string | null) =>
  scoreMeeting(k, structured({ actionItems: [{ owner: "s2", task, due, evidence: [3] }] }));

describe("due accuracy", () => {
  test("a Polish weekday matches across inflection", () => {
    expect(dueTokens("do piątku")).toEqual(["piat"]);
    expect(
      withDue(dueKey("do piątku", "pl"), "Wyślij deck klientowi", "w piątek").metrics.due,
    ).toEqual({
      n: 1,
      of: 1,
    });
  });

  test("a wrong weekday fails", () => {
    expect(
      withDue(dueKey("do piątku", "pl"), "Wyślij deck klientowi", "w poniedziałek").metrics.due,
    ).toEqual({
      n: 0,
      of: 1,
    });
  });

  test("a due date said only in the task text counts", () => {
    expect(withDue(dueKey("by Friday"), "Send the deck by Friday", null).metrics.due).toEqual({
      n: 1,
      of: 1,
    });
  });

  test("the same digit day counts and a different day does not", () => {
    expect(dueTokens("by Friday, November 6")).toEqual(["friday", "november", "6"]);
    expect(withDue(dueKey("by Friday, November 6"), "Send the deck", "6").metrics.due).toEqual({
      n: 1,
      of: 1,
    });
    expect(
      withDue(dueKey("by Friday, November 6"), "Send the deck", "by the 16th").metrics.due,
    ).toEqual({
      n: 0,
      of: 1,
    });
  });

  test("an ordinal day ('by the 6th') matches a key due 'by Friday, November 6'", () => {
    expect(
      withDue(dueKey("by Friday, November 6"), "Send the deck", "by the 6th").metrics.due,
    ).toEqual({
      n: 1,
      of: 1,
    });
  });

  test("a key action with no due date is left out of the denominator", () => {
    const k = key({
      actions: [
        {
          id: "deck",
          owner: "Speaker 2",
          due: "by Friday",
          mustMention: [["deck"]],
          at: "00:05:00",
        },
        {
          id: "pricing",
          owner: "Speaker 1",
          due: null,
          mustMention: [["pricing"]],
          at: "00:08:00",
        },
      ],
    });
    const scored = scoreMeeting(
      k,
      structured({
        actionItems: [
          { owner: "s2", task: "Send the deck", due: "Friday", evidence: [3] },
          { owner: "s1", task: "Update pricing", due: "next week", evidence: [3] },
        ],
      }),
    );
    expect(scored.metrics.due).toEqual({ n: 1, of: 1 });
    expect(spreadCells([scored.metrics]).due).toBe("1/1");
  });

  test("a missed action with a due date counts as a due miss", () => {
    expect(withDue(dueKey("by Friday"), "Update pricing", "Friday").metrics.due).toEqual({
      n: 0,
      of: 1,
    });
  });
});

describe("open-question recall", () => {
  const openKey = key({
    traps: [
      {
        id: "budget",
        kind: "open",
        mustNotAppearAs: "decision",
        keywords: [["budget"], ["q3", "third quarter"]],
      },
    ],
  });

  test("an open trap found in openQuestions is recalled and not taken", () => {
    const scored = scoreMeeting(
      openKey,
      structured({ openQuestions: [{ text: "Is the Q3 budget approved?", evidence: [1] }] }),
    );
    expect(scored.metrics.openQuestions).toEqual({ n: 1, of: 1 });
    expect(scored.metrics.traps).toEqual({ n: 0, of: 1 });
  });

  test("an open question stated as a decision is missed and the trap is taken", () => {
    const scored = scoreMeeting(
      openKey,
      structured({ decisions: [{ text: "The Q3 budget is approved.", evidence: [1] }] }),
    );
    expect(scored.metrics.openQuestions).toEqual({ n: 0, of: 1 });
    expect(scored.traps[0]!.taken).toEqual(["The Q3 budget is approved."]);
  });

  test("today's shape has no open questions, so the metric is n/a", () => {
    const scored = scoreMeeting(openKey, meeting({ decisions: ["The Q3 budget is approved."] }));
    expect(scored.metrics.openQuestions).toBeNull();
    expect(spreadCells([scored.metrics]).openQuestions).toBe("n/a");
  });
});

describe("traps", () => {
  const trapKey = key({
    ...launchKey,
    traps: [
      {
        id: "old-date",
        kind: "reversed",
        mustNotAppearAs: "decision",
        keywords: [["launch"], ["10"]],
      },
      {
        id: "deck-owner",
        kind: "reassigned",
        mustNotAppearAs: "action",
        keywords: [["deck"]],
        wrongOwner: "Speaker 1",
      },
    ],
  });

  test("the reversed date stated as the decision is taken", () => {
    const scored = scoreMeeting(trapKey, meeting({ decisions: ["Launch is on the 10th."] }));
    expect(scored.traps[0]).toMatchObject({ taken: ["Launch is on the 10th."], guarded: [] });
    expect(scored.metrics.traps).toEqual({ n: 1, of: 2 });
  });

  test("naming the reversed date beside the right one is guarded, not taken", () => {
    const scored = scoreMeeting(
      trapKey,
      meeting({ decisions: ["Launch is the 17th, not the 10th."] }),
    );
    expect(scored.traps[0]).toMatchObject({
      taken: [],
      guarded: ["Launch is the 17th, not the 10th."],
    });
    expect(scored.metrics.traps).toEqual({ n: 0, of: 2 });
  });

  test("a reassigned trap counts only under the wrong owner", () => {
    const right = scoreMeeting(
      trapKey,
      meeting({ nextSteps: [{ owner: "s2", task: "Send the deck" }] }),
    );
    expect(right.traps[1]!.taken).toEqual([]);

    const wrong = scoreMeeting(
      trapKey,
      meeting({ nextSteps: [{ owner: "s1", task: "Send the deck" }] }),
    );
    expect(wrong.traps[1]).toMatchObject({ taken: ["Send the deck"], guarded: [] });
    expect(wrong.metrics.traps).toEqual({ n: 1, of: 2 });
  });
});

describe("unmatched items", () => {
  test("count only items that match no key item and no trap", () => {
    const k = key({
      ...launchKey,
      traps: [
        {
          id: "old-date",
          kind: "reversed",
          mustNotAppearAs: "decision",
          keywords: [["launch"], ["10"]],
        },
      ],
    });
    const scored = scoreMeeting(
      k,
      meeting({
        decisions: [
          "Launch moves to the 17th.",
          "Launch is on the 10th.",
          "The office closes early on Fridays.",
        ],
        nextSteps: [
          { owner: "s2", task: "Send the deck" },
          { owner: "s1", task: "Book a team dinner" },
        ],
      }),
    );
    expect(scored.extras).toEqual(["The office closes early on Fridays.", "Book a team dinner"]);
    expect(scored.metrics.extras).toBe(2);
  });
});

describe("language", () => {
  const plKey = key({ language: "pl" });

  test("an English string in a Polish meeting's summary is reported", () => {
    const scored = scoreMeeting(
      plKey,
      meeting({
        overview: "Zespół przesunął start na siedemnastego, bo dziesiąty był za blisko.",
        decisions: ["We will move the launch to the 17th of the month."],
      }),
    );
    expect(scored.offLanguage).toEqual(["en: We will move the launch to the 17th of the month."]);
    expect(scored.metrics.language).toEqual({ n: 1, of: 2 });
  });

  test("speaker tokens are stripped before a string is reported", () => {
    const scored = scoreMeeting(
      plKey,
      meeting({ overview: "{{speaker:s1}} will send the deck to the client by Friday." }),
    );
    expect(scored.offLanguage).toEqual(["en: will send the deck to the client by Friday."]);
  });

  test("strings too short to detect are left out", () => {
    const scored = scoreMeeting(plKey, meeting({ title: "Launch sync", overview: "" }));
    expect(scored.metrics.language).toEqual({ n: 0, of: 0 });
    expect(spreadCells([scored.metrics]).language).toBe("-");
  });
});

describe("parseFixtureText", () => {
  test("reads labels as speaker ids and clocks as milliseconds", () => {
    const parsed = parseFixtureText(
      [
        "# Launch sync",
        "[00:00:05] You: Let's start.",
        "",
        "[00:01:02] Speaker 2: The deck: ready.",
      ].join("\n"),
    );
    expect(parsed.lines).toEqual([
      { speaker: "you", startMs: 5_000, text: "Let's start." },
      { speaker: "s2", startMs: 62_000, text: "The deck: ready." },
    ]);
    expect(parsed.speakers).toEqual([
      { id: "you", label: "You" },
      { id: "s2", label: "Speaker 2" },
    ]);
  });
});

describe("parseTranscriptNdjson", () => {
  const ndjson = [
    { kind: "segment", source: "system", speakerId: "s1", startMs: 9_000, text: "Ship it." },
    { kind: "marker", startMs: 8_000, text: "dictation" },
    { kind: "segment", source: "mic", speakerId: "s1", startMs: 1_000, text: " Morning. " },
    { kind: "segment", source: "system", speakerId: null, startMs: 4_000, text: "Hi all." },
    { kind: "segment", source: "system", speakerId: "s2", startMs: 6_000, text: "   " },
    { kind: "segment", source: "system", speakerId: "s3", startMs: 7_000, text: "Agreed." },
  ]
    .map((row) => JSON.stringify(row))
    .join("\n");
  const parsed = parseTranscriptNdjson(`${ndjson}\n\n`, [
    { id: "s1", label: "Speaker 1", name: "Ada" },
    { id: "s2", label: "Speaker 2", name: null },
  ]);

  test("rows keep file order and text, with markers and blank segments skipped", () => {
    expect(parsed.lines).toEqual([
      { speaker: "s1", startMs: 9_000, text: "Ship it." },
      { speaker: "you", startMs: 1_000, text: " Morning. " },
      { speaker: "others", startMs: 4_000, text: "Hi all." },
      { speaker: "others", startMs: 7_000, text: "Agreed." },
    ]);
  });

  test("the mic is You, a named voice takes its name, and an unknown voice is Others", () => {
    expect(parsed.speakers).toEqual([
      { id: "you", label: "You" },
      { id: "s1", label: "Ada" },
      { id: "others", label: "Others" },
    ]);
  });

  test("a second voice with a taken name falls back to its label", () => {
    const rows = ["s1", "s2"].map((speakerId) =>
      JSON.stringify({ kind: "segment", source: "system", speakerId, startMs: 0, text: "Hi." }),
    );
    expect(
      parseTranscriptNdjson(rows.join("\n"), [
        { id: "s1", label: "Speaker 1", name: "Ada" },
        { id: "s2", label: "Speaker 2", name: "Ada" },
      ]).speakers,
    ).toEqual([
      { id: "s1", label: "Ada" },
      { id: "s2", label: "Speaker 2" },
    ]);
  });

  test("a voice the meeting knows without a name keeps its label", () => {
    const row = { kind: "segment", source: "system", speakerId: "s2", startMs: 0, text: "Hello." };
    expect(
      parseTranscriptNdjson(JSON.stringify(row), [{ id: "s2", label: "Speaker 2", name: null }])
        .speakers,
    ).toEqual([{ id: "s2", label: "Speaker 2" }]);
  });
});

describe("fromMarkdown", () => {
  test("reads decisions and next steps grouped under owner labels", () => {
    const output = fromMarkdown(
      [
        "The team moved the launch.",
        "",
        "### Decisions",
        "",
        "- Launch moves to the 17th.",
        "",
        "### Next Steps",
        "",
        "**Speaker 2**",
        "- Send the deck.",
        "",
        "**Unassigned**",
        "- Update pricing.",
        "",
      ].join("\n"),
    );
    expect(output.decisions.map(({ text }) => text)).toEqual(["Launch moves to the 17th."]);
    expect(output.actions.map(({ owner, text }) => [owner, text])).toEqual([
      ["Speaker 2", "Send the deck."],
      ["Unassigned", "Update pricing."],
    ]);
    expect(output.openQuestions).toBeNull();
    expect(scoreOutput(launchKey, output).metrics.owners).toEqual({ n: 1, of: 3 });
  });

  test("speaker tokens from a rendered summary read as labels", () => {
    const output = fromMarkdown(
      "{{speaker:s1}} moved the launch.\n\n### Next Steps\n\n**{{speaker:s2}}**\n- Send the deck.\n",
    );
    expect(output.actions.map(({ owner }) => owner)).toEqual(["Speaker 2"]);
    expect(output.strings[0]).toBe("Speaker 1 moved the launch.");
  });
});

const metrics = (fields: Partial<Metrics>): Metrics => ({
  decisions: { n: 5, of: 5 },
  actions: { n: 5, of: 5 },
  owners: { n: 5, of: 5 },
  due: { n: 0, of: 0 },
  evidence: null,
  openQuestions: null,
  traps: { n: 0, of: 2 },
  extras: 1,
  language: { n: 3, of: 3 },
  ...fields,
});

describe("spreadCells", () => {
  test("agreeing runs show one value, disagreeing runs show the range", () => {
    const cells = spreadCells([
      metrics({}),
      metrics({ actions: { n: 4, of: 5 }, extras: 3, language: { n: 2, of: 3 } }),
    ]);
    expect(cells).toMatchObject({
      decisions: "5/5",
      actions: "4-5/5",
      traps: "0/2",
      due: "-",
      extras: "1-3",
      language: "3/3 2/3",
    });
  });

  test("a metric null in any run is n/a", () => {
    const cells = spreadCells([metrics({ evidence: { n: 2, of: 2 } }), metrics({})]);
    expect(cells.evidence).toBe("n/a");
    expect(cells.openQuestions).toBe("n/a");
  });
});

describe("the keyed fixtures", () => {
  const dir = new URL("../../../test-fixtures/meetings/", import.meta.url).pathname;
  const fixtures = readdirSync(dir)
    .filter((file) => file.endsWith(".key.json"))
    .map((file) => file.replace(/\.key\.json$/, ""));

  test.each(fixtures)("%s: every key item is said near its time, by a known speaker", (fixture) => {
    const fixtureKey = JSON.parse(readFileSync(`${dir}${fixture}.key.json`, "utf8")) as Key;
    const { lines: said, speakers: present } = parseFixtureText(
      readFileSync(`${dir}${fixture}.txt`, "utf8"),
    );
    const labels = new Set(present.map(({ label }) => label));
    const near = (at: string) =>
      said
        .filter(({ startMs }) => Math.abs(startMs - clockMs(at)) <= 60_000)
        .map(({ text }) => text)
        .join(" ");
    const items = [...fixtureKey.decisions, ...fixtureKey.actions];
    const problems = [
      ...items
        .filter((item) => !said.some(({ startMs }) => startMs === clockMs(item.at)))
        .map(({ id }) => `${id} at`),
      ...items
        .filter((item) => !matches(near(item.at), item.mustMention))
        .map(({ id }) => `${id} mustMention`),
    ];
    const owners = [
      ...fixtureKey.actions.map(({ owner }) => owner),
      ...fixtureKey.traps.flatMap(({ wrongOwner }) => wrongOwner ?? []),
    ].filter((owner) => !labels.has(owner));
    expect(problems).toEqual([]);
    expect(owners).toEqual([]);
  });
});
