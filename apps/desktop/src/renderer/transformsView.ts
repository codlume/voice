import type { ModelStatus } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";
import { modelById } from "../shared/models.ts";
import {
  BUILT_IN_TRANSFORMS,
  customHolderOf,
  type Transform,
  type TransformId,
  type TransformSettings,
} from "../shared/transforms.ts";
import { shortcutLabel, type KeyboardLayout } from "./shortcutCapture.ts";

export const TRANSFORM_MODEL_SIZE = modelById.transform.size;

export const NO_AUTO_APPLY = "";

export const autoApplyOptions = (items: readonly Transform[], locale: string | undefined) => [
  { value: NO_AUTO_APPLY, label: t(locale, "transformsAutoApplyNone") },
  ...items.map(({ id, name }) => ({ value: id, label: name })),
];

export const autoApplyChoice = (items: readonly Transform[], value: string): TransformId | null =>
  items.find(({ id }) => id === value)?.id ?? null;

export const asksBeforeTurningOn = (turningOn: boolean, model: ModelStatus) =>
  turningOn && model.state === "missing";

type ModelLine = { text: string; linksToModels: boolean };

export function modelLine(
  enabled: boolean,
  model: ModelStatus,
  locale: string | undefined,
): ModelLine {
  if (!enabled) return { text: t(locale, "transformsModelOff"), linksToModels: false };
  switch (model.state) {
    case "missing":
      return { text: t(locale, "transformsModelMissing"), linksToModels: true };
    case "downloading":
      return {
        text:
          model.progress === undefined
            ? t(locale, "transformsModelDownloading")
            : t(locale, "transformsModelDownloadingPercent", {
                percent: Math.round(model.progress * 100),
              }),
        linksToModels: true,
      };
    case "failed":
      return { text: t(locale, "transformsModelFailed"), linksToModels: true };
    case "installed":
    case "loading":
    case "ready":
      return { text: t(locale, "transformsModelReady"), linksToModels: false };
  }
}

export function shortcutsHint(
  { enabled, items }: TransformSettings,
  model: ModelStatus,
  locale: string | undefined,
): string {
  if (items.length === 0) return t(locale, "transformsHintNone");
  if (items.every(({ shortcut }) => shortcut === null))
    return t(locale, "transformsHintNoShortcut");
  if (!enabled) return t(locale, "transformsHintOff");
  return modelLine(enabled, model, locale).text;
}

export type EditorModal = {
  kind: "add" | "edit";
  transform: Transform;
  open: boolean;
  key: string;
  deletion: "none" | "confirming" | "confirmed";
};

export type Modal = EditorModal | { kind: "restore" | "download"; open: boolean };

export const openEditor = (
  kind: EditorModal["kind"],
  transform: Transform,
  key: string,
): EditorModal => ({ kind, transform, open: true, key, deletion: "none" });

export const askToDelete = (editor: EditorModal): EditorModal => ({
  ...editor,
  deletion: "confirming",
});

export const cancelDelete = (editor: EditorModal): EditorModal =>
  editor.deletion === "confirming" ? { ...editor, deletion: "none" } : editor;

export const confirmDelete = (editor: EditorModal): EditorModal => ({
  ...editor,
  open: false,
  deletion: "confirmed",
});

export const firstLine = (text: string) => text.trim().split("\n", 1)[0] ?? "";

export function restoreDescription(
  items: readonly Transform[],
  layout: KeyboardLayout | null,
  locale: string | undefined,
) {
  const withheld = BUILT_IN_TRANSFORMS.flatMap((builtIn) => {
    const holder = customHolderOf(builtIn, items);
    if (builtIn.shortcut === null || holder === null) return [];
    const shortcut = shortcutLabel(builtIn.shortcut, layout, locale);
    return [
      t(locale, "transformsRestoreWithheld", { name: builtIn.name, shortcut, holder: holder.name }),
    ];
  });
  const names = new Intl.ListFormat(locale, { type: "conjunction" }).format(
    BUILT_IN_TRANSFORMS.map(({ name }) => name),
  );
  return [t(locale, "transformsRestoreDescription", { names }), ...withheld].join(" ");
}
