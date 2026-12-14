import {
  createGemmaSummaryProvider,
  estimateTokens,
  meetingLanguage,
  storedSummary,
  type Speaker,
  type SummaryFailure,
  type SummaryProgress,
  type SummaryProvider,
  type TranscriptLine,
} from "@voice/cleanup/summary";

import {
  autoFolderIds,
  OTHERS_ID,
  recordedMs,
  speakerDisplayName,
  YOU_ID,
  type Meeting,
  type MeetingId,
  type Segment,
  type Speaker as MeetingSpeaker,
  type SummaryState,
  type TranscriptEntry,
} from "../shared/meetings.ts";
import type { MeetingsStore } from "./meetings-store.ts";
import type { TransformModel } from "./transform-model.ts";
import { uiText, type PlainMessageKey } from "./ui-text.ts";

type SummaryOutcomeFailure = SummaryFailure | { kind: "stopped" };

type SummaryOutcome = { ok: true } | { ok: false; failure: SummaryOutcomeFailure };

type TitleOutcome =
  | { ok: true; title: string | null }
  | { ok: false; failure: SummaryOutcomeFailure };

export type MeetingSummarizer = {
  summarizeMeeting(
    id: MeetingId,
    options: { signal: AbortSignal; onProgress?: (progress: SummaryProgress) => void },
  ): Promise<SummaryOutcome>;
  generateTitle(id: MeetingId, options: { signal: AbortSignal }): Promise<TitleOutcome>;
};

export const STEP_BUDGET_MS = 240_000;

const SUMMARY_FAILURES: Record<SummaryOutcomeFailure["kind"], PlainMessageKey> = {
  tooShort: "summaryTooShort",
  noTranscript: "summaryNoTranscript",
  modelUnavailable: "summaryModelUnavailable",
  timedOut: "summaryTimedOut",
  rejected: "summaryRejected",
  stopped: "summaryModelStopped",
};

const YOU = "You";
const OTHERS = "Others";

export function summaryInput(
  transcript: readonly TranscriptEntry[],
  meetingSpeakers: readonly MeetingSpeaker[],
): { lines: TranscriptLine[]; speakers: Speaker[] } {
  const segments = transcript.filter(
    (entry): entry is Segment => entry.kind === "segment" && entry.text.trim() !== "",
  );
  const speakers = new Map<string, Speaker>();
  const labels = new Set<string>();
  const speakerOf = (segment: Segment): Speaker => {
    const known =
      segment.source === "system"
        ? meetingSpeakers.find(({ id }) => id === segment.speakerId)
        : undefined;
    const id = segment.source === "mic" ? YOU_ID : (known?.id ?? OTHERS_ID);
    const existing = speakers.get(id);
    if (existing) return existing;
    const name = segment.source === "mic" ? YOU : known ? speakerDisplayName(known) : OTHERS;
    const speaker = { id, label: labels.has(name) && known ? known.label : name };
    speakers.set(id, speaker);
    labels.add(speaker.label);
    return speaker;
  };
  for (const segment of segments.toSorted(
    (a, b) => Number(b.source === "mic") - Number(a.source === "mic"),
  )) {
    speakerOf(segment);
  }
  return {
    lines: segments.map((segment) => ({
      speaker: speakerOf(segment).id,
      startMs: segment.startMs,
      text: segment.text,
    })),
    speakers: [...speakers.values()],
  };
}

const lastSummary = (summary: SummaryState) =>
  summary.kind === "ready" ? summary.summary : summary.kind === "failed" ? summary.previous : null;

const failed = (meeting: Meeting, failure: SummaryOutcomeFailure): Meeting => ({
  ...meeting,
  summary: {
    kind: "failed",
    message: uiText(SUMMARY_FAILURES[failure.kind]),
    previous: lastSummary(meeting.summary),
  },
});

export function createMeetingSummarizer({
  store,
  model,
  provider = createGemmaSummaryProvider({
    tokens: estimateTokens,
    generate: (step) => model.generate({ ...step, budgetMs: STEP_BUDGET_MS }),
  }),
  now = Date.now,
  log,
}: {
  store: Pick<MeetingsStore, "get" | "transcript" | "update" | "state">;
  model: Pick<TransformModel, "onDisk" | "refresh" | "generate">;
  provider?: SummaryProvider;
  now?: () => number;
  log: (message: string) => void;
}): MeetingSummarizer {
  const withTitle = (meeting: Meeting, title: string | null): Meeting => {
    if (meeting.title !== null || title === null) return meeting;
    const titled: Meeting = { ...meeting, title };
    const { folders, settings } = store.state();
    const added = autoFolderIds(titled, folders, settings).filter(
      (folderId) => !meeting.folderIds.includes(folderId),
    );
    return { ...titled, folderIds: [...meeting.folderIds, ...added] };
  };

  async function run<T>(
    signal: AbortSignal,
    work: () => Promise<T>,
  ): Promise<T | { ok: false; failure: SummaryOutcomeFailure }> {
    if (!model.onDisk()) await model.refresh();
    if (!model.onDisk()) return { ok: false, failure: { kind: "modelUnavailable" } };
    signal.throwIfAborted();
    try {
      return await work();
    } catch (error) {
      signal.throwIfAborted();
      log(
        `meetings: summary model stopped (${error instanceof Error ? error.message : String(error)})`,
      );
      return { ok: false, failure: { kind: "stopped" } };
    }
  }

  return {
    async summarizeMeeting(id, { signal, onProgress }) {
      signal.throwIfAborted();
      const meeting = store.get(id);
      if (meeting === null) return { ok: false, failure: { kind: "noTranscript" } };
      const coversUntilMs = recordedMs(meeting, now());
      const input = summaryInput(await store.transcript(id), meeting.speakers);
      const attempt = () =>
        run(signal, () =>
          provider.summarize({
            ...input,
            notes: meeting.notes,
            title: meeting.title === null ? "generate" : "keep",
            language: meetingLanguage(input.lines) ?? undefined,
            signal,
            ...(onProgress && { onProgress }),
          }),
        );
      // A crashed model process reloads on the next call, so one crash is worth one retry.
      let outcome = await attempt();
      if (!outcome.ok && outcome.failure.kind === "stopped") outcome = await attempt();
      signal.throwIfAborted();
      if (!outcome.ok) {
        await store.update(id, (latest) => failed(latest, outcome.failure));
        return outcome;
      }
      const { summary } = outcome;
      const stored = { ...storedSummary(summary, input.speakers), coversUntilMs };
      await store.update(id, (latest) => ({
        ...withTitle(latest, summary.title),
        summary: { kind: "ready", summary: stored },
      }));
      return { ok: true };
    },

    async generateTitle(id, { signal }) {
      signal.throwIfAborted();
      const meeting = store.get(id);
      if (meeting === null || meeting.title !== null) return { ok: true, title: null };
      const input = summaryInput(await store.transcript(id), meeting.speakers);
      const outcome = await run(signal, () =>
        provider.generateTitle({
          ...input,
          notes: meeting.notes,
          language: meetingLanguage(input.lines) ?? undefined,
          signal,
        }),
      );
      signal.throwIfAborted();
      if (!outcome.ok) return outcome;
      let written: string | null = null;
      await store.update(id, (latest) => {
        const titled = withTitle(latest, outcome.title);
        if (titled !== latest) written = outcome.title;
        return titled;
      });
      return { ok: true, title: written };
    },
  };
}
