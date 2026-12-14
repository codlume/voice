import * as stylex from "@stylexjs/stylex";
import { Trash2Icon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import type { ModelStatus, OptionCharacters, Settings, SettingsPatch } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";
import {
  newTransformId,
  restoreDefaults,
  transformProblem,
  type LastTransform,
  type Transform,
} from "../shared/transforms.ts";
import { Button } from "./Button.tsx";
import { Card } from "./Card.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import { dictationKeys } from "./hotkeys.ts";
import { Keys } from "./Keycap.tsx";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { RecordEditor, type Copy } from "./RecordList.tsx";
import { rethrowUncaught } from "./rethrowUncaught.ts";
import { Select } from "./Select.tsx";
import { styles as settingsStyles } from "./settingsParts.tsx";
import { meetingShortcutHolder, shortcutKeys } from "./shortcutCapture.ts";
import { Switch } from "./Switch.tsx";
import { color, font, leading, motion, radius, space, text } from "./tokens.stylex.ts";
import { TransformFields } from "./TransformFields.tsx";
import {
  askToDelete,
  asksBeforeTurningOn,
  autoApplyChoice,
  autoApplyOptions,
  cancelDelete,
  confirmDelete,
  firstLine,
  modelLine,
  NO_AUTO_APPLY,
  openEditor,
  restoreDescription,
  TRANSFORM_MODEL_SIZE,
  type EditorModal,
  type Modal,
} from "./transformsView.ts";
import { useAction } from "./useAction.ts";
import { useKeyboardLayout } from "./useKeyboardLayout.ts";
import { hubApi } from "./voice.ts";

const styles = stylex.create({
  page: { display: "flex", flexDirection: "column", gap: space.xl },
  header: { display: "flex", flexDirection: "column", gap: space.sm },
  subtitle: { margin: 0, color: color.mutedForeground },
  sectionHead: { display: "flex", alignItems: "center", gap: space.sm },
  sectionTitle: { flexGrow: 1 },
  // Adapted list row (MIT, see THIRD_PARTY_NOTICES.md): hairline-divided rows that tint on hover,
  // each one button that opens the editor.
  list: {
    margin: 0,
    padding: 0,
    overflow: "hidden",
    borderRadius: `calc(${radius.large} - 1px)`,
    listStyle: "none",
  },
  item: {
    borderTopWidth: { default: 1, ":first-child": 0 },
    borderTopStyle: "solid",
    borderTopColor: `color-mix(in srgb, ${color.border} 50%, transparent)`,
  },
  row: {
    display: "flex",
    alignItems: "center",
    gap: space.base,
    width: "100%",
    minHeight: 44,
    paddingBlock: space.md,
    paddingInline: space.base,
    borderWidth: 0,
    backgroundColor: { default: "transparent", ":hover": color.accent },
    color: color.foreground,
    fontFamily: font.sans,
    textAlign: "left",
    cursor: "pointer",
    outlineOffset: -2,
    transitionProperty: "background-color",
    transitionDuration: { default: motion.fast, [motion.reduced]: "0s" },
  },
  rowText: { display: "flex", flexDirection: "column", gap: 2, flexGrow: 1, minWidth: 0 },
  rowTitle: {
    overflow: "hidden",
    fontSize: text.sm,
    fontWeight: 500,
    lineHeight: leading.sm,
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  rowDetail: {
    overflow: "hidden",
    color: color.mutedForeground,
    fontSize: text.xs,
    lineHeight: leading.xs,
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  last: {
    display: "grid",
    gridTemplateColumns: {
      default: "repeat(2, minmax(0, 1fr))",
      "@media (max-width: 780px)": "minmax(0, 1fr)",
    },
    gap: space.lg,
    padding: space.lg,
  },
  lastColumn: { display: "flex", flexDirection: "column", gap: space.sm, minWidth: 0 },
  lastText: {
    flexGrow: 1,
    maxHeight: 200,
    margin: 0,
    overflowY: "auto",
    fontSize: text.sm,
    lineHeight: leading.sm,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
  empty: { padding: space.lg },
});

const editorCopy = (locale: string | undefined): Pick<Copy, "editor" | "saveFailed"> => ({
  editor: {
    add: { title: t(locale, "transformsCreateTitle"), save: t(locale, "transformsCreateSave") },
    edit: { title: t(locale, "transformsEditTitle"), save: t(locale, "transformsEditSave") },
  },
  saveFailed: t(locale, "transformsSaveFailed"),
});

const normalize = (draft: Transform): Transform => ({
  ...draft,
  name: draft.name.trim(),
  instruction: draft.instruction.trim(),
});

const saveItems = (next: readonly Transform[]) =>
  hubApi().updateSettings({ transforms: { items: next } });

const blank = (): Transform => ({
  id: newTransformId(),
  name: "",
  instruction: "",
  shortcut: null,
});

export function Transforms({
  settings,
  model,
  optionCharacters,
  onOpenModels,
}: {
  settings: Settings;
  model: ModelStatus;
  optionCharacters: OptionCharacters;
  onOpenModels: () => void;
}) {
  const locale = useLocale();
  const switchId = useId();
  const autoApplyId = useId();
  const { enabled, items, autoApply } = settings.transforms;
  const layout = useKeyboardLayout();
  const meeting = meetingShortcutHolder(settings.meetingShortcut, locale);
  const [modal, setModal] = useState<Modal | null>(null);
  const createRef = useRef<HTMLButtonElement>(null);
  const action = useAction();
  const line = modelLine(enabled, model, locale);

  const update = (transforms: NonNullable<SettingsPatch["transforms"]>, failed: string) =>
    action.run(() => hubApi().updateSettings({ transforms }), failed);
  const setOpen = (open: boolean) => setModal((current) => current && { ...current, open });
  const clearOnClose = (open: boolean) => {
    if (!open) setModal(null);
  };
  const turn = (on: boolean) => {
    if (asksBeforeTurningOn(on, model)) setModal({ kind: "download", open: true });
    else void update({ enabled: on }, t(locale, "transformsTurnFailed"));
  };
  const edit = (kind: EditorModal["kind"], transform: Transform) =>
    setModal(openEditor(kind, transform, crypto.randomUUID()));
  const changeEditor = (change: (editor: EditorModal) => EditorModal) =>
    setModal((current) =>
      current?.kind === "add" || current?.kind === "edit" ? change(current) : current,
    );

  return (
    <div {...stylex.props(styles.page)}>
      <header {...stylex.props(styles.header)}>
        <h1 {...stylex.props(pageStyles.headline)}>{t(locale, "transformsTitle")}</h1>
        <p {...stylex.props(styles.subtitle)}>{t(locale, "transformsSubtitle")}</p>
      </header>

      <Card>
        <div {...stylex.props(settingsStyles.row)}>
          <div {...stylex.props(settingsStyles.rowText)}>
            <label htmlFor={switchId} {...stylex.props(settingsStyles.rowTitle)}>
              {t(locale, "transformsSwitch")}
            </label>
            <p {...stylex.props(settingsStyles.rowDetail)}>
              {line.text}{" "}
              {line.linksToModels && (
                <Button variant="text" onClick={onOpenModels}>
                  <span {...stylex.props(settingsStyles.link)}>
                    {t(locale, "transformsOpenModels")}
                  </span>
                </Button>
              )}
            </p>
          </div>
          <Switch id={switchId} checked={enabled} onChange={turn} />
        </div>
        <div {...stylex.props(settingsStyles.row, !enabled && settingsStyles.disabled)}>
          <div {...stylex.props(settingsStyles.rowText)}>
            <label htmlFor={autoApplyId} {...stylex.props(settingsStyles.rowTitle)}>
              {t(locale, "transformsAfterDictation")}
            </label>
            <p {...stylex.props(settingsStyles.rowDetail)}>
              {t(locale, "transformsAfterDictationDetail")}
            </p>
          </div>
          <Select
            id={autoApplyId}
            value={autoApply ?? NO_AUTO_APPLY}
            options={autoApplyOptions(items, locale)}
            disabled={!enabled}
            onChange={(value) => {
              void update(
                { autoApply: autoApplyChoice(items, value) },
                t(locale, "transformsAutoApplyFailed"),
              );
            }}
          />
        </div>
      </Card>
      {action.error && (
        <p role="alert" {...stylex.props(pageStyles.error)}>
          {action.error}
        </p>
      )}

      <section aria-label={t(locale, "transformsList")} {...stylex.props(settingsStyles.section)}>
        <div {...stylex.props(styles.sectionHead)}>
          <h2 {...stylex.props(settingsStyles.sectionLabel, styles.sectionTitle)}>
            {t(locale, "transformsList")}
          </h2>
          <Button variant="secondary" onClick={() => setModal({ kind: "restore", open: true })}>
            {t(locale, "transformsRestoreDefaults")}
          </Button>
          <Button ref={createRef} onClick={() => edit("add", blank())}>
            {t(locale, "transformsCreate")}
          </Button>
        </div>
        {items.length === 0 ? (
          <Card style={styles.empty}>
            <p {...stylex.props(settingsStyles.hint)}>{t(locale, "transformsEmpty")}</p>
          </Card>
        ) : (
          <Card>
            <ul {...stylex.props(styles.list)}>
              {items.map((transform) => (
                <li key={transform.id} {...stylex.props(styles.item)}>
                  <button
                    type="button"
                    aria-label={t(locale, "transformsEditNamed", { name: transform.name })}
                    onClick={() => edit("edit", transform)}
                    {...stylex.props(styles.row)}
                  >
                    <span {...stylex.props(styles.rowText)}>
                      <span {...stylex.props(styles.rowTitle)}>{transform.name}</span>
                      <span {...stylex.props(styles.rowDetail)}>
                        {firstLine(transform.instruction)}
                      </span>
                    </span>
                    <Keys
                      keys={transform.shortcut && shortcutKeys(transform.shortcut, layout, locale)}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <LastTransformPanel />

      <p {...stylex.props(settingsStyles.hint)}>{t(locale, "transformsPrivacy")}</p>

      {(modal?.kind === "add" || modal?.kind === "edit") && (
        <RecordEditor
          key={modal.key}
          mode={modal.kind}
          initial={modal.transform}
          records={items}
          copy={editorCopy(locale)}
          save={saveItems}
          normalize={normalize}
          problem={(transform, others) => transformProblem(transform, [...others, meeting], locale)}
          wide
          renderFields={(editor) => (
            <TransformFields
              editor={editor}
              others={[...items.filter(({ id }) => id !== editor.draft.id), meeting]}
              layout={layout}
              optionCharacters={optionCharacters}
              dictationKeys={dictationKeys(settings)}
            />
          )}
          renderFooter={() =>
            modal.kind === "edit" && (
              <>
                <Button variant="ghostDestructive" onClick={() => changeEditor(askToDelete)}>
                  <Trash2Icon size={16} aria-hidden />
                  {t(locale, "transformsDeleteTransform")}
                </Button>
                <ConfirmDialog
                  open={modal.deletion === "confirming"}
                  onOpenChange={(open) => {
                    if (!open) changeEditor(cancelDelete);
                  }}
                  finalFocus={modal.deletion === "confirmed" ? createRef : undefined}
                  title={t(locale, "transformsDeleteTitle")}
                  description={t(locale, "transformsDeleteDescription", {
                    name: modal.transform.name,
                  })}
                  actions={[
                    {
                      label: t(locale, "transformsDelete"),
                      variant: "destructive",
                      onClick: () => {
                        changeEditor(confirmDelete);
                        void update(
                          { items: items.filter(({ id }) => id !== modal.transform.id) },
                          t(locale, "transformsDeleteFailed"),
                        );
                      },
                    },
                  ]}
                />
              </>
            )
          }
          finalFocus={modal.deletion === "confirmed" ? createRef : undefined}
          open={modal.open}
          onOpenChange={setOpen}
          onOpenChangeComplete={clearOnClose}
        />
      )}
      {modal?.kind === "restore" && (
        <ConfirmDialog
          open={modal.open}
          onOpenChange={setOpen}
          onOpenChangeComplete={clearOnClose}
          title={t(locale, "transformsRestoreTitle")}
          description={restoreDescription(items, layout, locale)}
          actions={[
            {
              label: t(locale, "transformsRestore"),
              variant: "primary",
              onClick: () => {
                void update(
                  { items: restoreDefaults(items) },
                  t(locale, "transformsRestoreFailed"),
                );
              },
            },
          ]}
        />
      )}
      {modal?.kind === "download" && (
        <ConfirmDialog
          open={modal.open}
          onOpenChange={setOpen}
          onOpenChangeComplete={clearOnClose}
          title={t(locale, "transformsDownloadTitle", { size: TRANSFORM_MODEL_SIZE })}
          description={t(locale, "transformsDownloadDescription", { size: TRANSFORM_MODEL_SIZE })}
          actions={[
            {
              label: t(locale, "transformsDownloadAndTurnOn"),
              variant: "primary",
              onClick: () => {
                void update({ enabled: true }, t(locale, "transformsTurnFailed"));
              },
            },
          ]}
        />
      )}
    </div>
  );
}

function useLastTransform(): LastTransform | null {
  const [last, setLast] = useState<LastTransform | null>(null);
  useEffect(() => {
    let answerStale = false;
    const unsubscribe = hubApi().onLastTransform((next) => {
      answerStale = true;
      setLast(next);
    });
    void hubApi()
      .getLastTransform()
      .then((first) => {
        if (!answerStale) setLast(first);
      }, rethrowUncaught);
    return () => {
      answerStale = true;
      unsubscribe();
    };
  }, []);
  return last;
}

function LastTransformPanel() {
  const locale = useLocale();
  const last = useLastTransform();
  const copy = useAction();
  return (
    <section aria-label={t(locale, "transformsLast")} {...stylex.props(settingsStyles.section)}>
      <h2 {...stylex.props(settingsStyles.sectionLabel)}>{t(locale, "transformsLast")}</h2>
      <Card>
        {last === null ? (
          <p {...stylex.props(settingsStyles.hint, styles.empty)}>
            {t(locale, "transformsLastEmpty")}
          </p>
        ) : (
          <div {...stylex.props(styles.last)}>
            <LastColumn
              title={t(locale, "transformsBefore")}
              body={last.before}
              copyLabel={t(locale, "transformsCopyOriginal")}
              onCopy={() => {
                void copy.run(
                  () => hubApi().copyLastTransform("before"),
                  t(locale, "transformsCopyOriginalFailed"),
                );
              }}
            />
            <LastColumn
              title={t(locale, "transformsAfterNamed", { name: last.name })}
              body={last.after}
              copyLabel={t(locale, "transformsCopyResult")}
              onCopy={() => {
                void copy.run(
                  () => hubApi().copyLastTransform("after"),
                  t(locale, "transformsCopyResultFailed"),
                );
              }}
            />
          </div>
        )}
      </Card>
      {copy.error && (
        <p role="alert" {...stylex.props(pageStyles.error)}>
          {copy.error}
        </p>
      )}
    </section>
  );
}

function LastColumn({
  title,
  body,
  copyLabel,
  onCopy,
}: {
  title: string;
  body: string;
  copyLabel: string;
  onCopy: () => void;
}) {
  return (
    <div {...stylex.props(styles.lastColumn)}>
      <span {...stylex.props(settingsStyles.rowTitle)}>{title}</span>
      <p {...stylex.props(styles.lastText)}>{body}</p>
      <div>
        <Button variant="secondary" onClick={onCopy}>
          {copyLabel}
        </Button>
      </div>
    </div>
  );
}
