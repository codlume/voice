import {
  pendingUpdate,
  type PendingUpdate,
  type PillState,
  type RestartChoice,
  type UpdateStatus,
} from "../shared/api.ts";
import { atRiskOnQuit, historySurvivesQuit, type HistoryState } from "../shared/history.ts";
import { t } from "../shared/i18n/catalog.ts";

export function updateStatusText(status: UpdateStatus, locale?: string): string {
  switch (status.kind) {
    case "disabled":
      return status.reason;
    case "idle":
      return t(locale, "updatesIdle");
    case "checking":
      return t(locale, "updatesChecking");
    case "current":
      return t(locale, "updatesCurrent");
    case "available":
      return t(locale, "updatesAvailable", { version: status.version });
    case "downloading":
      return t(locale, "updatesDownloading", {
        version: status.version,
        percent: Math.round(status.percent),
      });
    case "ready":
      return t(locale, "updatesReady", { version: status.version });
    case "installing":
      return t(locale, "updatesInstalling", { version: status.version });
    case "failed":
      return status.message;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function releaseCardTitle(update: PendingUpdate, locale?: string): string {
  switch (update.kind) {
    case "available":
      return t(locale, "updatesDownload", { version: update.version });
    case "ready":
      return t(locale, "updatesRestartToInstall", { version: update.version });
    case "downloading":
      return updateStatusText(update, locale);
    default: {
      const exhaustive: never = update;
      return exhaustive;
    }
  }
}

export type UpdateCard =
  | { kind: "release"; update: PendingUpdate }
  | { kind: "error"; message: string };

export function updateCard(status: UpdateStatus, actionError: string): UpdateCard | null {
  if (actionError) return { kind: "error", message: actionError };
  if (status.kind === "failed") return { kind: "error", message: status.message };
  const update = pendingUpdate(status);
  return update && { kind: "release", update };
}

type UpdateButton = { action: "check" | "download" | "restart" | null; label: string };

export function updateButton(
  status: UpdateStatus,
  session: PillState,
  locale?: string,
): UpdateButton {
  switch (status.kind) {
    case "idle":
    case "current":
    case "failed":
      return { action: "check", label: t(locale, "updatesCheck") };
    case "available":
      return { action: "download", label: releaseCardTitle(status, locale) };
    case "ready":
      return session.kind === "listening" || session.kind === "processing"
        ? { action: null, label: t(locale, "updatesFinishDictation") }
        : { action: "restart", label: releaseCardTitle(status, locale) };
    case "checking":
    case "downloading":
    case "installing":
    case "disabled":
      return { action: null, label: updateStatusText(status, locale) };
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export type RestartPrompt = {
  description: string;
  actions: readonly { label: string; choice: RestartChoice }[];
};

export function restartPrompt(history: HistoryState, locale?: string): RestartPrompt {
  const restartAction = { label: t(locale, "updatesRestart"), choice: "restart" } as const;
  const copyAndRestartAction = {
    label: t(locale, "updatesCopyAndRestart"),
    choice: "copyTranscriptAndRestart",
  } as const;
  const { retention, saveFailed } = history;
  if (history.entries.length === 0) {
    return { description: t(locale, "updatesRestartDescription"), actions: [restartAction] };
  }
  if (historySurvivesQuit(retention, saveFailed)) {
    return { description: t(locale, "updatesRestartHistorySaved"), actions: [restartAction] };
  }
  const needsRecovery = atRiskOnQuit(history) !== null;
  return {
    description: t(
      locale,
      retention === "memory" ? "updatesRestartHistoryInMemory" : "updatesRestartHistoryUnsaved",
    ),
    actions: needsRecovery ? [copyAndRestartAction] : [restartAction, copyAndRestartAction],
  };
}

/**
 * Whether a prompt opened on `opened` still says and offers the same for `current`. Status is not
 * compared: it only moves from pending to settled, and main checks it again before restarting.
 */
export const samePrompt = (opened: HistoryState, current: HistoryState) =>
  opened.entries[0]?.id === current.entries[0]?.id &&
  opened.retention === current.retention &&
  opened.saveFailed === current.saveFailed;
