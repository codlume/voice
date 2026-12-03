import { Field } from "@base-ui/react/field";
import * as stylex from "@stylexjs/stylex";

import type { Hotkey, OptionCharacters } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";
import {
  INSTRUCTION_MAX_LENGTH,
  TRANSFORM_NAME_MAX_LENGTH,
  type ShortcutHolder,
  type Transform,
  type TransformProblem,
} from "../shared/transforms.ts";
import { Input } from "./Input.tsx";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { CountedField, type Editor } from "./RecordList.tsx";
import type { KeyboardLayout } from "./shortcutCapture.ts";
import { ShortcutPicker } from "./ShortcutPicker.tsx";
import { surfaces } from "./surfaces.ts";
import { color, font, leading, text } from "./tokens.stylex.ts";

const styles = stylex.create({
  // Adapted textarea (MIT, see THIRD_PARTY_NOTICES.md): grows with its text up to a cap.
  textareaFrame: { display: "flex", width: "100%" },
  textarea: {
    width: "100%",
    minHeight: 140,
    maxHeight: 256,
    paddingBlock: 5,
    paddingInline: 11,
    borderWidth: 0,
    borderRadius: "inherit",
    backgroundColor: "transparent",
    color: color.foreground,
    fontFamily: font.sans,
    fontSize: text.sm,
    lineHeight: leading.sm,
    overflowWrap: "anywhere",
    fieldSizing: "content",
    resize: "none",
    outline: "none",
    "::placeholder": { color: color.mutedForeground },
  },
});

export function TransformFields({
  editor: { draft, edit, shown, message, saveOnEnter },
  others,
  layout,
  optionCharacters,
  dictationKeys,
}: {
  editor: Editor<Transform, TransformProblem["field"]>;
  others: readonly ShortcutHolder[];
  layout: KeyboardLayout | null;
  optionCharacters: OptionCharacters;
  dictationKeys: readonly Hotkey[];
}) {
  const locale = useLocale();
  return (
    <>
      <CountedField
        label={t(locale, "transformsName")}
        length={draft.name.length}
        max={TRANSFORM_NAME_MAX_LENGTH}
        problem={message("name")}
      >
        <Input
          value={draft.name}
          maxLength={TRANSFORM_NAME_MAX_LENGTH}
          autoComplete="off"
          placeholder={t(locale, "transformsNamePlaceholder")}
          invalid={shown?.field === "name"}
          onChange={(event) => edit({ name: event.currentTarget.value })}
          onKeyDown={saveOnEnter}
        />
      </CountedField>
      <CountedField
        label={t(locale, "transformsInstruction")}
        length={draft.instruction.length}
        max={INSTRUCTION_MAX_LENGTH}
        problem={message("instruction")}
      >
        <span
          {...stylex.props(
            surfaces.control,
            surfaces.field,
            shown?.field === "instruction" && surfaces.fieldInvalid,
            styles.textareaFrame,
          )}
        >
          <Field.Control
            render={<textarea />}
            value={draft.instruction}
            maxLength={INSTRUCTION_MAX_LENGTH}
            placeholder={t(locale, "transformsInstructionPlaceholder")}
            onValueChange={(instruction) => edit({ instruction })}
            {...stylex.props(styles.textarea)}
          />
        </span>
      </CountedField>
      <ShortcutPicker
        value={draft.shortcut}
        others={others}
        layout={layout}
        optionCharacters={optionCharacters}
        dictationKeys={dictationKeys}
        invalid={shown?.field === "shortcut"}
        onChange={(shortcut) => edit({ shortcut })}
      />
      {message("shortcut") && (
        <p role="alert" {...stylex.props(pageStyles.error)}>
          {message("shortcut")}
        </p>
      )}
    </>
  );
}
