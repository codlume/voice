import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState } from "react";

import { t } from "../shared/i18n/catalog.ts";
import { clock } from "../shared/meeting-markdown.ts";
import {
  shownName,
  speakerLabel,
  type Meeting,
  type Segment,
  type Speaker,
  type SpeakerId,
  type TranscriptEntry,
} from "../shared/meetings.ts";
import { Button } from "./Button.tsx";
import { Input } from "./Input.tsx";
import { useLocale } from "./locale.tsx";
import { SpeakerDot } from "./MeetingParts.tsx";
import { speakerToneAt } from "./meetingsView.ts";
import { pageStyles } from "./pageStyles.ts";
import { Popover, PopoverPopup, PopoverTrigger } from "./Popover.tsx";
import { rethrowUncaught } from "./rethrowUncaught.ts";
import { surfaces } from "./surfaces.ts";
import { color, leading, motion, radius, space, text as size } from "./tokens.stylex.ts";
import { useAction } from "./useAction.ts";
import { hubApi } from "./voice.ts";

const styles = stylex.create({
  speakers: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
    margin: 0,
    padding: 0,
    borderWidth: 0,
  },
  chip: {
    display: "inline-flex",
    alignItems: "center",
    gap: space.sm,
    height: 28,
    paddingInline: space.sm,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: { default: color.border, ":focus-within": color["--ring"] },
    borderRadius: radius.round,
    boxShadow: {
      default: "none",
      ":focus-within": `0 0 0 3px color-mix(in srgb, ${color["--ring"]} 24%, transparent)`,
    },
    transitionProperty: "box-shadow, border-color",
    transitionDuration: { default: motion.base, [motion.reduced]: "0s" },
  },
  trigger: {
    display: "inline-flex",
    alignItems: "center",
    gap: space.xs,
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: color.foreground,
    font: "inherit",
    fontSize: size.sm,
    fontWeight: 500,
    lineHeight: leading.sm,
    whiteSpace: "nowrap",
    cursor: "pointer",
    outline: "none",
  },
  unnamed: { color: color.mutedForeground },
  badge: {
    paddingInline: space.xs,
    borderRadius: radius.small,
    backgroundColor: color.muted,
    color: color.mutedForeground,
    fontSize: size.xxs,
    fontWeight: 500,
    lineHeight: leading.xxs,
  },
  alert: { flexBasis: "100%" },
  popup: { display: "flex", flexDirection: "column", gap: space.sm, width: 260 },
  sample: {
    display: "-webkit-box",
    margin: 0,
    overflow: "hidden",
    color: color.mutedForeground,
    fontSize: size.xs,
    lineHeight: leading.xs,
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 3,
  },
  time: { marginInlineEnd: space.xs, fontVariantNumeric: "tabular-nums" },
  form: { display: "flex", gap: space.xs },
  choices: { display: "flex", flexWrap: "wrap", gap: space.xs },
  // Button has no small or submit form, so the popover's buttons share its tokens instead.
  small: {
    flexShrink: 0,
    height: 32,
    paddingInline: space.sm,
    fontFamily: "inherit",
    fontSize: size.sm,
    fontWeight: 500,
    lineHeight: leading.sm,
    whiteSpace: "nowrap",
    cursor: { default: "pointer", ":disabled": "default" },
    opacity: { default: 1, ":disabled": 0.64 },
  },
  choice: { height: 24, fontSize: size.xs, lineHeight: leading.xs },
});

const carriedName = ({ naming }: Speaker) => (naming.kind === "unnamed" ? null : naming.name);

/**
 * Attendees first, then names on the meeting's other speakers, then people remembered from earlier
 * meetings, each once whatever its case.
 */
function nameChoices(meeting: Meeting, speaker: Speaker, known: readonly string[]): string[] {
  const own = carriedName(speaker)?.toLocaleLowerCase();
  const seen = new Set<string>();
  const names = [
    ...(meeting.attendees ?? []).map(({ name }) => name),
    ...meeting.speakers.flatMap((other) => carriedName(other) ?? []),
    ...known,
  ];
  return names.flatMap((raw) => {
    const name = raw.trim();
    const key = name.toLocaleLowerCase();
    if (name === "" || key === own || seen.has(key)) return [];
    seen.add(key);
    return [name];
  });
}

const longestBy = (entries: readonly TranscriptEntry[], id: SpeakerId): Segment | null =>
  entries.reduce<Segment | null>(
    (longest, entry) =>
      entry.kind === "segment" &&
      entry.source === "system" &&
      entry.speakerId === id &&
      (!longest || entry.endMs - entry.startMs > longest.endMs - longest.startMs)
        ? entry
        : longest,
    null,
  );

/** Read when the popover opens, so the Summary tab never loads the transcript up front. */
function useSample(meeting: Meeting, id: SpeakerId): Segment | null {
  const [sample, setSample] = useState<Segment | null>(null);
  useEffect(() => {
    let current = true;
    hubApi()
      .getMeeting(meeting.id)
      .then(
        (detail) => {
          if (current) setSample(longestBy(detail?.transcript ?? [], id));
        },
        // The sample is only a hint; without it the popover still names the speaker.
        () => {},
      );
    return () => {
      current = false;
    };
  }, [meeting.id, id]);
  return sample;
}

/** Read when the popover opens, so a name the user gave in another meeting is one click. */
function useKnownNames(): readonly string[] {
  const [names, setNames] = useState<readonly string[]>([]);
  useEffect(() => {
    let current = true;
    hubApi()
      .getPeople()
      .then(
        (people) => {
          if (current) setNames(people.map(({ name }) => name));
        },
        // Known people only add choices; without them the attendees and typing still work.
        () => {},
      );
    return () => {
      current = false;
    };
  }, []);
  return names;
}

function RenameForm({
  meeting,
  speaker,
  pending,
  onName,
}: {
  meeting: Meeting;
  speaker: Speaker;
  pending: boolean;
  onName: (name: string) => void;
}) {
  const locale = useLocale();
  const label = speakerLabel(speaker, locale);
  const [draft, setDraft] = useState(shownName(speaker) ?? "");
  const sample = useSample(meeting, speaker.id);
  const known = useKnownNames();
  const choices = nameChoices(meeting, speaker, known);
  return (
    <div {...stylex.props(styles.popup)}>
      {sample && (
        <p {...stylex.props(styles.sample)}>
          <span {...stylex.props(styles.time)}>{clock(sample.startMs)}</span>
          {sample.text}
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onName(draft);
        }}
        {...stylex.props(styles.form)}
      >
        <Input
          aria-label={t(locale, "meetingsSpeakerNameLabel", { speaker: label })}
          placeholder={label}
          value={draft}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            onName(draft);
          }}
        />
        <button type="submit" disabled={pending} {...stylex.props(surfaces.control, styles.small)}>
          {t(locale, "meetingsSpeakerSave")}
        </button>
      </form>
      {choices.length > 0 && (
        <div
          role="group"
          aria-label={t(locale, "meetingsSpeakerChoices")}
          {...stylex.props(styles.choices)}
        >
          {choices.map((name) => (
            <button
              key={name}
              type="button"
              disabled={pending}
              onClick={() => onName(name)}
              {...stylex.props(surfaces.control, styles.small, styles.choice)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SpeakerChip({
  meeting,
  speaker,
  index,
}: {
  meeting: Meeting;
  speaker: Speaker;
  index: number;
}) {
  const action = useAction();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const label = speakerLabel(speaker, locale);
  const { naming } = speaker;
  const shown =
    naming.kind === "suggested"
      ? t(locale, "meetingsSpeakerSuggestion", { name: naming.name })
      : (shownName(speaker) ?? label);
  const failed = t(locale, "meetingSpeakerNameSaveFailed");
  const run = (command: () => Promise<void>) => action.run(command, failed);
  const trigger = useRef<HTMLButtonElement>(null);
  // The clicked button goes away with the naming it answered, so focus stays on the chip.
  const settle = (command: () => Promise<void>) => {
    run(command)
      .then((saved) => {
        if (saved) trigger.current?.focus();
      })
      .catch(rethrowUncaught);
  };
  const confirm = () => settle(() => hubApi().confirmSpeaker(meeting.id, speaker.id));
  const reject = () => settle(() => hubApi().rejectSpeakerSuggestion(meeting.id, speaker.id));
  const rename = (name: string) => {
    run(() => hubApi().renameMeetingSpeaker(meeting.id, speaker.id, name))
      .then((saved) => {
        if (saved) setOpen(false);
      })
      .catch(rethrowUncaught);
  };
  const alert = action.error && (
    <p role="alert" {...stylex.props(pageStyles.error, styles.alert)}>
      {action.error}
    </p>
  );
  return (
    <>
      <div role="group" aria-label={label} {...stylex.props(styles.chip)}>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            ref={trigger}
            aria-label={t(locale, "meetingsSpeakerRename", { name: shown })}
            {...stylex.props(
              styles.trigger,
              naming.kind !== "auto" && naming.kind !== "confirmed" && styles.unnamed,
            )}
          >
            <SpeakerDot tone={speakerToneAt(index)} />
            {shown}
          </PopoverTrigger>
          <PopoverPopup align="start" title={t(locale, "meetingsSpeakerWho", { speaker: label })}>
            <RenameForm
              meeting={meeting}
              speaker={speaker}
              pending={action.pending}
              onName={rename}
            />
            {alert}
          </PopoverPopup>
        </Popover>
        {naming.kind === "suggested" && (
          <>
            <Button variant="text" disabled={action.pending} onClick={confirm}>
              {t(locale, "meetingsSpeakerAccept")}
            </Button>
            <Button variant="text" disabled={action.pending} onClick={reject}>
              {t(locale, "meetingsSpeakerReject", { name: naming.name })}
            </Button>
          </>
        )}
        {naming.kind === "auto" && (
          <>
            <span
              role="img"
              title={t(locale, "meetingsSpeakerAutoHint")}
              aria-label={t(locale, "meetingsSpeakerAutoHint")}
              {...stylex.props(styles.badge)}
            >
              {t(locale, "meetingsSpeakerAuto")}
            </span>
            <Button variant="text" disabled={action.pending} onClick={reject}>
              {t(locale, "meetingsSpeakerUndo")}
            </Button>
          </>
        )}
      </div>
      {!open && alert}
    </>
  );
}

/** The meeting's voices as chips: name one, or accept, reject or undo the name Voice gave it. */
export function SpeakerChips({ meeting }: { meeting: Meeting }) {
  const locale = useLocale();
  if (meeting.speakers.length === 0) return null;
  return (
    <fieldset aria-label={t(locale, "meetingsSpeakers")} {...stylex.props(styles.speakers)}>
      {meeting.speakers.map((speaker, index) => (
        <SpeakerChip key={speaker.id} meeting={meeting} speaker={speaker} index={index} />
      ))}
    </fieldset>
  );
}
