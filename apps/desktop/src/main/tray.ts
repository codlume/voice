import type { MenuItemConstructorOptions } from "electron";

import type { Permissions, UpdateStatus } from "../shared/api.ts";
import { uiText, type PlainMessageKey } from "./ui-text.ts";

/** The permissions dictation cannot work without. */
export type DictationPermission = "accessibility" | "microphone";

/**
 * The one thing the tray warns about. When several apply, the most urgent wins: a later
 * `helperFailed` goes before `permissionMissing`, since no grant helps while the helper is down.
 */
export type TrayStatus =
  | { kind: "ok" }
  | { kind: "permissionMissing"; missing: readonly DictationPermission[] };

// Accessibility first: without it the shortcut never fires, so a missing mic never shows.
const DICTATION_PERMISSIONS: readonly DictationPermission[] = ["accessibility", "microphone"];

const ALLOW_LABEL: Record<DictationPermission, PlainMessageKey> = {
  accessibility: "trayAllowAccessibility",
  microphone: "trayAllowMicrophone",
};

const UPDATE_LABEL: Partial<Record<UpdateStatus["kind"], PlainMessageKey>> = {
  available: "trayDownloadUpdate",
  ready: "trayRestartToUpdate",
};

export function trayStatus(permissions: Permissions): TrayStatus {
  const missing = DICTATION_PERMISSIONS.filter((kind) => permissions[kind] !== "granted");
  return missing.length === 0 ? { kind: "ok" } : { kind: "permissionMissing", missing };
}

/** The items that open the tray menu while something needs the user, then a separator. */
export function trayStatusItems(
  status: TrayStatus,
  allow: (kind: DictationPermission) => void,
): MenuItemConstructorOptions[] {
  switch (status.kind) {
    case "ok":
      return [];
    case "permissionMissing":
      return [
        ...status.missing.map((kind) => ({
          id: `allow-${kind}`,
          label: uiText(ALLOW_LABEL[kind]),
          click: () => allow(kind),
        })),
        { type: "separator" },
      ];
  }
}

export type TrayMenu = {
  status: TrayStatus;
  update: UpdateStatus["kind"];
  hasTranscript: boolean;
  meeting: MenuItemConstructorOptions;
};

export type TrayActions = {
  allow: (kind: DictationPermission) => void;
  open: () => void;
  copyLastTranscript: () => void;
  update: () => void;
};

export function trayMenuTemplate(
  menu: TrayMenu,
  actions: TrayActions,
): MenuItemConstructorOptions[] {
  return [
    ...trayStatusItems(menu.status, actions.allow),
    { label: uiText("trayOpenVoice"), click: actions.open },
    menu.meeting,
    {
      label: uiText("trayCopyLastTranscript"),
      enabled: menu.hasTranscript,
      click: actions.copyLastTranscript,
    },
    { type: "separator" },
    {
      label: uiText(UPDATE_LABEL[menu.update] ?? "trayCheckForUpdates"),
      enabled: menu.update !== "disabled" && menu.update !== "installing",
      click: actions.update,
    },
    { label: uiText("trayQuit"), role: "quit" },
  ];
}
