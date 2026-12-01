import * as stylex from "@stylexjs/stylex";
import { useId, useState, type KeyboardEvent } from "react";

import type { Hotkey, OptionCharacters } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";
import type { Modifier, Shortcut, ShortcutHolder } from "../shared/transforms.ts";
import { Button } from "./Button.tsx";
import { Keys } from "./Keycap.tsx";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { styles as form } from "./RecordList.tsx";
import { styles as settings } from "./settingsParts.tsx";
import {
  capture,
  heldModifiers,
  modifierKeys,
  shortcutKeys,
  shortcutNotes,
  type KeyboardLayout,
} from "./shortcutCapture.ts";
import { color, radius, space } from "./tokens.stylex.ts";

const styles = stylex.create({
  row: { display: "flex", alignItems: "center", gap: space.sm },
  picker: {
    display: "flex",
    alignItems: "center",
    gap: 4,
    minWidth: 160,
    minHeight: 32,
    paddingBlock: 4,
    paddingInline: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: { default: color.border, ":focus": color.input },
    borderRadius: radius.medium,
    backgroundColor: color.card,
    color: color.foreground,
    font: "inherit",
    fontSize: 13,
    textAlign: "left",
    cursor: "pointer",
  },
  recording: { borderColor: { default: color.primary, ":focus": color.primary } },
  placeholder: { color: color.mutedForeground },
});

type Recording = { modifiers: readonly Modifier[]; refusal: string | null };

export function ShortcutPicker({
  label,
  value,
  others,
  layout,
  optionCharacters,
  dictationKeys,
  invalid,
  onChange,
}: {
  label?: string;
  value: Shortcut | null;
  others: readonly ShortcutHolder[];
  layout: KeyboardLayout | null;
  optionCharacters: OptionCharacters;
  dictationKeys: readonly Hotkey[];
  invalid: boolean;
  onChange: (shortcut: Shortcut | null) => void;
}) {
  const locale = useLocale();
  const labelId = useId();
  const hintId = useId();
  const [recording, setRecording] = useState<Recording | null>(null);
  const start = () => setRecording({ modifiers: [], refusal: null });

  function onKeyDown(event: KeyboardEvent) {
    if (recording === null) return;
    const result = capture(event, { others, layout, locale });
    if (result.kind === "pass") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    switch (result.kind) {
      case "cancel":
        setRecording(null);
        return;
      case "clear":
        onChange(null);
        setRecording(null);
        return;
      case "pending":
        setRecording({ modifiers: result.modifiers, refusal: null });
        return;
      case "refused":
        setRecording({ modifiers: [], refusal: result.message });
        return;
      case "recorded":
        onChange(result.shortcut);
        setRecording(null);
        return;
      default: {
        const exhaustive: never = result;
        return exhaustive;
      }
    }
  }

  const notes =
    value === null ? [] : shortcutNotes(value, dictationKeys, optionCharacters, layout, locale);
  return (
    <div {...stylex.props(form.field)}>
      <span id={labelId} {...stylex.props(settings.rowTitle)}>
        {label ?? t(locale, "shortcuts.pickerLabel")}
      </span>
      <div {...stylex.props(styles.row)}>
        <button
          type="button"
          aria-labelledby={labelId}
          aria-describedby={hintId}
          aria-invalid={invalid || undefined}
          // Not on focus: the window regaining focus refocuses the picker, and the next key press
          // would replace the shortcut. Space and Enter click the button, so keyboards still record.
          onClick={start}
          onBlur={() => setRecording(null)}
          onKeyDown={onKeyDown}
          onKeyUp={(event) => {
            if (recording && recording.refusal === null) {
              setRecording({ modifiers: heldModifiers(event), refusal: null });
            }
          }}
          {...stylex.props(
            styles.picker,
            invalid && form.invalid,
            recording !== null && styles.recording,
          )}
        >
          {recording !== null ? (
            recording.modifiers.length > 0 ? (
              <Keys keys={modifierKeys(recording.modifiers)} />
            ) : (
              <span {...stylex.props(styles.placeholder)}>
                {t(locale, "shortcuts.pickerRecordingPlaceholder")}
              </span>
            )
          ) : value !== null ? (
            <Keys keys={shortcutKeys(value, layout, locale)} />
          ) : (
            <span {...stylex.props(styles.placeholder)}>{t(locale, "shortcuts.pickerEmpty")}</span>
          )}
        </button>
        {value !== null && recording === null && (
          <Button variant="text" onClick={() => onChange(null)}>
            {t(locale, "shortcuts.pickerRemove")}
          </Button>
        )}
      </div>
      <p id={hintId} {...stylex.props(settings.hint)}>
        {recording !== null
          ? t(locale, "shortcuts.pickerRecordingHint")
          : t(locale, "shortcuts.pickerIdleHint")}
      </p>
      {recording?.refusal && (
        <p role="alert" {...stylex.props(pageStyles.error)}>
          {recording.refusal}
        </p>
      )}
      {recording === null &&
        notes.map((note) => (
          <p key={note} {...stylex.props(settings.hint)}>
            {note}
          </p>
        ))}
    </div>
  );
}
