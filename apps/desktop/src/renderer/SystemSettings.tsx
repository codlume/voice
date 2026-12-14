import * as stylex from "@stylexjs/stylex";

import type { LoginItem, Settings, Theme } from "../shared/api.ts";
import {
  DEFAULT_SETTINGS,
  LOWER_AUDIO_STEP_PERCENT,
  MAX_LOWER_AUDIO_PERCENT,
  MAX_PAGE_ANIMATION_MS,
  MIN_LOWER_AUDIO_PERCENT,
  MIN_PAGE_ANIMATION_MS,
  PAGE_ANIMATION_STEP_MS,
} from "../shared/api.ts";
import { t, type MessageKey } from "../shared/i18n/catalog.ts";
import { Card } from "./Card.tsx";
import { CommitSlider } from "./CommitSlider.tsx";
import { useLocale } from "./locale.tsx";
import { PageAnimationPreview } from "./PageAnimationPreview.tsx";
import { pageStyles } from "./pageStyles.ts";
import { resetTo, Row, Section, Segmented, save, styles, update } from "./settingsParts.tsx";
import { useAction } from "./useAction.ts";
import { Switch } from "./Switch.tsx";
import { hubApi } from "./voice.ts";

const audioStyles = stylex.create({
  amount: { flexShrink: 0, width: "13rem" },
});

const motionStyles = stylex.create({
  control: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 7rem) minmax(8rem, 13rem)",
    alignItems: "center",
    gap: 16,
  },
  reducedMotionHint: {
    display: { default: "none", "@media (prefers-reduced-motion: reduce)": "block" },
  },
});

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const loginItemDetails = {
  on: "system.openAtLoginDetail",
  off: "system.openAtLoginDetail",
  needsApproval: "system.openAtLoginNeedsApproval",
  unavailable: "system.openAtLoginUnavailable",
} as const satisfies Record<LoginItem, MessageKey>;

export function SystemSettings({
  settings,
  loginItem,
}: {
  settings: Settings;
  loginItem: LoginItem;
}) {
  const locale = useLocale();
  const themes = [
    { value: "system", label: t(locale, "system.themeSystem") },
    { value: "light", label: t(locale, "system.themeLight") },
    { value: "dark", label: t(locale, "system.themeDark") },
  ] as const satisfies readonly { value: Theme; label: string }[];
  const loginAction = useAction();
  const audioAction = useAction();
  const appearanceAction = useAction();
  const motionAction = useAction();
  const changeLowerAudio = (lowerAudioWhileDictating: boolean) =>
    update(audioAction, { lowerAudioWhileDictating }, locale);
  const changeLowerAudioBy = (lowerAudioByPercent: number) =>
    update(audioAction, { lowerAudioByPercent }, locale);
  // A theme change flips every color at once, and controls with color transitions would tween for
  // a few frames while the rest of the window snaps. Transitions stay off until the new scheme has
  // painted. Adapted from T3 Code's useTheme (MIT, see THIRD_PARTY_NOTICES.md).
  const changeTheme = (theme: Theme) => {
    const root = document.documentElement;
    root.classList.add("theme-switching");
    const switched = () => root.classList.remove("theme-switching");
    void save(appearanceAction, { theme }, locale)
      .then(nextFrame)
      .then(nextFrame)
      .then(switched, switched);
  };
  const changePageAnimation = (pageAnimationMs: number) =>
    update(motionAction, { pageAnimationMs }, locale);
  const changeDock = (showInDock: boolean) => update(appearanceAction, { showInDock }, locale);
  const changePill = (alwaysShowPill: boolean) =>
    update(appearanceAction, { alwaysShowPill }, locale);
  return (
    <div {...stylex.props(styles.page)}>
      <Section label={t(locale, "system.startup")}>
        <Card>
          <Row
            nativeLabel
            title={t(locale, "system.openAtLogin")}
            detail={t(locale, loginItemDetails[loginItem])}
            disabled={loginItem === "unavailable"}
            onReset={undefined}
          >
            <Switch
              id="setting-open-at-login"
              checked={loginItem === "on"}
              disabled={loginItem === "unavailable"}
              onChange={(on) => {
                void loginAction.run(
                  () => hubApi().setOpenAtLogin(on),
                  t(locale, "system.openAtLoginFailed"),
                );
              }}
            />
          </Row>
        </Card>
        {loginAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {loginAction.error}
          </p>
        )}
      </Section>

      <Section label={t(locale, "system.audio")}>
        <Card>
          <Row
            nativeLabel
            title={t(locale, "system.lowerAudio")}
            detail={t(locale, "system.lowerAudioDetail")}
            onReset={resetTo(
              settings.lowerAudioWhileDictating,
              DEFAULT_SETTINGS.lowerAudioWhileDictating,
              changeLowerAudio,
            )}
          >
            <Switch
              id="setting-lower-audio-while-dictating"
              checked={settings.lowerAudioWhileDictating}
              onChange={changeLowerAudio}
            />
          </Row>
          <Row
            title={t(locale, "system.reduceVolumeBy")}
            detail={t(locale, "system.reduceVolumeByDetail")}
            disabled={!settings.lowerAudioWhileDictating}
            onReset={resetTo(
              settings.lowerAudioByPercent,
              DEFAULT_SETTINGS.lowerAudioByPercent,
              changeLowerAudioBy,
            )}
          >
            <div {...stylex.props(audioStyles.amount)}>
              <CommitSlider
                saved={settings.lowerAudioByPercent}
                onCommit={(lowerAudioByPercent) =>
                  save(audioAction, { lowerAudioByPercent }, locale)
                }
                min={MIN_LOWER_AUDIO_PERCENT}
                max={MAX_LOWER_AUDIO_PERCENT}
                step={LOWER_AUDIO_STEP_PERCENT}
                readout={(percent) => t(locale, "system.percentReadout", { percent })}
                label={t(locale, "system.reduceVolumeBy")}
                valueText={(percent) => t(locale, "system.percentValueText", { percent })}
                disabled={!settings.lowerAudioWhileDictating}
              />
            </div>
          </Row>
        </Card>
        {audioAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {audioAction.error}
          </p>
        )}
      </Section>

      <Section label={t(locale, "system.appearance")}>
        <Card>
          <Row
            title={t(locale, "system.theme")}
            detail={t(locale, "system.themeDetail")}
            onReset={resetTo(settings.theme, DEFAULT_SETTINGS.theme, changeTheme)}
          >
            <Segmented options={themes} value={settings.theme} onChange={changeTheme} />
          </Row>
          <Row
            nativeLabel
            title={t(locale, "system.showInDock")}
            detail={t(locale, "system.showInDockDetail")}
            onReset={resetTo(settings.showInDock, DEFAULT_SETTINGS.showInDock, changeDock)}
          >
            <Switch id="setting-show-in-dock" checked={settings.showInDock} onChange={changeDock} />
          </Row>
          <Row
            nativeLabel
            title={t(locale, "system.alwaysShowPill")}
            detail={t(locale, "system.alwaysShowPillDetail")}
            onReset={resetTo(settings.alwaysShowPill, DEFAULT_SETTINGS.alwaysShowPill, changePill)}
          >
            <Switch
              id="setting-always-show-pill"
              checked={settings.alwaysShowPill}
              onChange={changePill}
            />
          </Row>
        </Card>
        {appearanceAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {appearanceAction.error}
          </p>
        )}
      </Section>

      <Section label={t(locale, "system.motion")}>
        <Card>
          <Row
            title={t(locale, "system.pageAnimations")}
            detail={t(locale, "system.pageAnimationsDetail")}
            onReset={resetTo(
              settings.pageAnimationMs,
              DEFAULT_SETTINGS.pageAnimationMs,
              changePageAnimation,
            )}
          >
            <div {...stylex.props(motionStyles.control)}>
              <PageAnimationPreview />
              <CommitSlider
                saved={settings.pageAnimationMs}
                onCommit={(pageAnimationMs) => save(motionAction, { pageAnimationMs }, locale)}
                min={MIN_PAGE_ANIMATION_MS}
                max={MAX_PAGE_ANIMATION_MS}
                step={PAGE_ANIMATION_STEP_MS}
                readout={(ms) => t(locale, "system.millisecondsReadout", { ms })}
                label={t(locale, "system.pageAnimationDuration")}
                valueText={(ms) => t(locale, "system.millisecondsValueText", { ms, count: ms })}
              />
            </div>
          </Row>
        </Card>
        <p {...stylex.props(styles.hint, styles.note, motionStyles.reducedMotionHint)}>
          {t(locale, "system.reducedMotionHint")}
        </p>
        {motionAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {motionAction.error}
          </p>
        )}
      </Section>
    </div>
  );
}
