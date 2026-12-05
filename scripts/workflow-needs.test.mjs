import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const workflows = fileURLToPath(new URL("../.github/workflows/", import.meta.url));
const statusFunction = /\b(always|cancelled|failure)\(\)/;
const pinned = /^(\.\/|[\w.-]+\/[\w.-]+(\/[^@\s]+)?@[0-9a-f]{40}$)/;

// A job whose if: has no status function runs only when every job above it succeeded, not
// just the ones it needs. When a needed job keeps running past a skip with a status
// function, the job below it is skipped anyway, as Release's build was on every schedule.
function jobsSkippedPastTheirNeeds(workflow) {
  const jobs = workflow.jobs ?? {};
  const shielded = (name) => statusFunction.test(String(jobs[name]?.if ?? ""));
  return Object.entries(jobs).flatMap(([name, job]) => {
    const needs = [job.needs ?? []].flat();
    return needs.some(shielded) && !shielded(name) ? [name] : [];
  });
}

test("flags a job below a job that runs past a skip", () => {
  const workflow = {
    jobs: {
      stable: { if: "false" },
      nightly: {},
      plan: { needs: ["stable", "nightly"], if: "${{ !cancelled() }}" },
      build: { needs: "plan" },
    },
  };
  assert.deepEqual(jobsSkippedPastTheirNeeds(workflow), ["build"]);
});

// A tag can be moved to new code, so every action and reusable workflow is either local
// or pinned to a full commit SHA, with the tag kept as a trailing comment.
function unpinnedActions(workflow) {
  return Object.values(workflow.jobs ?? {})
    .flatMap((job) => [job].concat(job.steps ?? []))
    .map((jobOrStep) => jobOrStep.uses)
    .filter((uses) => uses !== undefined && !pinned.test(uses));
}

test("flags an action or reusable workflow not pinned to a full commit SHA", () => {
  const workflow = {
    jobs: {
      build: {
        steps: [
          { uses: "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1" },
          { uses: "actions/cache/restore@55cc8345863c7cc4c66a329aec7e433d2d1c52a9" },
          { uses: "./.github/actions/local" },
          { uses: "actions/setup-node@v4" },
          { uses: "actions/checkout@3d3c42e" },
          { run: "true" },
        ],
      },
      shared: { uses: "owner/repo/.github/workflows/shared.yml@main" },
      local: { uses: "./.github/workflows/local.yml" },
    },
  };
  assert.deepEqual(unpinnedActions(workflow), [
    "actions/setup-node@v4",
    "actions/checkout@3d3c42e",
    "owner/repo/.github/workflows/shared.yml@main",
  ]);
});

for (const file of readdirSync(workflows).filter((name) => /\.ya?ml$/.test(name))) {
  test(`${file} jobs run when the jobs they need run`, () => {
    const workflow = parse(readFileSync(new URL(file, `file://${workflows}`), "utf8"));
    assert.deepEqual(jobsSkippedPastTheirNeeds(workflow), []);
  });

  test(`${file} pins every action to a full commit SHA`, () => {
    const workflow = parse(readFileSync(new URL(file, `file://${workflows}`), "utf8"));
    const unpinned = unpinnedActions(workflow);
    assert.deepEqual(
      unpinned,
      [],
      unpinned
        .map(
          (action) => `pin ${action} to a full commit SHA and keep the tag as a trailing comment`,
        )
        .join("\n"),
    );
  });
}
