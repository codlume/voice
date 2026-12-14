import { describe, expect, test } from "vite-plus/test";

import type { GenerateRequest, GenerateResult } from "../transform/engine.ts";
import {
  balancedLineChunks,
  cleanTitle,
  createGemmaSummaryProvider,
  estimateTokens,
  fitsWhole,
  WHOLE_TOKENS,
  type GenerateStep,
} from "./gemma.ts";
import { OVERLAP_LINES } from "./lines.ts";
import type { MeetingSummaryV2, Speaker, SummaryRequest, TranscriptLine } from "./provider.ts";
import type { RawPart } from "./validate.ts";

type Step = Omit<GenerateRequest, "budgetMs">;

const isPart = (step: Step) => "topics" in (step.jsonSchema?.properties ?? {});
const roomFor = (step: Step) =>
  (step.jsonSchema as unknown as { properties: { decisions: { maxItems: number } } }).properties
    .decisions.maxItems;

/** The line numbers a part step may cite. */
const refsOf = (step: Step) =>
  (
    step.jsonSchema as unknown as {
      properties: { topics: { items: { properties: { start: { enum: number[] } } } } };
    }
  ).properties.topics.items.properties.start.enum;

const speakers: Speaker[] = [
  { id: "you", label: "You" },
  { id: "s1", label: "Speaker 1" },
  { id: "s2", label: "Speaker 2" },
];

const sentence =
  "we agreed to ship the hotfix today and the release notes go out on friday after the review";

function transcript(lineCount: number, words = sentence): TranscriptLine[] {
  return Array.from({ length: lineCount }, (_, index) => ({
    speaker: index % 2 === 0 ? "you" : "s1",
    startMs: index * 5000,
    text: words,
  }));
}

/** A part whose items cite the first lines the step offers: line `at` by You, the next by Speaker 1. */
const part = (fields: Partial<RawPart> = {}, at = 1) =>
  JSON.stringify({
    topics: [{ start: at, title: "The hotfix" }],
    decisions: [{ evidence: [at], text: "Ship the hotfix today.", status: "final" }],
    actions: [
      {
        evidence: [at + 1],
        owner: "Speaker 1",
        task: "Write the release notes.",
        due: "by Friday",
        status: "agreed",
      },
    ],
    questions: [{ evidence: [at], text: "Who does the review?", status: "open" }],
    ...fields,
  } satisfies RawPart);

/** A part reply with nothing in it but the placeholders. */
const nothing = (at: number) =>
  part({
    decisions: [{ evidence: [at], text: "", status: "none" }],
    actions: [{ evidence: [at], owner: "You", task: "", due: "", status: "none" }],
    questions: [{ evidence: [at], text: "", status: "none" }],
  });

const ok = (text: string, truncated = false): GenerateResult => ({ ok: true, text, truncated });

const aTaskForFriday = part({
  decisions: [],
  questions: [],
  actions: [
    {
      evidence: [1],
      owner: "Speaker 1",
      task: "Sprawdzić, czy jest gotowe.",
      due: "na piątek",
      status: "agreed",
    },
  ],
});

function fakeModel(answers: {
  part?: (step: Step, index: number) => GenerateResult;
  /** The second read of a meeting read whole, which asks for the decisions alone. */
  decisions?: (step: Step) => GenerateResult;
  pair?: (step: Step) => GenerateResult;
  agreed?: (step: Step) => GenerateResult;
  /** The heading of one part of the meeting, from its notes. */
  topics?: (step: Step) => GenerateResult;
  tldr?: (attempt: number) => GenerateResult;
  title?: (attempt: number) => GenerateResult;
  /** One sentence written again in the meeting's language. */
  rewrite?: (step: Step) => GenerateResult;
}) {
  const steps: Step[] = [];
  let parts = 0;
  let titles = 0;
  let tldrs = 0;
  const generate: GenerateStep = async (step) => {
    steps.push(step);
    const properties = Object.keys(step.jsonSchema?.properties ?? {});
    if (properties.includes("topics")) {
      return (answers.part ?? ((asked) => ok(part({}, refsOf(asked)[0]))))(step, parts++);
    }
    if (properties.join() === "decisions") {
      return (
        answers.decisions ??
        (() => ok('{"decisions":[{"evidence":[1],"text":"","status":"none"}]}'))
      )(step);
    }
    if (properties.includes("answer"))
      return (answers.pair ?? (() => ok('{"answer": "no"}')))(step);
    if (properties.includes("status")) {
      return (answers.agreed ?? (() => ok('{"status":"none","text":""}')))(step);
    }
    if (step.user.includes("Write it again in")) {
      return (answers.rewrite ?? (() => ok("")))(step);
    }
    if (step.user.includes("Give the part a heading")) {
      return (answers.topics ?? (() => ok("The hotfix")))(step);
    }
    if (step.user.includes('<field name="title">')) {
      return (answers.title ?? (() => ok("title: Hotfix Release Plan")))(titles++);
    }
    return (answers.tldr ?? (() => ok("The hotfix ships today.")))(tldrs++);
  };
  return { steps, generate };
}

const request = (overrides: Partial<SummaryRequest> = {}): SummaryRequest => ({
  lines: transcript(10),
  speakers,
  notes: "",
  title: "keep",
  signal: new AbortController().signal,
  ...overrides,
});

type DecisionsAsked = {
  minItems: number;
  maxItems: number;
  items: { properties: { evidence: { items: { enum: number[] } } } };
};

const decisionsOf = (step: Step) =>
  (step.jsonSchema?.properties as { decisions?: DecisionsAsked } | undefined)?.decisions;

/** The step that asks for a verdict on each line where one speaker rules. */
const isRulings = (step: Step) => step.user.includes("<excerpts>");

const decisionsAsked = (step: Step) => {
  const { minItems, maxItems, items } = decisionsOf(step)!;
  return { enum: items.properties.evidence.items.enum, minItems, maxItems };
};

/** The lines a part step asks about as commitments. */
const commitmentsOf = (step: Step) => {
  const { commitments } = (step.jsonSchema?.properties ?? {}) as {
    commitments?: { properties: object };
  };
  return Object.keys(commitments?.properties ?? {}).map(Number);
};

const providerOf = (model: { generate: GenerateStep }) =>
  createGemmaSummaryProvider({ generate: model.generate, tokens: estimateTokens });

const summaryOf = async (result: ReturnType<ReturnType<typeof providerOf>["summarize"]>) => {
  const settled = await result;
  if (!settled.ok) throw new Error(`failed: ${settled.failure.kind}`);
  return settled.summary;
};

describe("summarize", () => {
  test("a short meeting is one JSON step that can cite only its own lines, then the TL;DR", async () => {
    const model = fakeModel({});

    const result = await providerOf(model).summarize(
      request({ lines: transcript(10, `${sentence}, and who does it is still an open question`) }),
    );

    // The read, the second read for decisions alone, the topics, the TL;DR.
    expect(model.steps.map(isPart)).toEqual([true, false, false, false]);
    const schema = model.steps[0]!.jsonSchema as unknown as {
      properties: { actions: { items: { properties: { owner: { enum: string[] } } } } };
    };
    // Speaker 2 never spoke, so no task can be given to them.
    expect(schema.properties.actions.items.properties.owner.enum).toEqual([
      "You",
      "Speaker 1",
      "Unassigned",
    ]);
    expect(refsOf(model.steps[0]!)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(model.steps[0]!.user).toContain("[1] You: we agreed to ship");
    // The topics and the paragraph are written from the checked items, not from the transcript.
    expect(model.steps[2]!.user).toContain("<decisions>\n- Ship the hotfix today.\n</decisions>");
    // A part where something was decided is titled after the decision, not its tasks.
    expect(model.steps[2]!.user).not.toContain("Write the release notes");
    expect(model.steps[3]!.user).toContain("- Speaker 1: Write the release notes. (by Friday)");
    for (const step of model.steps.slice(2)) expect(step.user).not.toContain("we agreed to ship");
    expect(result).toEqual({
      ok: true,
      summary: {
        version: 2,
        language: "en",
        title: null,
        tldr: "The hotfix ships today.",
        decisions: [{ text: "Ship the hotfix today.", evidence: [1], atMs: 0 }],
        actionItems: [
          {
            owner: "s1",
            task: "Write the release notes.",
            due: "by Friday",
            evidence: [2],
            atMs: 5000,
          },
        ],
        openQuestions: [{ text: "Who does the review?", evidence: [1], atMs: 0 }],
        topics: [{ title: "The hotfix", start: 1, atMs: 0, points: [] }],
        dropped: 0,
        partial: false,
      } satisfies MeetingSummaryV2,
    });
  });

  test("a line that takes a task gets an entry to fill, cited by code", async () => {
    const said = [
      "Which day do we ship the hotfix to the clinics?",
      "My proposal is to ship the hotfix on Thursday after the review.",
      "Thursday works for me.",
      "I'll write the release notes by Wednesday.",
    ];
    const model = fakeModel({
      part: () =>
        ok(
          JSON.stringify({
            topics: [{ start: 1, title: "The hotfix" }],
            decisions: [
              {
                evidence: [2],
                text: "The hotfix ships on Thursday after the review.",
                status: "final",
              },
            ],
            commitments: { 4: { status: "agreed", task: "Write the release notes.", due: "" } },
            questions: [],
          } satisfies RawPart),
        ),
      tldr: () => ok("The hotfix ships on Thursday."),
    });

    const summary = await summaryOf(
      providerOf(model).summarize(
        request({
          lines: said.map((text, index) => ({
            speaker: index % 2 === 0 ? "you" : "s1",
            startMs: index * 5000,
            text,
          })),
        }),
      ),
    );

    const { properties } = model.steps[0]!.jsonSchema as unknown as {
      properties: Record<string, { properties?: object }>;
    };
    expect(Object.keys(properties)).toEqual(["topics", "decisions", "commitments", "questions"]);
    expect(Object.keys(properties.commitments!.properties!)).toEqual(["4"]);
    expect(summary.decisions).toEqual([
      { text: "The hotfix ships on Thursday after the review.", evidence: [2], atMs: 5000 },
    ]);
    expect(summary.actionItems).toEqual([
      {
        owner: "s1",
        task: "Write the release notes.",
        due: "by Wednesday",
        evidence: [4],
        atMs: 15000,
      },
    ]);
  });

  test("items the checks remove are counted, and owners map back to speaker ids", async () => {
    const model = fakeModel({
      part: () =>
        ok(
          part({
            decisions: [
              { evidence: [1], text: "Ship the hotfix next month.", status: "changed" },
              { evidence: [1], text: "Hire two contractors for the app.", status: "final" },
              { evidence: [3], text: "Ship the hotfix today.", status: "final" },
            ],
            actions: [
              {
                evidence: [2],
                owner: "Speaker 1",
                task: "Write the notes.",
                due: "",
                status: "moved",
              },
              {
                evidence: [3],
                owner: "You",
                task: "Write the release notes.",
                due: "by March 3",
                status: "agreed",
              },
              {
                evidence: [4],
                owner: "Unassigned",
                task: "Review the hotfix today.",
                due: "",
                status: "agreed",
              },
              { evidence: [4], owner: "Speaker 1", task: "Ship.", due: "", status: "agreed" },
            ],
          }),
        ),
    });

    const summary = await summaryOf(providerOf(model).summarize(request()));

    expect(summary.decisions.map(({ text }) => text)).toEqual(["Ship the hotfix today."]);
    expect(summary.actionItems.map(({ owner, task, due }) => [owner, task, due])).toEqual([
      ["you", "Write the release notes.", null],
      [null, "Review the hotfix today.", null],
    ]);
    // The decision marked as changed is not a failed check: the ledger drops it for the final one on its subject.
    expect(summary.dropped).toBe(3);
  });

  test("a long meeting goes in parts, and of an item said again the fuller one stays", async () => {
    const parts = [
      {
        text: "Ship the hotfix after the review.",
        owner: "Speaker 1",
        task: "Write the hotfix release notes.",
      },
      {
        text: "Ship the hotfix on friday after the review.",
        owner: "You",
        task: "Write the hotfix release notes today.",
      },
    ];
    const model = fakeModel({
      part: (step, index) => {
        const { text, owner, task } = parts[Math.min(index, 1)]!;
        const at = refsOf(step)[owner === "You" ? 0 : 1]!;
        return ok(
          part({
            topics: [{ start: at, title: `Subject ${index}` }],
            decisions: [{ evidence: [at], text, status: "final" }],
            actions: [{ evidence: [at], owner, task, due: "", status: "agreed" }],
            questions: [],
          }),
        );
      },
      pair: () => ok('{"answer": "yes"}'),
      tldr: () => ok("  The hotfix ships on Friday.  "),
    });
    const progress: { step: number; total: number }[] = [];

    const result = await providerOf(model).summarize(
      request({
        lines: transcript(1200),
        title: "generate",
        onProgress: (step) => progress.push(step),
      }),
    );

    const partSteps = model.steps.filter((step) => isPart(step));
    expect(partSteps.length).toBeGreaterThan(2);
    expect(partSteps[0]!.user).toContain(`part 1 of ${partSteps.length}`);
    // Each later part opens with the eight lines before its cut.
    expect(refsOf(partSteps[1]!)[0]).toBe(refsOf(partSteps[0]!).at(-1)! - 7);
    expect(result).toMatchObject({
      ok: true,
      summary: {
        tldr: "The hotfix ships on Friday.",
        decisions: [{ text: "Ship the hotfix on friday after the review." }],
        actionItems: [{ owner: "you", task: "Write the hotfix release notes today." }],
        title: "Hotfix Release Plan",
        partial: false,
      },
    });
    // A step per part, one to combine them, one for the topics, one for the TL;DR, one for the title.
    const total = partSteps.length + 4;
    expect(progress).toEqual(
      Array.from({ length: total }, (_, index) => ({ step: index + 1, total })),
    );
  });

  test("a whole meeting that says one decision twice keeps the fuller one, cited from where it was first said", async () => {
    const model = fakeModel({
      part: () =>
        ok(
          part({
            decisions: [
              { evidence: [1], text: "The hotfix goes out today.", status: "final" },
              {
                evidence: [3],
                text: "Ship the hotfix today, and the release notes on Friday.",
                status: "final",
              },
            ],
          }),
        ),
      pair: () => ok('{"answer": "yes"}'),
    });

    const summary = await summaryOf(providerOf(model).summarize(request()));

    expect(summary.decisions).toEqual([
      {
        text: "Ship the hotfix today, and the release notes on Friday.",
        evidence: [1, 3],
        atMs: 0,
      },
    ]);
  });

  test("each part of a meeting is titled from its items; a part with none, or a title they do not say, has no topic", async () => {
    const found: Record<number, (at: number) => Partial<RawPart>> = {
      0: (at) => ({
        decisions: [{ evidence: [at], text: "Ship the hotfix today.", status: "final" }],
      }),
      2: (at) => ({
        actions: [
          {
            evidence: [at],
            owner: "Speaker 1",
            task: "Write the release notes.",
            due: "",
            status: "agreed",
          },
        ],
      }),
      4: (at) => ({
        decisions: [{ evidence: [at], text: "Ship the export fix today.", status: "final" }],
      }),
    };
    const model = fakeModel({
      part: (step, index) => {
        const at = refsOf(step).at(-1)!;
        const fields = found[index]?.(at);
        return ok(fields ? JSON.stringify({ ...JSON.parse(nothing(at)), ...fields }) : nothing(at));
      },
      topics: (step) =>
        ok(
          step.user.includes("hotfix")
            ? "The hotfix"
            : step.user.includes("release notes")
              ? "Release notes"
              : "Weekend in Bergen",
        ),
    });

    const summary = await summaryOf(
      providerOf(model).summarize(request({ lines: transcript(1200) })),
    );

    const partSteps = model.steps.filter((step) => isPart(step));
    const topicSteps = model.steps.filter(({ user }) => user.includes("Give the part a heading"));
    expect(
      topicSteps.map(({ user }) => user.split("</task>\n\n")[1]!.split("\n").slice(0, 2)),
    ).toEqual([
      ["<decisions>", "- Ship the hotfix today."],
      ["<meeting_notes>", "- Write the release notes."],
      ["<decisions>", "- Ship the export fix today."],
    ]);
    // A part's topic starts at its cut, after the lines it shares with the part before.
    expect(summary.topics.map(({ title, start }) => ({ title, start }))).toEqual([
      { title: "The hotfix", start: 1 },
      { title: "Release notes", start: refsOf(partSteps[2]!)[0]! + OVERLAP_LINES },
    ]);
  });

  test("a meeting that overflows as a whole is read in halves, and a task said again by another owner is theirs", async () => {
    let first = true;
    const model = fakeModel({
      part: (step, index) => {
        if (first) {
          first = false;
          return { ok: false, failure: { kind: "tooLong" } };
        }
        const [you, other] = refsOf(step);
        return ok(
          part({
            decisions: [],
            questions: [],
            actions: [
              index === 1
                ? {
                    evidence: [other!],
                    owner: "Speaker 1",
                    task: "Write the hotfix release notes.",
                    due: "",
                    status: "agreed",
                  }
                : {
                    evidence: [you!],
                    owner: "You",
                    task: "Write the release notes for the hotfix today.",
                    due: "",
                    status: "agreed",
                  },
            ],
          }),
        );
      },
      pair: () => ok('{"answer": "yes"}'),
      tldr: () => ok("Speaker 1 hands the release notes to You."),
    });
    const progress: { step: number; total: number }[] = [];

    const result = await providerOf(model).summarize(
      request({ lines: transcript(40), onProgress: (step) => progress.push(step) }),
    );

    const partSteps = model.steps.filter((step) => isPart(step));
    expect(partSteps.map((step) => refsOf(step).length)).toEqual([40, 20, 20]);
    expect(partSteps[1]!.user).toContain("part 1 of 2");
    expect(result).toMatchObject({
      ok: true,
      summary: {
        tldr: "Speaker 1 hands the release notes to You.",
        actionItems: [{ owner: "you", task: "Write the release notes for the hotfix today." }],
        partial: false,
      },
    });
    expect(progress).toEqual([
      { step: 1, total: 3 },
      { step: 2, total: 5 },
      { step: 3, total: 5 },
      { step: 4, total: 5 },
      { step: 5, total: 5 },
    ]);
  });

  test("a part whose reply was cut off is read in halves too: no line lost or read twice", async () => {
    let first = true;
    const model = fakeModel({
      part: (step) => {
        if (!first) return ok(part({}, refsOf(step)[0]));
        first = false;
        return ok(part().slice(0, 40), true);
      },
    });

    const summary = await summaryOf(
      providerOf(model).summarize(request({ lines: transcript(40) })),
    );

    const partSteps = model.steps.filter((step) => isPart(step));
    expect(partSteps.slice(1).flatMap(refsOf)).toEqual(refsOf(partSteps[0]!));
    expect(summary.partial).toBe(false);
  });

  test.each([
    ["no spoken words", [], "noTranscript"],
    ["only blank segments", [{ speaker: "you", startMs: 0, text: "  " }], "noTranscript"],
    ["a greeting", transcript(1, "hello can you hear me"), "tooShort"],
  ] as const)("%s resolves %s without calling the model", async (_, lines, kind) => {
    const model = fakeModel({});

    expect(await providerOf(model).summarize(request({ lines }))).toEqual({
      ok: false,
      failure: { kind },
    });
    expect(model.steps).toEqual([]);
  });

  test.each([
    ["a timed-out step", { ok: false, failure: { kind: "timedOut" } } as const, "timedOut"],
    ["JSON of another shape", ok('{"summary": "fine"}'), "rejected"],
  ])("with no part read, %s resolves %s", async (_, answer, kind) => {
    const model = fakeModel({ part: () => answer });

    expect(await providerOf(model).summarize(request())).toEqual({ ok: false, failure: { kind } });
  });

  test("a meeting where nothing was settled is a summary, not a failure", async () => {
    const model = fakeModel({
      part: () =>
        ok(
          part({
            decisions: [{ evidence: [1], text: "Ship the hotfix today.", status: "rejected" }],
            actions: [
              {
                evidence: [1],
                owner: "You",
                task: "Ship the hotfix today.",
                due: "",
                status: "idea",
              },
            ],
            questions: [{ evidence: [1], text: "Who does the review?", status: "answered" }],
          }),
        ),
    });

    const summary = await summaryOf(providerOf(model).summarize(request()));

    expect(summary).toMatchObject({ tldr: "", decisions: [], actionItems: [], openQuestions: [] });
    expect(summary.topics).toEqual([]);
    // With no checked item there is nothing to title or write a paragraph from.
    expect(model.steps).toHaveLength(2);
  });

  describe("a failed step", () => {
    test("in one part leaves that part out and marks the summary partial", async () => {
      const model = fakeModel({
        part: (step, index) =>
          index === 1
            ? { ok: false, failure: { kind: "timedOut" } }
            : ok(
                part(
                  { topics: [{ start: refsOf(step)[0]!, title: `Subject ${index}` }] },
                  refsOf(step)[0],
                ),
              ),
      });

      const summary = await summaryOf(
        providerOf(model).summarize(request({ lines: transcript(1200), title: "generate" })),
      );

      expect(summary.partial).toBe(true);
      expect(summary.decisions).toHaveLength(1);
      expect(summary.tldr).toBe("The hotfix ships today.");
    });

    test("that returns JSON of another shape is left out the same way", async () => {
      const model = fakeModel({
        part: (step, index) => (index === 0 ? ok("[]") : ok(part({}, refsOf(step)[0]))),
      });

      const summary = await summaryOf(
        providerOf(model).summarize(request({ lines: transcript(1200), title: "generate" })),
      );

      expect(summary.partial).toBe(true);
      expect(summary.actionItems).toHaveLength(1);
    });

    test("in the pair check, the TL;DR or the title costs only that step", async () => {
      const failed = { ok: false, failure: { kind: "timedOut" } } as const;
      const model = fakeModel({ pair: () => failed, tldr: () => failed, title: () => failed });

      const summary = await summaryOf(
        providerOf(model).summarize(request({ lines: transcript(1200), title: "generate" })),
      );

      expect(summary).toMatchObject({ tldr: "", title: null, partial: false });
      expect(summary.decisions).toHaveLength(1);
    });
  });

  test("a part has as much room for decisions as a meeting read whole", async () => {
    const whole = fakeModel({});
    await providerOf(whole).summarize(request());
    const parts = fakeModel({});
    await providerOf(parts).summarize(request({ lines: transcript(1200) }));

    const read = parts.steps.filter(isPart);
    expect(read.length).toBeGreaterThan(1);
    expect(read.map(roomFor)).toEqual(read.map(() => roomFor(whole.steps[0]!)));
  });

  test("a promise the cut splits is asked about in the part that has all of it", async () => {
    const plain = fakeModel({});
    await providerOf(plain).summarize(request({ lines: transcript(1200) }));
    const end = refsOf(plain.steps.find(isPart)!).at(-1)!;
    const lines = transcript(1200);
    lines[end - 1]!.text = "I'll draft the venue contract tonight after the call.";
    lines[end + 1]!.text = "I'll send the draft to the lawyer when the numbers are in.";
    const model = fakeModel({});

    await providerOf(model).summarize(request({ lines }));

    const [first, second] = model.steps.filter(isPart);
    expect(refsOf(first!)).toContain(end);
    expect(refsOf(first!)).not.toContain(end + 2);
    expect(commitmentsOf(first!)).not.toContain(end);
    expect(commitmentsOf(second!)).toContain(end);
  });

  test("a meeting read whole is read again for its decisions, and the second read only adds", async () => {
    const model = fakeModel({
      part: () =>
        ok(
          part({
            decisions: [{ evidence: [1], text: "Ship the hotfix today.", status: "final" }],
            actions: [
              {
                evidence: [2],
                owner: "Speaker 1",
                task: "Write the hotfix release notes.",
                due: "",
                status: "agreed",
              },
            ],
          }),
        ),
      decisions: () =>
        ok(
          JSON.stringify({
            decisions: [
              { evidence: [1], text: "The hotfix ships today after the review.", status: "final" },
              { evidence: [2], text: "Speaker 1 writes the release notes.", status: "final" },
              { evidence: [5], text: "The review happens before the hotfix.", status: "final" },
            ],
          }),
        ),
    });

    const summary = await summaryOf(providerOf(model).summarize(request()));

    expect(summary.decisions.map(({ text }) => text)).toEqual([
      "Ship the hotfix today.",
      "The review happens before the hotfix.",
    ]);
    expect(model.steps[1]!.user).toContain("[5]");
  });

  test("a meeting read in parts is not read again for its decisions", async () => {
    const model = fakeModel({});

    await providerOf(model).summarize(request({ lines: transcript(1200) }));

    expect(
      model.steps.filter(
        (step) => Object.keys(step.jsonSchema?.properties ?? {}).join() === "decisions",
      ),
    ).toEqual([]);
  });

  test("a meeting read in parts is asked once about the lines where one speaker rules", async () => {
    const lines = transcript(1200);
    lines[600]!.text = "Okay. We shut the depot on the twenty-eighth for the stocktake.";
    lines[800]!.text = "Okay, pricing. We have forty minutes left for it.";
    const model = fakeModel({
      decisions: () =>
        ok(
          JSON.stringify({
            decisions: [
              {
                evidence: [601],
                text: "The depot shuts on the twenty-eighth for the stocktake.",
                status: "final",
              },
              { evidence: [801], text: "", status: "none" },
            ],
          }),
        ),
    });

    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

    const [rulings, ...more] = model.steps.filter(isRulings);
    expect(more).toEqual([]);
    expect(decisionsAsked(rulings!)).toEqual({ enum: [601, 801], minItems: 2, maxItems: 2 });
    expect(rulings!.user).toContain("[600]");
    expect(rulings!.user).not.toContain("[599]");
    expect(summary.decisions.map(({ text }) => text)).toContain(
      "The depot shuts on the twenty-eighth for the stocktake.",
    );
  });

  test("a ruling beside a decision the parts already hold is not asked about again", async () => {
    const lines = transcript(1200);
    lines[2]!.text = "Okay. We shut the depot on the twenty-eighth for the stocktake.";
    const model = fakeModel({});

    await providerOf(model).summarize(request({ lines }));

    expect(model.steps.filter(isRulings)).toEqual([]);
  });

  test("a ruling the model words with a number nobody said is dropped", async () => {
    const lines = transcript(1200);
    lines[600]!.text = "Okay. We shut the depot on the twenty-eighth for the stocktake.";
    const model = fakeModel({
      decisions: () =>
        ok(
          JSON.stringify({
            decisions: [{ evidence: [601], text: "The depot shuts for 14 days.", status: "final" }],
          }),
        ),
    });

    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

    expect(summary.decisions.map(({ text }) => text)).not.toContain("The depot shuts for 14 days.");
  });

  test("a ruling that only closes a matter is dropped", async () => {
    const lines = transcript(1200);
    lines[600]!.text = "Okay. Kiln pricing done. That is the first time in three seasons.";
    const model = fakeModel({
      decisions: () =>
        ok(
          JSON.stringify({
            decisions: [{ evidence: [601], text: "Kiln pricing done.", status: "final" }],
          }),
        ),
    });

    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

    expect(model.steps.filter(isRulings)).toHaveLength(1);
    expect(summary.decisions.map(({ text }) => text)).not.toContain("Kiln pricing done.");
  });

  test("a meeting read whole has no rulings step", async () => {
    const lines = transcript(10);
    lines[6]!.text = "Okay. We shut the depot on the twenty-eighth for the stocktake.";
    const model = fakeModel({});

    await providerOf(model).summarize(request({ lines }));

    expect(model.steps.filter(isRulings)).toEqual([]);
  });

  test("when the run's time is spent, the parts not yet read are left out", async () => {
    let clock = 0;
    const model = fakeModel({});
    const provider = createGemmaSummaryProvider({
      generate: async (step) => {
        clock += 60_000;
        return model.generate(step);
      },
      tokens: estimateTokens,
      now: () => clock,
      budgetMs: 100_000,
    });

    const summary = await summaryOf(
      provider.summarize(request({ lines: transcript(1200), title: "generate" })),
    );

    // Two parts fit in the time; the pair check, the TL;DR and the title are not started.
    expect(model.steps.map(isPart)).toEqual([true, true]);
    expect(summary).toMatchObject({ partial: true, tldr: "", title: null });
    expect(summary.decisions).toHaveLength(1);
  });

  test("the run's time stops the step in flight and keeps the parts already read", async () => {
    const model = fakeModel({});
    let steps = 0;
    const provider = createGemmaSummaryProvider({
      generate: (step) =>
        ++steps === 1
          ? model.generate(step)
          : new Promise((_, reject) => {
              step.signal.addEventListener("abort", () => reject(step.signal.reason));
            }),
      tokens: estimateTokens,
      budgetMs: 200,
    });

    const summary = await summaryOf(provider.summarize(request({ lines: transcript(1200) })));

    expect(steps).toBe(2);
    expect(summary).toMatchObject({ partial: true, tldr: "" });
    expect(summary.decisions).toHaveLength(1);
  });

  test("a TL;DR that states a number the items do not is asked for again, then left empty", async () => {
    const answers = ["The hotfix ships on March 14.", "The hotfix ships today."];
    const retried = fakeModel({ tldr: (attempt) => ok(answers[attempt]!) });

    expect((await summaryOf(providerOf(retried).summarize(request()))).tldr).toBe(
      "The hotfix ships today.",
    );
    expect(retried.steps.slice(3).map(({ temperature }) => temperature)).toEqual([0, 0.7]);

    const invented = fakeModel({ tldr: () => ok("The hotfix ships on March 14.") });
    expect((await summaryOf(providerOf(invented).summarize(request()))).tldr).toBe("");
  });

  test("an abort rejects with the signal's reason and takes no further step", async () => {
    const controller = new AbortController();
    const reason = new Error("stopped");
    const model = fakeModel({
      part: () => {
        controller.abort(reason);
        throw new DOMException("aborted", "AbortError");
      },
    });

    await expect(
      providerOf(model).summarize(request({ signal: controller.signal, title: "generate" })),
    ).rejects.toBe(reason);
    expect(model.steps).toHaveLength(1);
  });

  test("a broken model rejects with its error", async () => {
    const broken = new Error("The transform model stopped unexpectedly.");
    const provider = createGemmaSummaryProvider({
      generate: async () => {
        throw broken;
      },
      tokens: estimateTokens,
    });

    await expect(provider.summarize(request())).rejects.toBe(broken);
  });

  test("names the language most of the meeting is in, or the one the request gives", async () => {
    const polish = transcript(
      10,
      "no dobra to ja się tym zajmę ale nie wiem czy już jest gotowe na piątek",
    );
    const detected = fakeModel({ part: () => ok(aTaskForFriday) });
    const summary = await summaryOf(
      providerOf(detected).summarize(request({ lines: polish, title: "generate" })),
    );
    expect(summary.language).toBe("pl");
    // The cited line is You saying "to ja się tym zajmę", so the task is theirs.
    expect(summary.actionItems).toMatchObject([{ owner: "you", due: "na piątek" }]);
    for (const step of detected.steps) expect(step.user).toContain("in Polish");

    const given = fakeModel({ part: () => ok(aTaskForFriday) });
    await providerOf(given).summarize(request({ lines: polish, language: "de" }));
    expect(given.steps[0]!.user).toContain("in German");

    const unknown = fakeModel({});
    await providerOf(unknown).summarize(request({ lines: transcript(10, "mhm ".repeat(30)) }));
    expect(unknown.steps[0]!.user).toContain("in the language of the transcript");
  });
});

describe("generateTitle", () => {
  test("retries a title outside 3 to 6 words, warmer each time", async () => {
    const answers = ["Plan", 'title: "The Q3 Budget and Hiring Plan."'];
    const model = fakeModel({ title: (attempt) => ok(answers[attempt] ?? "") });
    const provider = createGemmaSummaryProvider({
      generate: model.generate,
      tokens: estimateTokens,
    });

    const result = await provider.generateTitle(request());

    expect(result).toEqual({ ok: true, title: "The Q3 Budget and Hiring Plan" });
    expect(model.steps.map(({ temperature }) => temperature)).toEqual([0, 0.7]);
  });

  test("after three tries it keeps the first usable title", async () => {
    const model = fakeModel({ title: (attempt) => ok(attempt === 0 ? "" : "Budget") });
    const provider = createGemmaSummaryProvider({
      generate: model.generate,
      tokens: estimateTokens,
    });

    expect(await provider.generateTitle(request())).toEqual({ ok: true, title: "Budget" });
    expect(model.steps).toHaveLength(3);
  });

  test("a title in another language than the meeting is asked for again", async () => {
    const answers = ["The plan for the search endpoint", "Plan na endpoint wyszukiwania"];
    const model = fakeModel({ title: (attempt) => ok(answers[attempt] ?? "") });
    const provider = createGemmaSummaryProvider({
      generate: model.generate,
      tokens: estimateTokens,
    });

    expect(await provider.generateTitle(request({ language: "pl" }))).toEqual({
      ok: true,
      title: "Plan na endpoint wyszukiwania",
    });
    const english = fakeModel({ title: () => ok("The plan for the search endpoint") });
    const always = createGemmaSummaryProvider({
      generate: english.generate,
      tokens: estimateTokens,
    });
    expect(await always.generateTitle(request({ language: "pl" }))).toEqual({
      ok: true,
      title: "The plan for the search endpoint",
    });
  });

  test("three empty answers are rejected", async () => {
    const model = fakeModel({ title: () => ok("title:") });
    const provider = createGemmaSummaryProvider({
      generate: model.generate,
      tokens: estimateTokens,
    });

    expect(await provider.generateTitle(request())).toEqual({
      ok: false,
      failure: { kind: "rejected" },
    });
  });

  test("a short meeting grounds the title on its whole transcript", async () => {
    const model = fakeModel({});
    const provider = createGemmaSummaryProvider({
      generate: model.generate,
      tokens: estimateTokens,
    });

    await provider.generateTitle(request({ notes: "hotfix 4.12.1" }));

    expect(model.steps[0]!.user).toContain("<transcript>");
    expect(model.steps[0]!.user.match(/You: we agreed/g)).toHaveLength(5);
    expect(model.steps[0]!.user).toContain("hotfix 4.12.1");
  });
});

describe("cleanTitle", () => {
  test.each([
    ["title: Q3 Budget Review", "Q3 Budget Review"],
    ["Title:\nPlanowanie promocji Black Week", "Planowanie promocji Black Week"],
    ['## "Launch Plan Decisions."', "Launch Plan Decisions"],
    ['<field name="title">\nBooking Flow Updates\n</field>', "Booking Flow Updates"],
    ["tytuł: „Przejście na Wplatomat24”", "Przejście na Wplatomat24"],
    ["Version 4.12.1 Hotfix", "Version 4.12.1 Hotfix"],
  ])("%j becomes %j", (raw, title) => {
    expect(cleanTitle(raw)).toBe(title);
  });

  test("caps the title at 120 characters", () => {
    expect(cleanTitle("word ".repeat(60))).toHaveLength(119);
  });
});

const tokens = (line: string) => line.length;

describe("balancedLineChunks", () => {
  test("packs whole lines into the fewest chunks of about equal size", () => {
    const lines = Array.from({ length: 10 }, () => "x".repeat(99));

    expect(balancedLineChunks(lines, tokens, 450).map((chunk) => chunk.length)).toEqual([3, 3, 4]);
  });

  test("never leaves a few lines over as a chunk of their own", () => {
    const lines = Array.from({ length: 61 }, () => "x".repeat(99));

    const chunks = balancedLineChunks(lines, tokens, 1000);

    expect(chunks).toHaveLength(Math.ceil((61 * 100) / 1000));
    expect(chunks.flat()).toEqual(lines);
  });

  test("a meeting fits whole with the user's notes counted", () => {
    const line = "x".repeat(299);

    // 299 characters estimate 100 tokens, plus one for the line break.
    const fitting = Array(Math.floor(WHOLE_TOKENS / 101)).fill(line);
    expect(fitsWhole(fitting, "", estimateTokens)).toBe(true);
    expect(fitsWhole(fitting, line, estimateTokens)).toBe(false);
    expect(fitsWhole([...fitting, line], "", estimateTokens)).toBe(false);
  });
});

const isAgreed = (step: Step) => "status" in (step.jsonSchema?.properties ?? {});

describe("a proposal two others accept", () => {
  const said = [
    ...Array.from(
      { length: 4 },
      () => "s1: The printer on the second floor is out of toner again.",
    ),
    "you: I would keep Tuesday and Thursday as the office days.",
    "s1: Tuesday and Thursday works for me.",
    "s2: Me too.",
    ...Array.from({ length: 30 }, () => "s2: The plant in the kitchen needs more water."),
  ];
  const lines = said.map((line, index): TranscriptLine => {
    const [speaker, text] = line.split(/: (.*)/s);
    return { speaker: speaker!, startMs: index * 5000, text: text! };
  });
  const officeDays = '{"status":"final","text":"The office days are Tuesday and Thursday."}';

  test("is asked about when no decision cites it, with the lines around it, and cites the exchange", async () => {
    const model = fakeModel({
      part: () => ok(part({ decisions: [], actions: [], questions: [] })),
      agreed: () => ok(officeDays),
    });

    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

    const asked = model.steps.filter(isAgreed);
    expect(asked).toHaveLength(1);
    expect(asked[0]!.user).toContain("In lines 5 to 7 the participants accept a proposal.");
    expect(asked[0]!.user).toContain("[1] Speaker 1: The printer");
    expect(asked[0]!.user).toContain("[9] Speaker 2: The plant");
    expect(asked[0]!.user).not.toContain("[10]");
    expect(summary.decisions).toMatchObject([
      { text: "The office days are Tuesday and Thursday.", evidence: [5, 6] },
    ]);
  });

  test("is not asked about when a decision already cites it", async () => {
    const model = fakeModel({
      part: () =>
        ok(
          part({
            decisions: [
              { evidence: [6], text: "Office days are Tuesday and Thursday.", status: "final" },
            ],
            actions: [],
            questions: [],
          }),
        ),
      agreed: () => ok(officeDays),
    });

    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

    expect(model.steps.filter(isAgreed)).toEqual([]);
    expect(summary.decisions.map(({ text }) => text)).toEqual([
      "Office days are Tuesday and Thursday.",
    ]);
  });

  test("adds nothing when the model says nothing was agreed, or agrees on what the lines do not say", async () => {
    const answers = [
      '{"status":"none","text":""}',
      '{"status":"final","text":"The budget is 40 thousand."}',
    ];
    for (const answer of answers) {
      const model = fakeModel({
        part: () => ok(part({ decisions: [], actions: [], questions: [] })),
        agreed: () => ok(answer),
      });

      const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

      expect(summary.decisions).toEqual([]);
    }
  });
});

const spoken = (said: readonly string[]) =>
  said.map((line, index): TranscriptLine => {
    const [speaker, text] = line.split(/: (.*)/s);
    return { speaker: speaker!, startMs: index * 5000, text: text! };
  });

const staleAs = (text: string) => () =>
  ok(part({ decisions: [{ evidence: [1], text, status: "final" }], actions: [], questions: [] }));
const stale = staleAs("The fair stand opens on the seventh of June.");
const isCorrection = (step: Step) => step.user.includes("replaces a date or an amount");

describe("a decision a later line corrects", () => {
  const lines = spoken([
    "you: Okay, the fair stand opens on the seventh of June, that is settled.",
    ...Array.from({ length: 8 }, () => "s2: The plant in the kitchen needs more water."),
    "s1: The printer for the fair stand banners is away that week.",
    "you: Then the fair stand opens on the fourteenth not the seventh.",
    ...Array.from({ length: 20 }, () => "s2: The plant in the kitchen needs more water."),
  ]);
  test("is dropped, and the model is asked once for the decision as it stands", async () => {
    const model = fakeModel({
      part: stale,
      agreed: () => ok('{"status":"final","text":"The fair stand opens on the 14 of June."}'),
    });

    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

    const asked = model.steps.filter(isCorrection);
    expect(asked).toHaveLength(1);
    expect(asked[0]!.user).toContain("In line 11 a speaker replaces");
    expect(asked[0]!.user).toContain('"The fair stand opens on the seventh of June."');
    expect(summary.decisions).toMatchObject([
      { text: "The fair stand opens on the 14 of June.", evidence: [1, 11] },
    ]);
  });

  test("written with the old number once in digits takes the new number without a step", async () => {
    const model = fakeModel({ part: staleAs("The fair stand opens on the 7 of June.") });

    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

    expect(model.steps.filter(isCorrection)).toEqual([]);
    expect(summary.decisions).toMatchObject([
      { text: "The fair stand opens on the 14 of June.", evidence: [1, 11] },
    ]);
  });

  test("stays dropped when the model repeats the old value or says nothing", async () => {
    for (const answer of [
      '{"status":"final","text":"The fair stand opens on the 7 of June."}',
      '{"status":"none","text":""}',
    ]) {
      const model = fakeModel({ part: stale, agreed: () => ok(answer) });

      const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

      expect(summary.decisions).toEqual([]);
    }
  });

  test("is not asked about when a decision already states the new value", async () => {
    const model = fakeModel({
      part: () =>
        ok(
          part({
            decisions: [
              { evidence: [1], text: "The fair stand opens on the 7 of June.", status: "final" },
              { evidence: [11], text: "The fair stand opens on the 14.", status: "final" },
            ],
            actions: [],
            questions: [],
          }),
        ),
    });

    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

    expect(model.steps.filter(isCorrection)).toEqual([]);
    expect(summary.decisions.map(({ text }) => text)).toEqual(["The fair stand opens on the 14."]);
  });
});

describe("a name a later line replaces", () => {
  const lines = spoken([
    "you: Okay, the printer for the fair stand is Brightway, that is settled.",
    ...Array.from({ length: 8 }, () => "s2: The plant in the kitchen needs more water."),
    "s1: Not Brightway. The printer for the fair stand is Coppergate.",
    ...Array.from({ length: 20 }, () => "s2: The plant in the kitchen needs more water."),
  ]);

  test("is asked about when a decision was made with the old name", async () => {
    const model = fakeModel({
      part: staleAs("The printer for the fair stand is Brightway."),
      agreed: () => ok('{"status":"final","text":"The printer for the fair stand is Coppergate."}'),
    });

    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));

    expect(model.steps.filter(isCorrection)).toHaveLength(1);
    expect(summary.decisions.map(({ text }) => text)).toEqual([
      "The printer for the fair stand is Coppergate.",
    ]);
  });

  test("costs no step when no decision holds the old name", async () => {
    const model = fakeModel({});

    await summaryOf(providerOf(model).summarize(request({ lines })));

    expect(model.steps.filter(isCorrection)).toEqual([]);
  });
});

const english = () =>
  ok(
    part(
      {
        decisions: [
          {
            evidence: [13],
            text: "We ship the blue kiln to the Leeds studio on the 14.",
            status: "final",
          },
        ],
        actions: [],
        questions: [],
      },
      13,
    ),
  );
const isRewrite = (step: Step) => step.user.includes("Write it again in");

describe("an item written in another language than the meeting's", () => {
  const lines = spoken([
    ...Array.from(
      { length: 12 },
      () => "s1: Drukarka na drugim piętrze znowu nie ma tonera i nikt tego nie zgłosił.",
    ),
    "you: Okay, we ship the blue kiln to the Leeds studio on the 14, that is settled.",
    ...Array.from(
      { length: 12 },
      () => "s2: Kwiatek w kuchni potrzebuje więcej wody, bo znowu usycha.",
    ),
  ]);
  const decisionsWith = async (rewrite: string) => {
    const model = fakeModel({
      part: english,
      rewrite: () => ok(rewrite),
      tldr: () => ok("Niebieski piec jedzie do pracowni w Leeds czternastego."),
    });
    const summary = await summaryOf(providerOf(model).summarize(request({ lines })));
    return {
      asked: model.steps.filter(isRewrite),
      texts: summary.decisions.map(({ text }) => text),
    };
  };

  test("is written again in the meeting's language, once", async () => {
    const { asked, texts } = await decisionsWith(
      "Wysyłamy niebieski piec do pracowni w Leeds 14 czerwca rano.",
    );

    expect(asked).toHaveLength(1);
    expect(asked[0]!.user).toContain("Write it again in Polish.");
    expect(asked[0]!.user).not.toContain("keep them too");
    expect(asked[0]!.user).toContain("We ship the blue kiln to the Leeds studio on the 14.");
    expect(texts).toEqual(["Wysyłamy niebieski piec do pracowni w Leeds 14 czerwca rano."]);
  });

  test("stays as it was when the rewrite is still foreign, changes a number or is empty", async () => {
    for (const rewrite of [
      "We send the blue kiln to the studio in Leeds on the 14.",
      "Wysyłamy niebieski piec do pracowni w Leeds 15 czerwca rano.",
      "",
    ]) {
      const { texts } = await decisionsWith(rewrite);

      expect(texts).toEqual(["We ship the blue kiln to the Leeds studio on the 14."]);
    }
  });

  test("keeps a word the team says inside sentences of the meeting's language", async () => {
    const said = spoken([
      ...Array.from(
        { length: 12 },
        () => "s1: Ten rollback na produkcji znowu zajął nam pół dnia i nikt tego nie zgłosił.",
      ),
      "you: Okay, we ship the rollback script to the Leeds studio on the 14, that is settled.",
      ...Array.from(
        { length: 12 },
        () => "s2: Kwiatek w kuchni potrzebuje więcej wody, bo znowu usycha.",
      ),
    ]);
    const decision = "We ship the rollback script to the Leeds studio on the 14.";
    const rewritten = async (rewrite: string) => {
      const model = fakeModel({
        part: () =>
          ok(
            part(
              {
                decisions: [{ evidence: [13], text: decision, status: "final" }],
                actions: [],
                questions: [],
              },
              13,
            ),
          ),
        rewrite: () => ok(rewrite),
        tldr: () => ok("Skrypt jedzie do pracowni w Leeds czternastego."),
      });
      const summary = await summaryOf(providerOf(model).summarize(request({ lines: said })));
      return {
        asked: model.steps.filter(isRewrite),
        texts: summary.decisions.map(({ text }) => text),
      };
    };

    const kept = await rewritten("Wysyłamy skrypt rollbacku do pracowni w Leeds 14 rano.");
    expect(kept.asked[0]!.user).toContain("keep them too: rollback.");
    expect(kept.texts).toEqual(["Wysyłamy skrypt rollbacku do pracowni w Leeds 14 rano."]);

    const lost = await rewritten("Wysyłamy skrypt wycofania zmian do pracowni w Leeds 14 rano.");
    expect(lost.texts).toEqual([decision]);
  });

  test("an item in the meeting's language costs no step", async () => {
    const model = fakeModel({});

    await summaryOf(providerOf(model).summarize(request()));

    expect(model.steps.filter(isRewrite)).toEqual([]);
  });
});
