// Runs the Gemma summary provider over the synthetic meetings in test-fixtures/meetings and prints a
// score table against each fixture's answer key, with the spread over runs.
//
//   node packages/cleanup/scripts/summary-eval.mts [fixture ...] [--runs 3] [--model <gguf>] [--out <dir>] [--judge]
//   node packages/cleanup/scripts/summary-eval.mts en-30=<meeting dir>/transcript.ndjson
//   node packages/cleanup/scripts/summary-eval.mts --rescore <dir>
//
// With no fixtures it runs every keyed fixture. `fixture=path` scores an app transcript from a verify
// run against that fixture's key, reading speaker names from the `meeting.json` beside it.
// --rescore scores the run records (`*.json`) or rendered summaries (`*.md`) already in a folder.
// --judge asks Claude whether each unmatched item is supported by the transcript. It needs
// ANTHROPIC_API_KEY, sends only the synthetic fixtures, and never gates a change.
// Traps are keyword matches: read the flagged lines.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

import { createGemmaSummaryProvider, estimateTokens } from "../src/summary/gemma.ts";
import { renderSummaryMarkdown } from "../src/summary/markdown.ts";
import type { Speaker, TranscriptLine } from "../src/summary/provider.ts";
import { createTransformEngine } from "../src/transform/engine.ts";
import {
  fromMarkdown,
  fromSummary,
  type Key,
  type Metrics,
  type Output,
  parseFixtureText,
  parseTranscriptNdjson,
  type Scored,
  scoreOutput,
  spreadCells,
} from "./summary-score.mts";

const FIXTURES = new URL("../../../test-fixtures/meetings/", import.meta.url).pathname;
const DEFAULT_MODEL = join(
  homedir(),
  "Library/Caches/Voice Development/test-models/gemma-4-E2B-it-Q4_K_M.gguf",
);
const JUDGE_MODEL = "claude-sonnet-5-5";

const keyedFixtures = () =>
  readdirSync(FIXTURES)
    .filter((file) => file.endsWith(".key.json"))
    .map((file) => file.replace(/\.key\.json$/, ""))
    .toSorted();
const readKey = (fixture: string) =>
  JSON.parse(readFileSync(join(FIXTURES, `${fixture}.key.json`), "utf8")) as Key;

type Input = {
  name: string;
  fixture: string;
  lines: TranscriptLine[];
  speakers: Speaker[];
  owners: Speaker[];
  notes: string;
  synthetic: boolean;
};

function readInput(arg: string): Input {
  const split = arg.indexOf("=");
  if (split === -1) {
    const parsed = parseFixtureText(readFileSync(join(FIXTURES, `${arg}.txt`), "utf8"));
    return {
      name: arg,
      fixture: arg,
      ...parsed,
      owners: parsed.speakers,
      notes: readKey(arg).notes,
      synthetic: true,
    };
  }
  const fixture = arg.slice(0, split);
  const path = arg.slice(split + 1);
  const meetingFile = join(dirname(path), "meeting.json");
  const meeting = existsSync(meetingFile)
    ? (JSON.parse(readFileSync(meetingFile, "utf8")) as {
        speakers?: { id: string; label: string; name: string | null }[];
        notes?: unknown;
      })
    : {};
  const parsed = parseTranscriptNdjson(readFileSync(path, "utf8"), meeting.speakers);
  // The model sees speaker names; the key names owners by the label the app stored.
  const owners = parsed.speakers.map((speaker) => ({
    ...speaker,
    label: meeting.speakers?.find(({ id }) => id === speaker.id)?.label ?? speaker.label,
  }));
  return {
    name: `${fixture}@app`,
    fixture,
    ...parsed,
    owners,
    notes: typeof meeting.notes === "string" ? meeting.notes : "",
    synthetic: false,
  };
}

type Step = { ms: number; promptTokens: number; outputTokens: number; truncated: boolean };
type Run = {
  name: string;
  fixture: string;
  run: number;
  totalMs: number;
  steps: Step[];
  output: Output | null;
  failure?: string;
  unsupported?: number;
};

async function judge(input: Input, extras: readonly string[]): Promise<number> {
  if (extras.length === 0) return 0;
  const transcript = input.lines
    .map(
      ({ speaker, text }) => `${input.speakers.find(({ id }) => id === speaker)?.label}: ${text}`,
    )
    .join("\n");
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: JUDGE_MODEL,
      max_tokens: 4000,
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              labels: {
                type: "array",
                items: {
                  type: "object",
                  properties: { item: { type: "integer" }, supported: { type: "boolean" } },
                  required: ["item", "supported"],
                  additionalProperties: false,
                },
              },
            },
            required: ["labels"],
            additionalProperties: false,
          },
        },
      },
      messages: [
        {
          role: "user",
          content: [
            "Below is a meeting transcript and numbered items a summarizer extracted from it as decisions or action items.",
            "For each item, say whether the transcript supports it: the meeting really agreed it, or someone really committed to it.",
            "An idea that was only floated, rejected, reversed, left open, or an instruction quoted inside the meeting is not supported.",
            "",
            "<transcript>",
            transcript,
            "</transcript>",
            "",
            ...extras.map((text, index) => `${index + 1}. ${text}`),
          ].join("\n"),
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`judge: HTTP ${response.status} ${await response.text()}`);
  const message = (await response.json()) as {
    stop_reason: string;
    content: { type: string; text?: string }[];
  };
  if (message.stop_reason !== "end_turn")
    throw new Error(`judge: stopped on ${message.stop_reason}`);
  const text = message.content.find(({ type }) => type === "text")?.text ?? "";
  const { labels } = JSON.parse(text) as { labels: { item: number; supported: boolean }[] };
  return labels.filter(({ supported }) => !supported).length;
}

function printRun(run: Run, scored: Scored) {
  const misses = [
    ...scored.decisions.filter(({ hit }) => !hit).map(({ id }) => `missed ${id}`),
    ...scored.actions.filter(({ hit }) => !hit).map(({ id }) => `missed ${id}`),
    ...scored.actions
      .filter(({ hit, ownerOk }) => hit && !ownerOk)
      .map(({ id, owners }) => `${id} owner ${owners.join("|")}`),
  ];
  console.log(`${run.name} run ${run.run}: ${misses.join("; ") || "all key items found"}`);
  for (const trap of scored.traps) {
    for (const text of trap.taken) console.log(`  trap ${trap.id} (${trap.kind}): ${text}`);
    for (const text of trap.guarded) console.log(`  guarded ${trap.id} (${trap.kind}): ${text}`);
  }
  for (const text of scored.extras) console.log(`  extra: ${text}`);
  for (const text of scored.offLanguage) console.log(`  language ${text}`);
}

const seconds = (ms: number) => (ms / 1000).toFixed(1);

function printTable(runs: readonly Run[], scores: ReadonlyMap<Run, Metrics>) {
  const header = [
    "fixture",
    "runs",
    "decisions",
    "actions",
    "owners",
    "due",
    "evidence ≤60 s",
    "open q",
    "traps taken",
    "unmatched",
    "unsupported",
    "language",
    "total s",
    "steps, slowest s",
  ];
  const rows = [...new Set(runs.map(({ name }) => name))].map((name) => {
    const all = runs.filter((run) => run.name === name);
    const ok = all.filter((run) => scores.has(run));
    const runsCell = ok.length === all.length ? `${all.length}` : `${ok.length}/${all.length} ok`;
    if (ok.length === 0) return header.map((_, index) => [name, runsCell][index] ?? "-");
    const cells = spreadCells(ok.map((run) => scores.get(run)!));
    const totals = ok.map(({ totalMs }) => totalMs).toSorted((a, b) => a - b);
    const timed = totals[0]! > 0;
    const median = totals[Math.floor(totals.length / 2)]!;
    const judged = ok.flatMap(({ unsupported }) =>
      unsupported === undefined ? [] : [unsupported],
    );
    return [
      name,
      runsCell,
      cells.decisions,
      cells.actions,
      cells.owners,
      cells.due,
      cells.evidence,
      cells.openQuestions,
      cells.traps,
      cells.extras,
      judged.length > 0 ? judged.join(" ") : "-",
      cells.language,
      timed
        ? `${seconds(median)}${totals.length > 1 ? ` (${seconds(totals[0]!)}-${seconds(totals.at(-1)!)})` : ""}`
        : "-",
      timed
        ? `${Math.max(...ok.map(({ steps }) => steps.length))}, ${seconds(Math.max(...ok.flatMap(({ steps }) => steps.map(({ ms }) => ms))))}`
        : "-",
    ];
  });
  console.log();
  for (const row of [header, header.map(() => "---"), ...rows])
    console.log(`| ${row.join(" | ")} |`);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    model: { type: "string", default: DEFAULT_MODEL },
    out: { type: "string", default: `/tmp/voice-summary-eval/${Date.now()}` },
    rescore: { type: "string" },
    runs: { type: "string", default: "1" },
    judge: { type: "boolean", default: false },
  },
});

const runs: Run[] = [];
const scores = new Map<Run, Metrics>();
const score = (run: Run) => {
  if (!run.output) return null;
  const scored = scoreOutput(readKey(run.fixture), run.output);
  scores.set(run, scored.metrics);
  printRun(run, scored);
  return scored;
};

if (values.rescore) {
  const fixtures = keyedFixtures().toSorted((a, b) => b.length - a.length);
  for (const file of readdirSync(values.rescore).toSorted()) {
    const path = join(values.rescore, file);
    if (file.endsWith(".json") && file !== "score.json") {
      const run = JSON.parse(readFileSync(path, "utf8")) as Run;
      if (run.output) runs.push(run);
    } else if (file.endsWith(".md") && !existsSync(path.replace(/\.md$/, ".json"))) {
      const fixture = fixtures.find((id) => file.startsWith(id));
      if (!fixture) continue;
      const markdown = readFileSync(path, "utf8").replace(/^# .*\n+/, "");
      runs.push({
        name: file.replace(/\.md$/, ""),
        fixture,
        run: 1,
        totalMs: 0,
        steps: [],
        output: fromMarkdown(markdown),
      });
    }
  }
  for (const run of runs) score(run);
  printTable(runs, scores);
  process.exit(0);
}

if (values.judge && !process.env.ANTHROPIC_API_KEY) {
  console.error("--judge needs ANTHROPIC_API_KEY");
  process.exit(1);
}
const inputs = (positionals.length > 0 ? positionals : keyedFixtures()).map(readInput);
const runCount = Number(values.runs);
mkdirSync(values.out, { recursive: true });
const engine = createTransformEngine({ modelPath: values.model });
const loadStart = performance.now();
await engine.load();
console.log(
  `model loaded in ${Math.round(performance.now() - loadStart)} ms; output in ${values.out}`,
);

for (const input of inputs) {
  for (let index = 1; index <= runCount; index++) {
    const steps: Step[] = [];
    const provider = createGemmaSummaryProvider({
      tokens: estimateTokens,
      generate: async (request) => {
        const start = performance.now();
        const result = await engine.generate({ ...request, budgetMs: 600_000 });
        steps.push({
          ms: Math.round(performance.now() - start),
          promptTokens: estimateTokens(`${request.system}\n${request.user}`),
          outputTokens: result.ok ? estimateTokens(result.text) : 0,
          truncated: result.ok && result.truncated,
        });
        return result;
      },
    });
    const start = performance.now();
    const result = await provider.summarize({
      lines: input.lines,
      speakers: input.speakers,
      notes: input.notes,
      title: "generate",
      signal: new AbortController().signal,
    });
    const run: Run = {
      name: input.name,
      fixture: input.fixture,
      run: index,
      totalMs: Math.round(performance.now() - start),
      steps,
      output: result.ok ? fromSummary(result.summary, input.lines, input.owners) : null,
      ...(result.ok ? {} : { failure: result.failure.kind }),
    };
    runs.push(run);
    const stem = join(values.out, `${input.name}.run${index}`);
    if (result.ok) {
      const markdown = renderSummaryMarkdown(result.summary, input.speakers);
      writeFileSync(`${stem}.md`, `# ${result.summary.title ?? ""}\n\n${markdown}`);
      const scored = score(run)!;
      if (values.judge && input.synthetic) run.unsupported = await judge(input, scored.extras);
    } else {
      console.log(
        `${input.name} run ${index}: failed ${result.failure.kind} after ${run.totalMs} ms`,
      );
    }
    writeFileSync(`${stem}.json`, JSON.stringify({ ...run, summary: result }, null, 2));
  }
}
writeFileSync(
  join(values.out, "score.json"),
  JSON.stringify(
    runs.map((run) => ({ ...run, metrics: scores.get(run) ?? null })),
    null,
    2,
  ),
);
printTable(runs, scores);
await engine.dispose();
