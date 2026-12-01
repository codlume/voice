import * as stylex from "@stylexjs/stylex";

import type { Hotkey, ModelStatus, OptionCharacters, Settings } from "../shared/api.ts";
import { DEFAULT_SETTINGS, hotkeys } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";
import { Button } from "./Button.tsx";
import { Card } from "./Card.tsx";
import { dictatesWithFn, dictationKeys, hotkeyLabel } from "./hotkeys.ts";
import { Keys } from "./Keycap.tsx";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { Select } from "./Select.tsx";
import { GlobeHint, resetTo, Row, Section, styles, update } from "./settingsParts.tsx";
import { rightOptionNote, shortcutKeys } from "./shortcutCapture.ts";
import { ShortcutPicker } from "./ShortcutPicker.tsx";
import { jumpShortcuts, shortcuts } from "./shortcuts.ts";
import { shortcutsHint } from "./transformsView.ts";
import { useAction } from "./useAction.ts";
import { useKeyboardLayout } from "./useKeyboardLayout.ts";

const TOGGLE_OFF = "off";
type ToggleChoice = Hotkey | typeof TOGGLE_OFF;

function ShortcutRow({
  title,
  detail,
  keys,
}: {
  title: string;
  detail?: string | undefined;
  keys: readonly string[] | null;
}) {
  return (
    <div {...stylex.props(styles.row)}>
      <div {...stylex.props(styles.rowText)}>
        <span {...stylex.props(styles.rowTitle)}>{title}</span>
        {detail && <p {...stylex.props(styles.rowDetail)}>{detail}</p>}
      </div>
      <Keys keys={keys} />
    </div>
  );
}

export function ShortcutsSettings({
  settings,
  transformModel,
  optionCharacters,
  onOpenTransforms,
}: {
  settings: Settings;
  transformModel: ModelStatus;
  optionCharacters: OptionCharacters;
  onOpenTransforms: () => void;
}) {
  const locale = useLocale();
  const hotkeyAction = useAction();
  const meetingAction = useAction();
  const layout = useKeyboardLayout();
  const transforms = settings.transforms;
  const hotkeyOptions = hotkeys.map((value) => ({ value, label: hotkeyLabel(value, locale) }));
  const changeHotkey = (hotkey: Hotkey) => update(hotkeyAction, { hotkey }, locale);
  const toggleChoice: ToggleChoice = settings.toggleHotkey ?? TOGGLE_OFF;
  const changeToggle = (choice: ToggleChoice) =>
    update(hotkeyAction, { toggleHotkey: choice === TOGGLE_OFF ? null : choice }, locale);
  const toggleOptions: readonly { value: ToggleChoice; label: string }[] = [
    { value: TOGGLE_OFF, label: t(locale, "shortcuts.toggleOff") },
    ...hotkeyOptions.filter((option) => option.value !== settings.hotkey),
  ];
  return (
    <div {...stylex.props(styles.page)}>
      <Section label={t(locale, "shortcuts.dictationSection")}>
        <Card>
          <Row
            title={t(locale, "shortcuts.holdToTalkTitle")}
            detail={t(locale, "shortcuts.holdToTalkDetail")}
            onReset={resetTo(settings.hotkey, DEFAULT_SETTINGS.hotkey, changeHotkey)}
          >
            <Select
              id="setting-hotkey"
              style={styles.select}
              value={settings.hotkey}
              options={hotkeyOptions}
              onChange={changeHotkey}
            />
          </Row>
          <Row
            title={t(locale, "shortcuts.toggleDictationTitle")}
            detail={t(locale, "shortcuts.toggleDictationDetail")}
            onReset={resetTo(toggleChoice, TOGGLE_OFF, changeToggle)}
          >
            <Select
              id="setting-toggle-hotkey"
              style={styles.select}
              value={toggleChoice}
              options={toggleOptions}
              onChange={changeToggle}
            />
          </Row>
          <ShortcutRow
            title={t(locale, "shortcuts.cancelDictationTitle")}
            detail={t(locale, "shortcuts.cancelDictationDetail")}
            keys={["Esc"]}
          />
        </Card>
        {hotkeyAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {hotkeyAction.error}
          </p>
        )}
        {dictatesWithFn(settings) && <GlobeHint style={styles.note} />}
        {settings.hotkey === "rightOption" && (
          <p {...stylex.props(styles.hint, styles.note)}>
            {rightOptionNote(optionCharacters, layout, locale)}
          </p>
        )}
      </Section>

      <Section label={t(locale, "shortcuts.meetingsSection")}>
        <Card>
          <div {...stylex.props(styles.row)}>
            <div {...stylex.props(styles.rowText)}>
              <ShortcutPicker
                label={t(locale, "shortcuts.meetingShortcutTitle")}
                value={settings.meetingShortcut}
                others={transforms.items}
                layout={layout}
                optionCharacters={optionCharacters}
                dictationKeys={dictationKeys(settings)}
                invalid={false}
                onChange={(meetingShortcut) => update(meetingAction, { meetingShortcut }, locale)}
              />
            </div>
          </div>
        </Card>
        <p {...stylex.props(styles.hint, styles.note)}>{t(locale, "shortcuts.meetingHint")}</p>
        {meetingAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {meetingAction.error}
          </p>
        )}
      </Section>

      <Section label={t(locale, "shortcuts.transformsSection")}>
        {transforms.items.length > 0 && (
          <Card style={!transforms.enabled && styles.disabled}>
            {transforms.items.map((transform) => (
              <ShortcutRow
                key={transform.id}
                title={transform.name}
                keys={transform.shortcut && shortcutKeys(transform.shortcut, layout, locale)}
              />
            ))}
          </Card>
        )}
        <p {...stylex.props(styles.hint, styles.note)}>
          {shortcutsHint(transforms, transformModel, locale)}{" "}
          <Button variant="text" onClick={onOpenTransforms}>
            <span {...stylex.props(styles.link)}>{t(locale, "shortcuts.openTransforms")}</span>
          </Button>
        </p>
      </Section>

      <Section label={t(locale, "shortcuts.voiceWindowSection")}>
        <Card>
          <ShortcutRow
            title={t(locale, "shortcuts.toggleSidebarTitle")}
            keys={shortcuts.toggleSidebar.keys}
          />
          <ShortcutRow
            title={t(locale, "shortcuts.openSettingsTitle")}
            keys={shortcuts.openSettings.keys}
          />
          <ShortcutRow
            title={t(locale, "shortcuts.closeSettingsTitle")}
            detail={t(locale, "shortcuts.closeSettingsDetail")}
            keys={["Esc"]}
          />
          <ShortcutRow
            title={t(locale, "shortcuts.searchHistoryTitle")}
            detail={t(locale, "shortcuts.searchHistoryDetail")}
            keys={shortcuts.searchHistory.keys}
          />
          <ShortcutRow
            title={t(locale, "shortcuts.goToSidebarItemTitle")}
            detail={t(locale, "shortcuts.goToSidebarItemDetail")}
            keys={["⌘", `1–${jumpShortcuts.length}`]}
          />
          <ShortcutRow title={t(locale, "shortcuts.zoomInTitle")} keys={["⌘", "+"]} />
          <ShortcutRow title={t(locale, "shortcuts.zoomOutTitle")} keys={["⌘", "-"]} />
          <ShortcutRow title={t(locale, "shortcuts.actualSizeTitle")} keys={["⌘", "0"]} />
        </Card>
      </Section>
    </div>
  );
}
