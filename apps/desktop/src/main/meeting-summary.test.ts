import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as NodePath from "node:path";

import type {
  MeetingSummaryV2,
  SummaryProgress,
  SummaryProvider,
  SummaryResult,
} from "@voice/cleanup/summary";
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";

import {
  renameSpeaker,
  resolveSpeakerTokens,
  type Meeting,
  type MeetingId,
  type Speaker,
  type SpeakerId,
  type Summary,
  type TranscriptEntry,
} from "../shared/meetings.ts";
import { t } from "../shared/i18n/catalog.ts";
import { meetingMarkdown } from "../shared/meeting-markdown.ts";
import { createMeetingSummarizer, STEP_BUDGET_MS, summaryInput } from "./meeting-summary.ts";
import { createMeetingsStore } from "./meetings-store.ts";
import type { GenerateRequest, GenerateResult } from "./transform-model.ts";
import { fixtureText } from "../shared/testing/ui-text.ts";

const MIN = 60_000;
const START = Date.UTC(2026, 9, 31, 9, 0);
const ID = "11111111-1111-4111-8111-111111111111" as MeetingId;

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(NodePath.join(tmpdir(), "voice-meeting-summary-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const transcript: TranscriptEntry[] = [
  {
    kind: "segment",
    id: "a",
    source: "system",
    speakerId: "s1" as SpeakerId,
    startMs: 0,
    endMs: 4000,
    text: "Can you ship the hotfix today?",
  },
  {
    kind: "segment",
    id: "b",
    source: "mic",
    startMs: 5000,
    endMs: 9000,
    text: "Yes, I will.",
  },
  { kind: "marker", marker: "dictated", atMs: 9500 },
  {
    kind: "segment",
    id: "c",
    source: "system",
    speakerId: null,
    startMs: 10_000,
    endMs: 12_000,
    text: "  ",
  },
];

const cited = { evidence: [1] as [number], atMs: 0 };
const summary: MeetingSummaryV2 = {
  version: 2,
  language: "en",
  title: "Hotfix Release Plan",
  tldr: "The hotfix ships today, as Speaker 1 asked.",
  decisions: [{ ...cited, text: "Ship the hotfix today." }],
  actionItems: [
    { evidence: [2], atMs: 5000, owner: "you", task: "Ship the hotfix.", due: null },
    { ...cited, owner: "s1", task: "Tell support.", due: null },
  ],
  openQuestions: [],
  topics: [],
  dropped: 0,
  partial: false,
};

const previous: Summary = {
  markdown: "Old summary.",
  coversUntilMs: 10 * MIN,
};

function meeting(overrides: Partial<Meeting> = {}): Meeting {
  return {
    id: ID,
    title: null,
    createdAt: START,
    spans: [{ startedAt: START, endedAt: START + 30 * MIN }],
    status: { kind: "summarizing", progress: null },
    folderIds: [],
    notes: "ship today",
    summary: { kind: "none" },
    speakers: [{ id: "s1" as SpeakerId, label: "Speaker 1", naming: { kind: "unnamed" } }],
    attendees: null,
    finalPassFailed: null,
    audio: { kind: "present" },
    transcriptRevision: 0,
    ...overrides,
  };
}

async function harness({
  provider,
  onDisk = true,
  foundOnRefresh = false,
  generate,
  stored = meeting(),
}: {
  provider?: Partial<SummaryProvider>;
  onDisk?: boolean;
  foundOnRefresh?: boolean;
  generate?: (request: GenerateRequest) => Promise<GenerateResult>;
  stored?: Meeting;
}) {
  const logs: string[] = [];
  const store = createMeetingsStore({ dir, log: () => {}, onChange: () => {} });
  await store.loaded();
  await store.upsert(stored.id, () => ({ meeting: stored, mustPersist: false }));
  await store.append(ID, transcript);
  const calls: string[] = [];
  let present = onDisk;
  const summarizer = createMeetingSummarizer({
    store,
    model: {
      onDisk: () => present,
      refresh: async () => {
        calls.push("refresh");
        present ||= foundOnRefresh;
      },
      generate: generate ?? (async () => ({ ok: false, failure: { kind: "timedOut" } })),
    },
    ...(provider && {
      provider: {
        summarize: async () => {
          calls.push("summarize");
          return { ok: true, summary };
        },
        generateTitle: async () => {
          calls.push("generateTitle");
          return { ok: true, title: "Hotfix Release Plan" };
        },
        ...provider,
      },
    }),
    now: () => START + 40 * MIN,
    log: (message) => logs.push(message),
  });
  const saved = async () =>
    JSON.parse(await readFile(NodePath.join(dir, ID, "meeting.json"), "utf8")).meeting as Meeting;
  return { store, summarizer, calls, logs, saved };
}

const signal = () => new AbortController().signal;

describe("summarizeMeeting", () => {
  test("writes the summary with speaker tokens, and a title for a blank one", async () => {
    const { summarizer, store, saved } = await harness({ provider: {} });
    const folder = await store.createFolder({
      name: "Hotfixes",
      kind: "auto",
      rule: { kind: "titleContains", text: "hotfix" },
    });

    expect(await summarizer.summarizeMeeting(ID, { signal: signal() })).toEqual({ ok: true });

    const written = await saved();
    expect(written.title).toEqual("Hotfix Release Plan");
    expect(written.folderIds).toEqual([folder.id]);
    expect(written.status).toEqual({ kind: "summarizing", progress: null });
    expect(written.summary).toEqual({
      kind: "ready",
      summary: {
        version: 2,
        tldr: "The hotfix ships today, as {{speaker:s1}} asked.",
        decisions: [{ text: "Ship the hotfix today.", startMs: 0 }],
        actionItems: [
          { owner: "you", task: "Ship the hotfix.", due: null, startMs: 5000 },
          { owner: "s1", task: "Tell support.", due: null, startMs: 0 },
        ],
        openQuestions: [],
        topics: [],
        partial: false,
        coversUntilMs: 30 * MIN,
      },
    });
  });

  test("a rename shows in the summary and its export without regenerating", async () => {
    const { summarizer, store, calls } = await harness({ provider: {} });
    await summarizer.summarizeMeeting(ID, { signal: signal() });

    const renamed = await store.update(ID, (latest) =>
      renameSpeaker(latest, "s1" as SpeakerId, "Ana"),
    );

    const { summary: state } = renamed!;
    const tldr = state.kind === "ready" && "version" in state.summary ? state.summary.tldr : "";
    expect(resolveSpeakerTokens(tldr, renamed!.speakers)).toBe(
      "The hotfix ships today, as Ana asked.",
    );
    const exported = meetingMarkdown(renamed!, await store.transcript(ID));
    expect(exported).toContain("as Ana asked");
    expect(exported).not.toContain("{{speaker:");
    expect(calls).toEqual(["summarize"]);
  });

  test("keeps a title the user typed while the summary ran", async () => {
    const { summarizer, store, saved } = await harness({
      provider: {
        summarize: async (): Promise<SummaryResult> => {
          await store.update(ID, (latest) => ({
            ...latest,
            title: "Ops sync",
          }));
          return { ok: true, summary };
        },
      },
    });

    await summarizer.summarizeMeeting(ID, { signal: signal() });

    expect((await saved()).title).toEqual("Ops sync");
  });

  test("asks for a title only when the title is blank, with the notes and transcript", async () => {
    let seen: Parameters<SummaryProvider["summarize"]>[0] | undefined;
    const { summarizer } = await harness({
      stored: meeting({ title: "Ops sync" }),
      provider: {
        summarize: async (request) => {
          seen = request;
          return { ok: true, summary };
        },
      },
    });

    await summarizer.summarizeMeeting(ID, { signal: signal() });

    expect(seen).toMatchObject({
      title: "keep",
      notes: "ship today",
      language: "en",
      lines: [
        { speaker: "s1", startMs: 0, text: "Can you ship the hotfix today?" },
        { speaker: "you", startMs: 5000, text: "Yes, I will." },
      ],
      speakers: [
        { id: "you", label: "You" },
        { id: "s1", label: "Speaker 1" },
      ],
    });
  });

  test("a failure keeps the transcript and the previous summary", async () => {
    const { summarizer, store, saved } = await harness({
      stored: meeting({ summary: { kind: "ready", summary: previous } }),
      provider: { summarize: async () => ({ ok: false, failure: { kind: "rejected" } }) },
    });

    expect(await summarizer.summarizeMeeting(ID, { signal: signal() })).toEqual({
      ok: false,
      failure: { kind: "rejected" },
    });

    expect((await saved()).summary).toEqual({
      kind: "failed",
      message: t("en", "summaryRejected"),
      previous,
    });
    expect(await store.transcript(ID)).toHaveLength(transcript.length);
  });

  test("a failure after a failure still keeps the last good summary", async () => {
    const { summarizer, saved } = await harness({
      stored: meeting({ summary: { kind: "failed", message: fixtureText("x"), previous } }),
      provider: { summarize: async () => ({ ok: false, failure: { kind: "timedOut" } }) },
    });

    await summarizer.summarizeMeeting(ID, { signal: signal() });

    expect((await saved()).summary).toMatchObject({ kind: "failed", previous });
  });

  test("without the model on disk it fails as modelUnavailable and never asks the provider", async () => {
    const { summarizer, calls, saved } = await harness({ provider: {}, onDisk: false });

    expect(await summarizer.summarizeMeeting(ID, { signal: signal() })).toEqual({
      ok: false,
      failure: { kind: "modelUnavailable" },
    });
    expect(calls).toEqual(["refresh"]);
    expect((await saved()).summary).toMatchObject({
      kind: "failed",
      message: t("en", "summaryModelUnavailable"),
    });
  });

  test("looks at the disk again before giving up, as a meeting recovered at launch needs", async () => {
    const { summarizer, calls } = await harness({
      provider: {},
      onDisk: false,
      foundOnRefresh: true,
    });

    expect(await summarizer.summarizeMeeting(ID, { signal: signal() })).toEqual({ ok: true });
    expect(calls).toEqual(["refresh", "summarize"]);
  });

  const crash = new Error("The transform model stopped unexpectedly.");

  test("a model that crashes once is retried and the summary is written", async () => {
    let attempts = 0;
    const { summarizer, logs, saved } = await harness({
      provider: {
        summarize: async () => {
          attempts += 1;
          if (attempts === 1) throw crash;
          return { ok: true, summary };
        },
      },
    });

    expect(await summarizer.summarizeMeeting(ID, { signal: signal() })).toEqual({ ok: true });
    expect(attempts).toBe(2);
    expect(logs).toEqual([
      "meetings: summary model stopped (The transform model stopped unexpectedly.)",
    ]);
    expect((await saved()).summary).toMatchObject({ kind: "ready" });
  });

  test("a model that crashes twice is reported stopped, keeping the transcript and previous summary", async () => {
    let attempts = 0;
    const { summarizer, store, logs, saved } = await harness({
      stored: meeting({ summary: { kind: "ready", summary: previous } }),
      provider: {
        summarize: async () => {
          attempts += 1;
          throw crash;
        },
      },
    });

    expect(await summarizer.summarizeMeeting(ID, { signal: signal() })).toEqual({
      ok: false,
      failure: { kind: "stopped" },
    });
    expect(attempts).toBe(2);
    expect(logs).toEqual([
      "meetings: summary model stopped (The transform model stopped unexpectedly.)",
      "meetings: summary model stopped (The transform model stopped unexpectedly.)",
    ]);
    expect((await saved()).summary).toEqual({
      kind: "failed",
      message: t("en", "summaryModelStopped"),
      previous,
    });
    expect(await store.transcript(ID)).toHaveLength(transcript.length);
  });

  test("a failure that is not a crash is not retried", async () => {
    let attempts = 0;
    const { summarizer } = await harness({
      provider: {
        summarize: async () => {
          attempts += 1;
          return { ok: false, failure: { kind: "rejected" } };
        },
      },
    });

    await summarizer.summarizeMeeting(ID, { signal: signal() });

    expect(attempts).toBe(1);
  });

  test("an abort rejects with its reason, writes nothing and never retries", async () => {
    const controller = new AbortController();
    const reason = new Error("Meeting deleted");
    let attempts = 0;
    const { summarizer, saved } = await harness({
      provider: {
        summarize: async () => {
          attempts += 1;
          controller.abort(reason);
          throw reason;
        },
      },
    });

    await expect(summarizer.summarizeMeeting(ID, { signal: controller.signal })).rejects.toBe(
      reason,
    );
    expect(attempts).toBe(1);
    expect((await saved()).summary).toEqual({ kind: "none" });
  });

  test("an abort during the retry rejects with its reason and writes nothing", async () => {
    const controller = new AbortController();
    const reason = new Error("Meeting deleted");
    let attempts = 0;
    const { summarizer, saved } = await harness({
      stored: meeting({ summary: { kind: "ready", summary: previous } }),
      provider: {
        summarize: async () => {
          attempts += 1;
          if (attempts === 1) throw crash;
          controller.abort(reason);
          throw reason;
        },
      },
    });

    await expect(summarizer.summarizeMeeting(ID, { signal: controller.signal })).rejects.toBe(
      reason,
    );
    expect(attempts).toBe(2);
    expect((await saved()).summary).toEqual({ kind: "ready", summary: previous });
  });

  test("runs the Gemma provider step by step through the transform model, with progress", async () => {
    const steps: GenerateRequest[] = [];
    const progress: SummaryProgress[] = [];
    const long = Array.from(
      { length: 20 },
      () => "we ship the hotfix today and write the notes",
    ).join(" ");
    const { summarizer, store, saved } = await harness({
      generate: async (request) => {
        steps.push(request);
        if (request.user.includes("Give the part a heading")) {
          return { ok: true, truncated: false, text: "The hotfix" };
        }
        if (request.jsonSchema) {
          return {
            ok: true,
            truncated: false,
            text: JSON.stringify({
              topics: [{ start: 1, title: "The hotfix" }],
              decisions: [{ evidence: [1], text: "Ship the hotfix today.", status: "final" }],
              actions: [
                {
                  evidence: [2],
                  owner: "You",
                  task: "Ship the hotfix today.",
                  due: "",
                  status: "agreed",
                },
              ],
              questions: [{ evidence: [1], text: "Can the hotfix ship?", status: "answered" }],
            }),
          };
        }
        if (!request.user.includes('<field name="title">')) {
          return { ok: true, truncated: false, text: "The hotfix ships today." };
        }
        return { ok: true, truncated: false, text: "title: Hotfix Plan For Today" };
      },
    });
    await store.append(ID, [
      {
        kind: "segment",
        id: "d",
        source: "mic",
        startMs: 20_000,
        endMs: 60_000,
        text: long,
      },
    ]);

    await summarizer.summarizeMeeting(ID, {
      signal: signal(),
      onProgress: (step) => progress.push(step),
    });

    expect(steps.map(({ budgetMs }) => budgetMs)).toEqual([
      STEP_BUDGET_MS,
      STEP_BUDGET_MS,
      STEP_BUDGET_MS,
      STEP_BUDGET_MS,
      STEP_BUDGET_MS,
    ]);
    // The detected language is named in every step.
    for (const step of steps) expect(step.user).toContain("in English");
    // The second read for decisions is counted once the first read has come back whole.
    expect(progress).toEqual([
      { step: 1, total: 4 },
      { step: 2, total: 5 },
      { step: 3, total: 5 },
      { step: 4, total: 5 },
      { step: 5, total: 5 },
    ]);
    const written = await saved();
    expect(written.title).toEqual("Hotfix Plan For Today");
    expect(written.summary).toMatchObject({
      kind: "ready",
      summary: {
        version: 2,
        tldr: "The hotfix ships today.",
        actionItems: [{ owner: "you", task: "Ship the hotfix today.", due: null, startMs: 5000 }],
        topics: [{ title: "The hotfix", startMs: 0 }],
      },
    });
  });
});

describe("generateTitle", () => {
  test("writes a title for a blank one", async () => {
    const { summarizer, saved } = await harness({ provider: {} });

    expect(await summarizer.generateTitle(ID, { signal: signal() })).toEqual({
      ok: true,
      title: "Hotfix Release Plan",
    });
    expect((await saved()).title).toEqual("Hotfix Release Plan");
  });

  test("leaves a titled meeting alone without asking the model", async () => {
    const { summarizer, calls } = await harness({
      provider: {},
      stored: meeting({ title: "Ops sync" }),
    });

    expect(await summarizer.generateTitle(ID, { signal: signal() })).toEqual({
      ok: true,
      title: null,
    });
    expect(calls).toEqual([]);
  });

  test("a failed title changes nothing", async () => {
    const { summarizer, saved } = await harness({
      provider: { generateTitle: async () => ({ ok: false, failure: { kind: "tooShort" } }) },
    });

    expect(await summarizer.generateTitle(ID, { signal: signal() })).toEqual({
      ok: false,
      failure: { kind: "tooShort" },
    });
    expect((await saved()).title).toBeNull();
  });
});

test("summaryInput names the mic You, speakers by their name, an unknown voice Others, and drops blank segments", () => {
  const speakers: Speaker[] = [
    {
      id: "s1" as SpeakerId,
      label: "Speaker 1",
      naming: { kind: "confirmed", name: "Ana", personId: null },
    },
    {
      id: "s2" as SpeakerId,
      label: "Speaker 2",
      naming: { kind: "confirmed", name: "Ana", personId: null },
    },
  ];
  const { lines, speakers: read } = summaryInput(
    [
      ...transcript,
      {
        kind: "segment",
        id: "e",
        source: "system",
        speakerId: null,
        startMs: 13_000,
        endMs: 14_000,
        text: "Bye.",
      },
      {
        kind: "segment",
        id: "f",
        source: "system",
        speakerId: "s2" as SpeakerId,
        startMs: 15_000,
        endMs: 16_000,
        text: "Bye all.",
      },
    ],
    speakers,
  );

  expect(read).toEqual([
    { id: "you", label: "You" },
    { id: "s1", label: "Ana" },
    { id: "others", label: "Others" },
    { id: "s2", label: "Speaker 2" },
  ]);
  expect(lines.map(({ speaker }) => speaker)).toEqual(["s1", "you", "others", "s2"]);
});
