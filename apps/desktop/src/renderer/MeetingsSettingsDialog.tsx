import { Dialog } from "@base-ui/react/dialog";
import * as stylex from "@stylexjs/stylex";
import { XIcon } from "lucide-react";
import { useState } from "react";

import {
  DEFAULT_MEETINGS_SETTINGS,
  maxLengths,
  meetingRetentions,
  type Meeting,
  type MeetingRetention,
  type MeetingsSettings,
  type MeetingsSettingsPatch,
} from "../shared/meetings.ts";
import { t } from "../shared/i18n/catalog.ts";
import { Button } from "./Button.tsx";
import { Card } from "./Card.tsx";
import { ConfirmDialog, DialogBackdrop, dialogStyles, transitionHidden } from "./ConfirmDialog.tsx";
import { expiredBy, maxLengthLabels, retentionLabels, retentionSentence } from "./meetingsView.ts";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { Select } from "./Select.tsx";
import { resetTo, Row } from "./settingsParts.tsx";
import { Switch } from "./Switch.tsx";
import { surfaces } from "./surfaces.ts";
import { leading, space, text } from "./tokens.stylex.ts";
import { useAction } from "./useAction.ts";
import { hubApi } from "./voice.ts";

const centered = "translate(-50%, -50%)";

const styles = stylex.create({
  popup: {
    position: "fixed",
    top: "50%",
    left: "50%",
    display: "flex",
    flexDirection: "column",
    gap: space.md,
    width: "min(600px, calc(100vw - 32px))",
    maxHeight: "calc(100vh - 64px)",
    overflowY: "auto",
    padding: 24,
    transform: centered,
  },
  popupHidden: { transform: `${centered} scale(0.98)` },
  head: { display: "flex", alignItems: "center", justifyContent: "space-between" },
  title: { margin: 0, fontSize: text.xl, fontWeight: 600, lineHeight: leading.xl },
});

// Outside the component so the purity lint sees the clock read happens on a change, not a render.
const expiringNow = (meetings: readonly Meeting[], to: MeetingRetention) =>
  expiredBy(meetings, to, Date.now());

type Shortening = { open: boolean; to: MeetingRetention; drops: number };

export function MeetingsSettingsDialog({
  open,
  onOpenChange,
  settings,
  meetings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: MeetingsSettings;
  meetings: readonly Meeting[];
}) {
  const locale = useLocale();
  const maxLengthOptions = maxLengths.map((value) => ({
    value,
    label: t(locale, maxLengthLabels[value]),
  }));
  const retentionOptions = meetingRetentions.map((value) => ({
    value,
    label: t(locale, retentionLabels[value]),
  }));
  const action = useAction();
  const [shortening, setShortening] = useState<Shortening | null>(null);
  const save = (patch: MeetingsSettingsPatch): void => {
    void action.run(
      () => hubApi().updateMeetingsSettings(patch),
      t(locale, "meetingSettings.saveFailed"),
    );
  };
  const changeRetention = (to: MeetingRetention) => {
    const drops = expiringNow(meetings, to);
    if (drops > 0) setShortening({ open: true, to, drops });
    else save({ retention: to });
  };
  const change =
    <K extends keyof MeetingsSettings>(key: K) =>
    (value: MeetingsSettings[K]) =>
      save({ [key]: value });
  const reset = <K extends keyof MeetingsSettings>(
    key: K,
    apply: (value: MeetingsSettings[K]) => void = change(key),
  ) => resetTo(settings[key], DEFAULT_MEETINGS_SETTINGS[key], apply);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <DialogBackdrop />
        <Dialog.Popup
          className={({ transitionStatus }) =>
            stylex.props(
              surfaces.dialog,
              dialogStyles.surface,
              styles.popup,
              transitionHidden(transitionStatus) && [
                dialogStyles.surfaceHidden,
                styles.popupHidden,
              ],
            ).className
          }
        >
          <div {...stylex.props(styles.head)}>
            <Dialog.Title {...stylex.props(styles.title)}>
              {t(locale, "meetingSettings.title")}
            </Dialog.Title>
            <Dialog.Close
              render={<Button variant="icon" aria-label={t(locale, "meetingSettings.close")} />}
            >
              <XIcon size={16} />
            </Dialog.Close>
          </div>
          <Card>
            <Row
              title={t(locale, "meetingSettings.maxLengthTitle")}
              detail={t(locale, "meetingSettings.maxLengthDetail")}
              onReset={reset("maxLength")}
            >
              <Select
                id="meetings-max-length"
                value={settings.maxLength}
                options={maxLengthOptions}
                onChange={change("maxLength")}
              />
            </Row>
            <Row
              title={t(locale, "meetingSettings.silencePromptTitle")}
              detail={t(locale, "meetingSettings.silencePromptDetail")}
              nativeLabel
              onReset={reset("silencePrompt")}
            >
              <Switch
                id="meetings-silence-prompt"
                checked={settings.silencePrompt}
                onChange={change("silencePrompt")}
              />
            </Row>
            <Row
              title={t(locale, "meetingSettings.openSummaryTitle")}
              detail={t(locale, "meetingSettings.openSummaryDetail")}
              nativeLabel
              onReset={reset("openSummaryWhenReady")}
            >
              <Switch
                id="meetings-open-summary"
                checked={settings.openSummaryWhenReady}
                onChange={change("openSummaryWhenReady")}
              />
            </Row>
            <Row
              title={t(locale, "meetingSettings.retentionTitle")}
              detail={retentionSentence(settings.retention, locale)}
              onReset={reset("retention", changeRetention)}
            >
              <Select
                id="meetings-retention"
                value={settings.retention}
                options={retentionOptions}
                onChange={changeRetention}
              />
            </Row>
            <Row
              title={t(locale, "meetingSettings.autoFoldersTitle")}
              detail={t(locale, "meetingSettings.autoFoldersDetail")}
              nativeLabel
              onReset={reset("autoFolders")}
            >
              <Switch
                id="meetings-auto-folders"
                checked={settings.autoFolders}
                onChange={change("autoFolders")}
              />
            </Row>
            <Row
              title={t(locale, "meetingSettings.recognizeVoicesTitle")}
              detail={t(locale, "meetingSettings.recognizeVoicesDetail")}
              nativeLabel
              onReset={reset("recognizeVoices")}
            >
              <Switch
                id="meetings-recognize-voices"
                checked={settings.recognizeVoices}
                onChange={change("recognizeVoices")}
              />
            </Row>
          </Card>
          {action.error && (
            <p role="alert" {...stylex.props(pageStyles.error)}>
              {action.error}
            </p>
          )}
          {shortening && (
            <ConfirmDialog
              open={shortening.open}
              onOpenChange={(next) => setShortening({ ...shortening, open: next })}
              title={t(locale, "meetingSettings.shortenTitle", {
                period: t(locale, retentionLabels[shortening.to]),
              })}
              description={t(locale, "meetingSettings.shortenDescription", {
                count: shortening.drops,
              })}
              actions={[
                {
                  label: t(locale, "meetingSettings.shortenConfirm"),
                  variant: "destructive",
                  onClick: () => save({ retention: shortening.to }),
                },
              ]}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
