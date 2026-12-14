import * as stylex from "@stylexjs/stylex";
import { useState } from "react";

import { t, type MessageKey } from "../shared/i18n/catalog.ts";
import {
  titleText,
  type Meeting,
  type MeetingBanner,
  type MeetingId,
  type MeetingNoticeAction,
} from "../shared/meetings.ts";
import { Button } from "./Button.tsx";
import { Card } from "./Card.tsx";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { rethrowUncaught } from "./rethrowUncaught.ts";
import { color, leading, space, text as size } from "./tokens.stylex.ts";
import { hubApi } from "./voice.ts";

const styles = stylex.create({
  list: { display: "flex", flexDirection: "column", gap: space.sm },
  notice: {
    display: "flex",
    alignItems: "center",
    gap: space.md,
    paddingBlock: space.sm,
    paddingInlineStart: space.base,
    paddingInlineEnd: space.sm,
  },
  warning: {
    borderColor: `color-mix(in srgb, ${color.warning} 32%, transparent)`,
    backgroundColor: color.warningSurface,
  },
  text: { margin: 0, flexGrow: 1, fontSize: size.sm, lineHeight: leading.sm },
  title: { fontWeight: 600 },
  muted: { color: color.mutedForeground },
});

const actionLabels = {
  viewSummary: "meetingsViewSummary",
  retryFinalPass: "meetingsTryAgain",
  deleteAudio: "meetingsDeleteAudio",
} as const satisfies Record<MeetingNoticeAction, MessageKey>;

const warns = (actions: readonly MeetingNoticeAction[]) => !actions.includes("viewSummary");

/**
 * The notices meetings raised, in the words the notepad and the Flow Bar use. With `onOpen`,
 * each names its meeting and opens it.
 */
export function MeetingNotices({
  notices,
  meetings,
  onOpen,
  onViewSummary,
}: {
  notices: readonly MeetingBanner[];
  meetings?: readonly Meeting[];
  onOpen?: (id: MeetingId) => void;
  onViewSummary: (id: MeetingId) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const locale = useLocale();
  if (notices.length === 0) return null;
  const act = (action: MeetingNoticeAction, id: MeetingId) => {
    if (action === "viewSummary") {
      onViewSummary(id);
      return;
    }
    setError(null);
    const command =
      action === "retryFinalPass" ? hubApi().retryMeetingTranscript : hubApi().deleteMeetingAudio;
    command(id).then(
      (result) => setError(result.kind === "refused" ? result.message : null),
      () => setError(t(locale, "meetingsNoticeActionFailed")),
    );
  };
  return (
    <div {...stylex.props(styles.list)}>
      {error && (
        <p role="alert" {...stylex.props(pageStyles.error)}>
          {error}
        </p>
      )}
      {notices.map(({ key, id, text, actions, dismissable }) => {
        const meeting = onOpen && meetings?.find((candidate) => candidate.id === id);
        return (
          <Card key={key} style={[styles.notice, warns(actions) && styles.warning]}>
            <p role="status" {...stylex.props(styles.text)}>
              {meeting && (
                <span {...stylex.props(styles.title)}>{titleText(meeting, locale)} </span>
              )}
              <span {...stylex.props(meeting && styles.muted)}>{text}</span>
            </p>
            {actions.map((action) => (
              <Button key={action} variant="secondary" onClick={() => act(action, id)}>
                {t(locale, actionLabels[action])}
              </Button>
            ))}
            {meeting && onOpen && actions.length === 0 && (
              <Button variant="secondary" onClick={() => onOpen(id)}>
                {t(locale, "meetingsOpen")}
              </Button>
            )}
            {dismissable && (
              <Button
                variant="text"
                onClick={() => {
                  hubApi().dismissMeetingNotice(key).catch(rethrowUncaught);
                }}
              >
                {t(locale, "meetingsDismiss")}
              </Button>
            )}
          </Card>
        );
      })}
    </div>
  );
}
