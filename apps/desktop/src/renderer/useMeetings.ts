import { useEffect, useMemo, useState } from "react";

import type { MeetingControls } from "../shared/api.ts";
import {
  applyMeetingsChange,
  type Meeting,
  type MeetingId,
  type MeetingSource,
  type MeetingsChange,
  type MeetingsState,
  type MeetingTranscriptChange,
  type TranscriptEntry,
} from "../shared/meetings.ts";
import { mergeTranscript } from "./meetingsView.ts";
import { useRead, type Change, type Read } from "./useRead.ts";
import { hubApi } from "./voice.ts";

const unlessEqual = <T>(held: T, next: T) =>
  JSON.stringify(held) === JSON.stringify(next) ? held : next;

function applyChange(
  held: MeetingsState | undefined,
  change: MeetingsChange,
): MeetingsState | undefined {
  const next = applyMeetingsChange(held ?? null, change);
  if (next === null) return held;
  if (held === undefined) return next;
  return {
    meetings: next.meetings,
    folders: unlessEqual(held.folders, next.folders),
    settings: unlessEqual(held.settings, next.settings),
  };
}

const getMeetings = () => hubApi().getMeetings();
const onMeetings = (apply: (change: Change<MeetingsState>) => void) =>
  hubApi().onMeetings((change) => apply((held) => applyChange(held, change)));

export const useMeetingsRead = (): Read<MeetingsState> => useRead(getMeetings, onMeetings);

export function useMeetings(): MeetingsState | null {
  const meetings = useMeetingsRead();
  return meetings.kind === "read" ? meetings.value : null;
}

/**
 * The meeting's transcript, grown by the lines main pushes while it records. Pushed lines carry
 * the transcript revision they bring the file to; a meeting whose revision is ahead of the lines
 * held was rewritten, so the file is read again, and never for edits like notes or names. A line
 * pushed while a read is out is kept and merged in, since main may have read the file before
 * writing it. Until a read lands the last one stays; null once the meeting is gone.
 */
export function useMeetingTranscript(
  api: Pick<MeetingControls, "getMeeting" | "onMeetingTranscript">,
  meeting: Meeting,
): Read<readonly TranscriptEntry[] | null> {
  const [lines, setLines] = useState<{
    id: MeetingId;
    read: readonly TranscriptEntry[] | null;
    live: readonly TranscriptEntry[];
    revision: number;
  } | null>(null);
  const { id, transcriptRevision: revision } = meeting;
  const [readFor, setReadFor] = useState({ id, revision });
  const [failedRead, setFailedRead] = useState<typeof readFor | null>(null);
  if (lines?.id === id && revision > lines.revision && readFor.revision < revision) {
    setReadFor({ id, revision });
  }
  useEffect(() => {
    let current = true;
    let pending: MeetingTranscriptChange[] | null = [];
    const unsubscribe = api.onMeetingTranscript((change) => {
      if (change.id !== id) return;
      if (pending) pending.push(change);
      else {
        setLines(
          (was) =>
            was && {
              ...was,
              live: [...was.live, ...change.entries],
              revision: Math.max(was.revision, change.revision),
            },
        );
      }
    });
    void api.getMeeting(id).then(
      (detail) => {
        if (!current || !pending) return;
        const pushed = pending;
        pending = null;
        setLines({
          id,
          read: detail?.transcript ?? null,
          live: pushed.flatMap((change) => change.entries),
          revision: Math.max(
            detail?.meeting.transcriptRevision ?? 0,
            ...pushed.map((change) => change.revision),
          ),
        });
      },
      () => {
        if (current) setFailedRead(readFor);
      },
    );
    return () => {
      current = false;
      unsubscribe();
    };
  }, [api, id, readFor]);
  const failed = failedRead === readFor;
  return useMemo((): Read<readonly TranscriptEntry[] | null> => {
    if (failed) return { kind: "failed", retry: () => setReadFor((was) => ({ ...was })) };
    if (lines?.id !== id) return { kind: "reading" };
    return { kind: "read", value: lines.read && mergeTranscript(lines.read, lines.live) };
  }, [failed, id, lines]);
}

/** Each source's unconfirmed text while the meeting records; never saved, gone once it stops. */
export function useMeetingPartials(
  api: Pick<MeetingControls, "onMeetingPartial">,
  id: MeetingId,
  recording: boolean,
): Partial<Record<MeetingSource, string>> {
  const [partials, setPartials] = useState<Partial<Record<MeetingSource, string>>>({});
  useEffect(() => {
    if (!recording) return;
    const unsubscribe = api.onMeetingPartial((partial) => {
      if (partial.id !== id) return;
      setPartials((current) => ({ ...current, [partial.source]: partial.text }));
    });
    return () => {
      unsubscribe();
      setPartials({});
    };
  }, [api, id, recording]);
  return recording ? partials : {};
}
