import { Dialog } from "@base-ui/react/dialog";
import { Field } from "@base-ui/react/field";
import * as stylex from "@stylexjs/stylex";
import { useState, type KeyboardEvent } from "react";

import { t, type MessageKey } from "../shared/i18n/catalog.ts";
import type { Folder, FolderDraft } from "../shared/meetings.ts";
import { Button } from "./Button.tsx";
import { DialogFrame } from "./ConfirmDialog.tsx";
import { Input } from "./Input.tsx";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { styles as record } from "./RecordList.tsx";
import { Segmented, styles as settings } from "./settingsParts.tsx";
import { useAction } from "./useAction.ts";

type Kind = FolderDraft["kind"];

const kinds = [
  { value: "manual", label: "meetingsFolderManual" },
  { value: "auto", label: "meetingsFolderAutomatic" },
] as const satisfies readonly { value: Kind; label: MessageKey }[];

function draftOf(name: string, kind: Kind, keyword: string): FolderDraft | null {
  if (name.trim() === "") return null;
  if (kind === "manual") return { name: name.trim(), kind };
  if (keyword.trim() === "") return null;
  return { name: name.trim(), kind, rule: { kind: "titleContains", text: keyword.trim() } };
}

/**
 * Creates a folder, or edits `folder`. `save` gets the draft and closes the dialog once it
 * resolves; a rejection stays in the dialog as an error.
 */
export function FolderDialog({
  folder,
  open,
  onOpenChange,
  save,
}: {
  folder: Folder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  save: (draft: FolderDraft) => Promise<void>;
}) {
  const [name, setName] = useState(folder?.name ?? "");
  const [kind, setKind] = useState<Kind>(folder?.kind ?? "manual");
  const [keyword, setKeyword] = useState(folder?.kind === "auto" ? folder.rule.text : "");
  const [tried, setTried] = useState(false);
  const { pending, error, run } = useAction();
  const locale = useLocale();
  const draft = draftOf(name, kind, keyword);

  function submit() {
    if (pending) return;
    setTried(true);
    if (!draft) return;
    void run(
      async () => {
        await save(draft);
        onOpenChange(false);
      },
      t(locale, "meetingsFolderSaveFailed"),
    );
  }
  const saveOnEnter = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) submit();
  };
  const nameMissing = tried && name.trim() === "";
  const keywordMissing = tried && kind === "auto" && keyword.trim() === "";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DialogFrame
        title={folder ? t(locale, "meetingsFolderEdit") : t(locale, "meetingsNewFolder")}
        actions={
          <Button disabled={pending} onClick={submit}>
            {folder ? t(locale, "meetingsSave") : t(locale, "meetingsFolderCreate")}
          </Button>
        }
      >
        <div {...stylex.props(record.fields)}>
          <Field.Root invalid={nameMissing} {...stylex.props(record.field)}>
            <Field.Label {...stylex.props(settings.rowTitle)}>
              {t(locale, "meetingsFolderName")}
            </Field.Label>
            <Input
              autoFocus
              value={name}
              placeholder={t(locale, "meetingsFolderNamePlaceholder")}
              invalid={nameMissing}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={saveOnEnter}
            />
            {nameMissing && (
              <Field.Error match {...stylex.props(pageStyles.error)}>
                {t(locale, "meetingsFolderNameMissing")}
              </Field.Error>
            )}
          </Field.Root>
          <Field.Root {...stylex.props(record.field)}>
            <Field.Label {...stylex.props(settings.rowTitle)}>
              {t(locale, "meetingsFolderType")}
            </Field.Label>
            <Segmented
              options={kinds.map(({ value, label }) => ({ value, label: t(locale, label) }))}
              value={kind}
              onChange={setKind}
            />
            <Field.Description {...stylex.props(settings.hint)}>
              {kind === "manual"
                ? t(locale, "meetingsFolderManualHint")
                : t(locale, "meetingsFolderAutoHint")}
            </Field.Description>
          </Field.Root>
          {kind === "auto" && (
            <Field.Root invalid={keywordMissing} {...stylex.props(record.field)}>
              <Field.Label {...stylex.props(settings.rowTitle)}>
                {t(locale, "meetingsFolderKeyword")}
              </Field.Label>
              <Input
                value={keyword}
                placeholder={t(locale, "meetingsFolderKeywordPlaceholder")}
                invalid={keywordMissing}
                onChange={(event) => setKeyword(event.target.value)}
                onKeyDown={saveOnEnter}
              />
              {keywordMissing && (
                <Field.Error match {...stylex.props(pageStyles.error)}>
                  {t(locale, "meetingsFolderKeywordMissing")}
                </Field.Error>
              )}
            </Field.Root>
          )}
        </div>
        {error && (
          <p role="alert" {...stylex.props(pageStyles.error, record.saveError)}>
            {error}
          </p>
        )}
      </DialogFrame>
    </Dialog.Root>
  );
}
