// The guard runs only in the replay, so rerunning with an existing recording re-checks a changed
// guard without touching the model, and a rerun of the model re-checks a changed model or prompt.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { languageProfiles } from "../src/language.ts";
import { assertPlausibleCleanup, wordSurvival } from "../src/plausibility.ts";
import { CONTEXTS, STYLINGS, type S1Control } from "../src/prompt.ts";
import { createS1Mini, type Generation } from "../src/s1mini.ts";
import { createTransformEngine } from "../src/transform/engine.ts";
import {
  CLEANUP_INSTRUCTION,
  SMART_CLEANUP_VERDICTS,
  SYSTEM_PROMPT,
  userMessage,
} from "../src/transform/prompt.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { runs: { type: "string", default: "3" } },
});
const [mode, modelArg, recordingArg] = positionals;
const runCount = Number(values.runs);
if ((mode !== "s1" && mode !== "gemma") || !modelArg || !recordingArg || !(runCount >= 1))
  throw new Error("usage: calibrate.mts s1|gemma <model.gguf> <recording.jsonl> [--runs N]");
const modelPath: string = modelArg;
const recordingPath: string = recordingArg;

const here = dirname(fileURLToPath(import.meta.url));

async function recorded<Rows extends unknown[]>(record: () => Promise<Rows>): Promise<Rows> {
  if (existsSync(recordingPath)) {
    return readFileSync(recordingPath, "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l)) as Rows;
  }
  const rows = await record();
  writeFileSync(recordingPath, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  return rows;
}

const people = ["maria", "tom", "priya", "lukas", "sofia", "kenji"];
const tasks = [
  "review the pricing page",
  "fix the login bug",
  "draft the release notes",
  "update the onboarding video",
  "check the analytics dashboard",
  "clean up the old feature flags",
  "call the design agency",
];
const days = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const line = (i: number, task: string, day: string) =>
  `${people[i % 6]} will ${task} by ${day} and send a short update to ${people[(i + 1) % 6]} before ${(i % 5) + 1} pm`;
const lines = (count: number) =>
  Array.from({ length: count }, (_, i) => line(i, tasks[i % 7]!, days[i % 5]!)).join(". ");
const generated = {
  varied: `${lines(50)}. and finally call ada on monday.`,
  repetitive: `${Array.from({ length: 50 }, (_, i) => line(i, tasks[0]!, days[0]!)).join(". ")}.`,
  email: `hi team um quick update on the plan for the next two weeks. ${lines(22)}. let me know if any of this does not work for you thanks so much best mateusz`,
};

type Fixture = { name: string } & ({ text: string } | { generate: keyof typeof generated });
type Row = S1Control & { name: string; ms: number; generations: Generation[] };

const inputOf = (f: Fixture) => ("text" in f ? f.text : generated[f.generate]);

async function recordS1(): Promise<Row[]> {
  const fixtures: Fixture[] = JSON.parse(
    readFileSync(join(here, "../fixtures/dictations.json"), "utf8"),
  );
  const s1 = createS1Mini({ modelPath: modelPath });
  await s1.load();
  const rows: Row[] = [];
  for (const fixture of fixtures) {
    for (const context of CONTEXTS) {
      for (const styling of STYLINGS) {
        const t = performance.now();
        const generations = await s1.generate(inputOf(fixture), { styling, context });
        const ms = Math.round(performance.now() - t);
        console.error(`${fixture.name} ${styling} ${context} ${ms} ms`);
        rows.push({ name: fixture.name, styling, context, ms, generations });
      }
    }
  }
  await s1.dispose();
  return rows;
}

async function calibrateS1(): Promise<void> {
  let chunks = 0;
  let rejected = 0;
  const rows = await recorded(recordS1);
  for (const { name, styling, context, ms, generations } of rows) {
    for (const [i, { chunk, output, truncated }] of generations.entries()) {
      let verdict = "accept";
      try {
        assertPlausibleCleanup(chunk, output, truncated);
      } catch (e) {
        verdict = `REJECT ${(e as Error).message}`;
        rejected++;
      }
      chunks++;
      const { multisetRecall, headRecall, tailRecall } = wordSurvival(chunk, output);
      const scores = [multisetRecall, headRecall, tailRecall].map((n) => n.toFixed(2)).join("/");
      const part = generations.length > 1 ? ` ${i + 1}/${generations.length}` : "";
      console.log(
        `${scores}\t${name}${part}\t${styling}\t${context}\t${ms} ms\t${verdict}\n\t${JSON.stringify(output)}`,
      );
    }
  }
  console.log(`${rows.length} rows, ${chunks} chunks, ${rejected} rejected`);
}

type SmartLanguage = keyof typeof SMART_CLEANUP_VERDICTS;
type Verdict = (typeof SMART_CLEANUP_VERDICTS)[SmartLanguage];
const LANGUAGES = Object.keys(SMART_CLEANUP_VERDICTS) as SmartLanguage[];
const SHORT_WORDS = 25;
const SHORT_P50_MS = 800;

type Dictation = {
  name: string;
  text: string;
  expected: string;
  alternatives?: string[];
  kind?: "self-correction" | "code-switch";
  meaning: { keep: (string | string[])[]; drop?: string[]; repair?: string };
};
type Run = { ms: number } & (
  | { text: string; truncated: boolean }
  | { failure: "tooLong" | "timedOut" }
);
type Item = { language: SmartLanguage; name: string; text: string; runs: Run[] };
type Machine = {
  cpu: string;
  memoryBytes: number;
  node: string;
  nodeLlamaCpp: string;
  model: string;
  date: string;
};
type Recording = [Machine, ...Item[]];
type Meaning = { missing: string[]; present: string[]; repairKept: boolean };
type Judgement = Meaning & { ms: number; output: string; rejection: string | undefined };

const dictationsOf = (language: SmartLanguage): Dictation[] =>
  JSON.parse(readFileSync(join(here, `../fixtures/${language}/dictations.json`), "utf8"));
const wordsOf = (text: string) => text.trim().split(/\s+/).length;
const median = (samples: number[]) => samples.toSorted((a, b) => a - b)[samples.length >> 1];

const lettersOnly = (text: string) =>
  ` ${text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;
const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const punctuated = (separator: string | undefined) => /\S/.test(separator ?? "");

const readsAsContrast = (separators: string[], markers: number[]) =>
  punctuated(separators[markers[0]! - 1]) && !punctuated(separators[markers.at(-1)!]);

function keepsRepair(language: SmartLanguage, repair: string, output: string): boolean {
  const words = repair.toLowerCase().normalize("NFC").trim().split(/\s+/);
  const corrections = languageProfiles[language].corrections;
  const markers = words.flatMap((word, i) => (corrections.includes(word) ? [i] : []));
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${words.map(escaped).join("([^\\p{L}\\p{N}]+)")}(?![\\p{L}\\p{N}])`,
    "gu",
  );
  return [...output.toLowerCase().normalize("NFC").matchAll(pattern)].some(
    (match) => markers.length === 0 || !readsAsContrast(match.slice(1), markers),
  );
}

function meaningOf(
  language: SmartLanguage,
  { keep, drop = [], repair }: Dictation["meaning"],
  output: string,
): Meaning {
  const said = lettersOnly(output);
  const has = (phrase: string) => said.includes(lettersOnly(phrase));
  const repairKept = repair !== undefined && keepsRepair(language, repair, output);
  return {
    missing: keep
      .filter((entry) => ![entry].flat().some(has))
      .map((entry) => [entry].flat().join(" or ")),
    present: repairKept ? [] : drop.filter(has),
    repairKept,
  };
}
const holds = ({ missing, present }: Meaning) => missing.length === 0 && present.length === 0;
const describeMeaning = (meaning: Meaning) =>
  [
    ...(holds(meaning) ? ["holds"] : []),
    ...(meaning.missing.length ? [`missing ${meaning.missing.join(", ")}`] : []),
    ...(meaning.present.length ? [`present ${meaning.present.join(", ")}`] : []),
    ...(meaning.repairKept ? ["repair kept verbatim"] : []),
  ].join("; ");

function rejectionOf(
  input: string,
  output: string,
  truncated: boolean,
  language: SmartLanguage,
): string | undefined {
  try {
    assertPlausibleCleanup(input, output, truncated, language);
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
}

async function recordGemma(): Promise<Recording> {
  const engine = createTransformEngine({ modelPath: modelPath });
  await engine.load();
  const generate = async (text: string): Promise<Run> => {
    const t = performance.now();
    const result = await engine.generate({
      system: SYSTEM_PROMPT,
      user: userMessage({ instruction: CLEANUP_INSTRUCTION, text, dictation: true }),
      maxTokens: 1024,
      temperature: 0,
      budgetMs: 60_000,
      signal: new AbortController().signal,
    });
    const ms = Math.round(performance.now() - t);
    return result.ok
      ? { ms, text: result.text, truncated: result.truncated }
      : { ms, failure: result.failure.kind };
  };
  await generate(dictationsOf(LANGUAGES[0]!)[0]!.text);
  const items: Item[] = [];
  for (const language of LANGUAGES) {
    for (const { name, text } of dictationsOf(language)) {
      const runs: Run[] = [];
      for (let i = 1; i <= runCount; i++) {
        runs.push(await generate(text));
        console.error(`${language} ${name} ${i}/${runCount} ${runs.at(-1)!.ms} ms`);
      }
      items.push({ language, name, text, runs });
    }
  }
  await engine.dispose();
  const llamaPackage = new URL("../node_modules/node-llama-cpp/package.json", import.meta.url);
  const machine: Machine = {
    cpu: cpus()[0]!.model,
    memoryBytes: totalmem(),
    node: process.version,
    nodeLlamaCpp: JSON.parse(readFileSync(llamaPackage, "utf8")).version,
    model: basename(modelPath),
    date: new Date().toISOString(),
  };
  return [machine, ...items];
}

function selfCheck(language: SmartLanguage, dictations: Dictation[]): string[] {
  const problems: string[] = [];
  for (const { name, text, expected, alternatives = [], meaning } of dictations) {
    for (const reference of [expected, ...alternatives]) {
      const at = `${language}/${name} ${JSON.stringify(reference)}`;
      const oracle = meaningOf(language, meaning, reference);
      if (!holds(oracle)) problems.push(`${at}: meaning ${describeMeaning(oracle)}`);
      const rejection = rejectionOf(text, reference, false, language);
      if (rejection) problems.push(`${at}: guard rejects, ${rejection}`);
    }
  }
  return problems;
}

function judge(language: SmartLanguage, dictation: Dictation, run: Run): Judgement {
  const output = "failure" in run ? "" : run.text;
  const rejection =
    "failure" in run
      ? `generate ${run.failure}`
      : rejectionOf(dictation.text, run.text, run.truncated, language);
  return { ms: run.ms, output, rejection, ...meaningOf(language, dictation.meaning, output) };
}

type LanguageResult = {
  language: SmartLanguage;
  items: number;
  runs: number;
  shortP50: number | undefined;
  p50: number;
  max: number;
  keyMeaningFailures: number;
  otherMeaningFailures: number;
  falseRejections: number;
  trueRejections: number;
  reasons: string[];
};

function judgeLanguage(language: SmartLanguage, items: Item[]): LanguageResult {
  const dictations = new Map(dictationsOf(language).map((d) => [d.name, d]));
  const judged = items.map((item) => {
    const dictation = dictations.get(item.name)!;
    const judgements = item.runs.map((run) => judge(language, dictation, run));
    console.log(
      `\n${language}/${item.name}\t${dictation.kind ?? "plain"}\t${wordsOf(item.text)} words`,
    );
    for (const j of judgements) {
      const guard = j.rejection ? `REJECT ${j.rejection}` : "accept";
      console.log(
        `\t${j.ms} ms\t${guard}\tmeaning ${describeMeaning(j)}\n\t\t${JSON.stringify(j.output)}`,
      );
    }
    return { dictation, short: wordsOf(item.text) <= SHORT_WORDS, judgements };
  });
  const all = judged.flatMap(({ dictation, short, judgements }) =>
    judgements.map((j) => ({ key: dictation.kind !== undefined, short, holds: holds(j), ...j })),
  );
  const count = (match: (run: (typeof all)[number]) => boolean) => all.filter(match).length;
  const shortP50 = median(all.filter((r) => r.short).map((r) => r.ms));
  const result = {
    language,
    items: items.length,
    runs: all.length,
    shortP50,
    p50: median(all.map((r) => r.ms))!,
    max: Math.max(...all.map((r) => r.ms)),
    keyMeaningFailures: count((r) => r.key && !r.holds),
    otherMeaningFailures: count((r) => !r.key && !r.holds),
    falseRejections: count((r) => r.rejection !== undefined && r.holds),
    trueRejections: count((r) => r.rejection !== undefined && !r.holds),
  };
  const reasons = [
    ...(result.keyMeaningFailures
      ? [`${result.keyMeaningFailures} self-correction or code-switch outputs lost their meaning`]
      : []),
    ...(result.falseRejections
      ? [`the guard rejected ${result.falseRejections} outputs that kept their meaning`]
      : []),
    ...(shortP50 === undefined
      ? [`no dictation of at most ${SHORT_WORDS} words`]
      : shortP50 > SHORT_P50_MS
        ? [`short-dictation p50 ${shortP50} ms is over ${SHORT_P50_MS} ms`]
        : []),
  ];
  return { ...result, reasons };
}

const verdictOf = (result: LanguageResult): Verdict => (result.reasons.length ? "fail" : "pass");

async function calibrateGemma(): Promise<void> {
  const [machine, ...items] = await recorded(recordGemma);
  console.log(JSON.stringify(machine));

  const problems = LANGUAGES.flatMap((language) => {
    const dictations = dictationsOf(language);
    const recordedItems = items.filter((item) => item.language === language);
    const stale = [
      ...dictations
        .filter((d) => !recordedItems.some((item) => item.name === d.name && item.text === d.text))
        .map((d) => `${language}/${d.name}: not in the recording, or recorded with other text`),
      ...recordedItems
        .filter((item) => !dictations.some((d) => d.name === item.name))
        .map((item) => `${language}/${item.name}: recorded but no longer a fixture`),
    ];
    return [...stale, ...selfCheck(language, dictations)];
  });
  if (problems.length) {
    throw new Error(
      `The recording, the meaning oracle or the guard disagrees with the fixtures:\n${problems.join("\n")}`,
    );
  }

  const results = LANGUAGES.map((language) =>
    judgeLanguage(
      language,
      items.filter((item) => item.language === language),
    ),
  );

  console.log(
    "\n| language | items | runs | short p50 ms | p50 ms | max ms | meaning failures (self-correction, code-switch) | meaning failures (other) | guard false rejections | guard true rejections | verdict |",
  );
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const r of results) {
    const cells = [
      r.language,
      r.items,
      r.runs,
      r.shortP50 ?? "-",
      r.p50,
      r.max,
      r.keyMeaningFailures,
      r.otherMeaningFailures,
      r.falseRejections,
      r.trueRejections,
      verdictOf(r),
    ];
    console.log(`| ${cells.join(" | ")} |`);
  }
  for (const r of results) {
    if (r.reasons.length) console.log(`\n${r.language} fails: ${r.reasons.join("; ")}`);
  }

  const mismatches = results
    .filter((r) => verdictOf(r) !== SMART_CLEANUP_VERDICTS[r.language])
    .map(
      (r) =>
        `${r.language} measured ${verdictOf(r)}, SMART_CLEANUP_VERDICTS says ${SMART_CLEANUP_VERDICTS[r.language]}`,
    );
  if (mismatches.length) {
    console.error(`\nVerdicts differ from SMART_CLEANUP_VERDICTS:\n${mismatches.join("\n")}`);
    process.exitCode = 1;
  }
}

await (mode === "s1" ? calibrateS1() : calibrateGemma());
