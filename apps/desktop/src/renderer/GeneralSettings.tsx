import * as stylex from "@stylexjs/stylex";

import type {
  MicrophoneCatalog,
  MicrophoneTest,
  PermissionState,
  Settings,
  UpdateChannel,
  UpdatesSnapshot,
} from "../shared/api.ts";
import { DEFAULT_SETTINGS, UPDATE_CHANNELS } from "../shared/api.ts";
import {
  dictationLanguageOptions,
  systemDictationLanguage,
  type DictationLanguage,
} from "../shared/dictation-language.ts";
import { t } from "../shared/i18n/catalog.ts";
import { endonym } from "../shared/i18n/format.ts";
import { UI_LANGUAGES, uiLanguage, type UiLanguageSetting } from "../shared/i18n/locale.ts";
import { Card } from "./Card.tsx";
import { useLocale } from "./locale.tsx";
import { MicrophoneRow } from "./MicrophoneRow.tsx";
import { pageStyles } from "./pageStyles.ts";
import { Select } from "./Select.tsx";
import { resetTo, Row, Section, styles, update } from "./settingsParts.tsx";
import { useAction } from "./useAction.ts";
import { Switch } from "./Switch.tsx";
import { updateStatusText } from "./updateStatus.ts";
import { hubApi } from "./voice.ts";

export function GeneralSettings({
  settings,
  microphones,
  microphoneTest,
  microphonePermission,
  updates,
  systemLanguages,
}: {
  settings: Settings;
  microphones: MicrophoneCatalog;
  microphoneTest: MicrophoneTest;
  microphonePermission: PermissionState;
  updates: UpdatesSnapshot;
  systemLanguages: readonly string[];
}) {
  const locale = useLocale();
  const microphoneAction = useAction();
  const devices = microphones.kind === "ready" ? microphones.devices : [];
  const selected = settings.microphone;
  const missing = selected !== null && !devices.some((device) => device.uid === selected.uid);
  const microphoneOptions = [
    { value: "", label: t(locale, "general.microphoneSystemDefault") },
    ...devices.map((device) => ({ value: device.uid, label: device.name })),
    ...(missing
      ? [
          {
            value: selected.uid,
            label: t(
              locale,
              microphones.kind === "ready"
                ? "general.microphoneUnavailable"
                : "general.microphoneSaved",
              { name: selected.name },
            ),
          },
        ]
      : []),
  ];
  const defaultName =
    microphones.kind === "ready"
      ? devices.find((device) => device.uid === microphones.defaultUid)?.name
      : undefined;
  let microphoneDetail = t(locale, "general.microphoneDetail");
  if (microphones.kind === "loading") {
    microphoneDetail = t(locale, "general.microphoneLoading");
  } else if (microphones.kind === "unavailable") {
    microphoneDetail = microphones.message;
  } else if (missing) {
    microphoneDetail = t(locale, "general.microphoneMissing");
  } else if (devices.length === 0) {
    microphoneDetail = t(locale, "general.microphoneNone");
  } else if (selected === null && defaultName) {
    microphoneDetail = t(locale, "general.microphoneCurrent", { name: defaultName });
  }

  const microphoneUid = selected?.uid ?? "";

  function changeMicrophone(uid: string) {
    const microphone = uid === "" ? null : devices.find((device) => device.uid === uid);
    if (microphone === undefined) return;
    void microphoneAction.run(
      () => hubApi().updateSettings({ microphone }),
      t(locale, "general.microphoneSaveFailed"),
    );
  }

  const languageAction = useAction();

  function changeLanguage(dictationLanguage: DictationLanguage) {
    void languageAction.run(
      () => hubApi().updateSettings({ dictationLanguage }),
      t(locale, "general.dictationLanguageSaveFailed"),
    );
  }

  const uiLanguageAction = useAction();
  const uiLanguageOptions = [
    { value: "system", label: t(locale, "uiLanguageSystem") },
    ...UI_LANGUAGES.map((language) => ({ value: language, label: endonym(language) })),
  ] satisfies readonly { value: UiLanguageSetting; label: string }[];

  function changeUiLanguage(setting: UiLanguageSetting) {
    void uiLanguageAction.run(
      () => hubApi().updateSettings({ uiLanguage: setting }),
      t(locale, "uiLanguageSaveFailed"),
    );
  }

  const clipboardAction = useAction();
  const changeClipboard = (copyToClipboard: boolean) =>
    update(clipboardAction, { copyToClipboard }, locale);

  const channelAction = useAction();
  const channelLabels = {
    stable: t(locale, "general.updateChannelStable"),
    nightly: t(locale, "general.updateChannelNightly"),
  } satisfies Record<UpdateChannel, string>;
  const updateChannels = UPDATE_CHANNELS.map((value) => ({ value, label: channelLabels[value] }));

  function changeChannel(channel: UpdateChannel) {
    void channelAction.run(
      () => hubApi().updateSettings({ updateChannel: channel }),
      t(locale, "general.updateChannelSaveFailed"),
    );
  }

  return (
    <div {...stylex.props(styles.page)}>
      <Section label={t(locale, "general.inputSection")}>
        <Card>
          <MicrophoneRow
            detail={microphoneDetail}
            test={microphoneTest}
            permission={microphonePermission}
            canTest={microphones.kind === "ready" && devices.length > 0 && !missing}
            onReset={resetTo(microphoneUid, "", changeMicrophone)}
            disabled={microphoneAction.pending}
          >
            <Select
              id="setting-microphone"
              value={microphoneUid}
              options={microphoneOptions}
              disabled={microphoneAction.pending}
              style={styles.select}
              onChange={changeMicrophone}
            />
          </MicrophoneRow>
        </Card>
        {microphoneAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {microphoneAction.error}
          </p>
        )}
      </Section>

      <Section label={t(locale, "general.dictationLanguageSection")}>
        <Card>
          <Row
            title={t(locale, "general.dictationLanguageTitle")}
            detail={t(locale, "general.dictationLanguageDetail")}
            onReset={resetTo(
              settings.dictationLanguage,
              systemDictationLanguage(systemLanguages),
              changeLanguage,
            )}
          >
            <Select
              id="setting-dictation-language"
              style={styles.select}
              value={settings.dictationLanguage}
              options={dictationLanguageOptions(locale)}
              onChange={changeLanguage}
            />
          </Row>
        </Card>
        {languageAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {languageAction.error}
          </p>
        )}
      </Section>

      <Section label={t(locale, "uiLanguageSection")}>
        <Card>
          <Row
            title={t(locale, "uiLanguageTitle")}
            detail={t(locale, "uiLanguageDetail", {
              language: endonym(uiLanguage("system", systemLanguages)),
            })}
            onReset={resetTo(settings.uiLanguage, DEFAULT_SETTINGS.uiLanguage, changeUiLanguage)}
          >
            <Select
              id="setting-ui-language"
              style={styles.select}
              value={settings.uiLanguage}
              options={uiLanguageOptions}
              onChange={changeUiLanguage}
            />
          </Row>
        </Card>
        {uiLanguageAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {uiLanguageAction.error}
          </p>
        )}
      </Section>

      <Section label={t(locale, "general.afterDictationSection")}>
        <Card>
          <Row
            nativeLabel
            title={t(locale, "general.clipboardTitle")}
            detail={t(locale, "general.clipboardDetail")}
            onReset={resetTo(
              settings.copyToClipboard,
              DEFAULT_SETTINGS.copyToClipboard,
              changeClipboard,
            )}
          >
            <Switch
              id="setting-copy-to-clipboard"
              checked={settings.copyToClipboard}
              onChange={changeClipboard}
            />
          </Row>
        </Card>
        {clipboardAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {clipboardAction.error}
          </p>
        )}
      </Section>

      <Section label={t(locale, "general.aboutSection")}>
        <Card>
          <Row
            title={t(locale, "general.updateChannelTitle")}
            detail={t(locale, "general.updateChannelDetail")}
            disabled={updates.status.kind === "installing"}
            onReset={resetTo(updates.channel, updates.installedChannel, changeChannel)}
          >
            <Select
              id="setting-update-channel"
              style={styles.select}
              value={updates.channel}
              options={updateChannels}
              disabled={updates.status.kind === "installing"}
              onChange={changeChannel}
            />
          </Row>
          <div {...stylex.props(styles.row)}>
            <div {...stylex.props(styles.rowText)}>
              <span {...stylex.props(styles.rowTitle)}>
                {t(locale, "general.installedVersionTitle")}
              </span>
              <p {...stylex.props(styles.rowDetail)}>
                {updates.version} · {channelLabels[updates.installedChannel]}
              </p>
            </div>
          </div>
          <div {...stylex.props(styles.row)}>
            <div {...stylex.props(styles.rowText)}>
              <span {...stylex.props(styles.rowTitle)}>
                {t(locale, "general.updateStatusTitle")}
              </span>
              <p role="status" aria-live="polite" {...stylex.props(styles.rowDetail)}>
                {updateStatusText(updates.status, locale)}
              </p>
              {channelAction.error && (
                <p role="alert" {...stylex.props(pageStyles.error)}>
                  {channelAction.error}
                </p>
              )}
            </div>
          </div>
        </Card>
      </Section>
    </div>
  );
}
