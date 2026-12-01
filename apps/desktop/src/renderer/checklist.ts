import type {
  ModelStatus,
  PermissionKind,
  PermissionState,
  Snapshot,
  SpeakerModelState,
  SystemAudioPermission,
} from "../shared/api.ts";

import { t, type MessageKey } from "../shared/i18n/catalog.ts";
import { uiLocale } from "../shared/i18n/locale.ts";
import { modelById, models, type Model, type ModelId } from "../shared/models.ts";

export type SetupCommand =
  | { type: "requestPermission"; kind: PermissionKind }
  | { type: "installModel"; id: ModelId }
  | { type: "uninstallModel"; id: ModelId }
  | { type: "downloadSpeakerModel" };

type Action = { label: string; failure: string; command: SetupCommand };

const verbs = {
  grant: { label: "setupGrant", failure: "setupGrantFailed" },
  open: { label: "setupOpen", failure: "setupOpenFailed" },
  download: { label: "setupDownload", failure: "setupDownloadFailed" },
  retry: { label: "setupRetry", failure: "setupRetryFailed" },
  cancel: { label: "setupCancel", failure: "setupCancelFailed" },
} as const satisfies Record<string, { label: MessageKey; failure: MessageKey }>;

type Row = { locale: string; title: string };

const action = (
  { locale, title }: Row,
  verb: keyof typeof verbs,
  command: SetupCommand,
): Action => ({
  label: t(locale, verbs[verb].label),
  failure: t(locale, verbs[verb].failure, { title }),
  command,
});

const snapshotLocale = ({
  settings,
  systemLanguages,
}: Pick<Snapshot, "settings" | "systemLanguages">) =>
  uiLocale(settings.uiLanguage, systemLanguages);

export type ChecklistRow = {
  id: PermissionKind | ModelId | "speakerModel" | "tryMeetings";
  title: string;
  subtitle: string;
  status:
    | { kind: "ready"; text: string }
    | { kind: "needed"; text: string }
    | { kind: "busy"; text: string; progress?: number }
    | { kind: "failed"; text: string }
    | { kind: "unavailable"; text: string };
  actions: readonly Action[];
};

type Checklist = { ready: boolean; rows: ChecklistRow[] };

export const settled = (row: ChecklistRow) =>
  row.status.kind === "ready" || row.status.kind === "unavailable";

type RowState = Pick<ChecklistRow, "status" | "actions">;

function permissionState(row: Row, kind: PermissionKind, state: PermissionState): RowState {
  const { locale } = row;
  const command: SetupCommand = { type: "requestPermission", kind };
  switch (state) {
    case "granted":
      return { status: { kind: "ready", text: t(locale, "setupGranted") }, actions: [] };
    case "notDetermined":
      return {
        status: { kind: "needed", text: t(locale, "setupNeedsAccess") },
        actions: [action(row, "grant", command)],
      };
    case "denied":
      return {
        status: { kind: "needed", text: t(locale, "setupAllowInSystemSettings") },
        actions: [action(row, "open", command)],
      };
  }
}

function modelState(row: Row, model: Model, status: ModelStatus): RowState {
  const { locale } = row;
  const command: SetupCommand = { type: "installModel", id: model.id };
  switch (status.state) {
    case "ready":
      return { status: { kind: "ready", text: t(locale, "setupReady") }, actions: [] };
    case "installed":
      return { status: { kind: "ready", text: t(locale, "setupDownloaded") }, actions: [] };
    case "missing":
      return {
        status: { kind: "needed", text: t(locale, "setupNotDownloaded") },
        actions: [action(row, "download", command)],
      };
    case "downloading": {
      const actions = [action(row, "cancel", { type: "uninstallModel", id: model.id })];
      return status.progress === undefined
        ? { status: { kind: "busy", text: t(locale, "setupDownloading") }, actions }
        : {
            status: {
              kind: "busy",
              text: t(locale, "setupDownloadingPercent", {
                percent: Math.round(status.progress * 100),
              }),
              progress: status.progress,
            },
            actions,
          };
    }
    case "loading":
      return { status: { kind: "busy", text: t(locale, "setupLoading") }, actions: [] };
    case "failed":
      return {
        status: { kind: "failed", text: status.message },
        actions: [action(row, "retry", command)],
      };
  }
}

const preparing = (status: ModelStatus, locale: string | undefined) =>
  status.state === "loading" && status.preparing ? t(locale, "models.preparing") : undefined;

export function checklist(snapshot: Snapshot): Checklist {
  const { permissions, models: statuses, settings } = snapshot;
  const locale = snapshotLocale(snapshot);
  const microphone = t(locale, "setupMicrophoneTitle");
  const accessibility = t(locale, "setupAccessibilityTitle");
  const rows: ChecklistRow[] = [
    {
      id: "microphone",
      title: microphone,
      subtitle: t(locale, "setupMicrophoneSubtitle"),
      ...permissionState({ locale, title: microphone }, "microphone", permissions.microphone),
    },
    {
      id: "accessibility",
      title: accessibility,
      subtitle: t(locale, "setupAccessibilitySubtitle"),
      ...permissionState(
        { locale, title: accessibility },
        "accessibility",
        permissions.accessibility,
      ),
    },
  ];
  for (const model of models) {
    if (!model.wanted(settings)) continue;
    const title = t(locale, model.kind);
    rows.push({
      id: model.id,
      title,
      subtitle:
        preparing(statuses[model.id], locale) ??
        t(locale, "setupModelSubtitle", { name: model.name, vendor: model.vendor }),
      ...modelState({ locale, title }, model, statuses[model.id]),
    });
  }
  return { ready: rows.every((row) => row.status.kind === "ready"), rows };
}

function systemAudioState(row: Row, state: SystemAudioPermission): RowState {
  if (state !== "unavailable") return permissionState(row, "systemAudio", state);
  return {
    status: { kind: "unavailable", text: t(row.locale, "setupNeedsMacos144") },
    actions: [],
  };
}

function speakerModelState(row: Row, state: SpeakerModelState): RowState {
  const { locale } = row;
  const command: SetupCommand = { type: "downloadSpeakerModel" };
  switch (state) {
    case "ready":
      return { status: { kind: "ready", text: t(locale, "setupDownloaded") }, actions: [] };
    case "missing":
      return {
        status: { kind: "needed", text: t(locale, "setupNotDownloaded") },
        actions: [action(row, "download", command)],
      };
    case "downloading":
      return { status: { kind: "busy", text: t(locale, "setupDownloading") }, actions: [] };
    case "failed":
      return {
        status: { kind: "failed", text: t(locale, "setupDownloadError") },
        actions: [action(row, "retry", command)],
      };
    case "unavailable":
      return {
        status: { kind: "unavailable", text: t(locale, "setupNeedsMacos15") },
        actions: [],
      };
  }
}

/**
 * "Set up Meetings": both permissions, the speaker models, then one meeting tried. `shortcut`
 * is the meeting shortcut as the keyboard shows it, or null when it is off.
 */
export function meetingsChecklist(
  snapshot: Pick<Snapshot, "permissions" | "speakerModel" | "settings" | "systemLanguages">,
  { tried, shortcut }: { tried: boolean; shortcut: string | null },
): Checklist {
  const { permissions, speakerModel } = snapshot;
  const locale = snapshotLocale(snapshot);
  const microphone = t(locale, "setupMicrophoneTitle");
  const systemAudio = t(locale, "setupSystemAudioTitle");
  const speaker = t(locale, "setupSpeakerModelTitle");
  const rows: ChecklistRow[] = [
    {
      id: "microphone",
      title: microphone,
      subtitle: t(locale, "setupMeetingMicrophoneSubtitle"),
      ...permissionState({ locale, title: microphone }, "microphone", permissions.microphone),
    },
    {
      id: "systemAudio",
      title: systemAudio,
      subtitle: t(
        locale,
        permissions.systemAudio === "unavailable"
          ? "setupSystemAudioUnavailableSubtitle"
          : "setupSystemAudioSubtitle",
      ),
      ...systemAudioState({ locale, title: systemAudio }, permissions.systemAudio),
    },
    {
      id: "speakerModel",
      title: speaker,
      subtitle: t(
        locale,
        speakerModel === "unavailable"
          ? "setupSpeakerModelUnavailableSubtitle"
          : "setupSpeakerModelSubtitle",
      ),
      ...speakerModelState({ locale, title: speaker }, speakerModel),
    },
    {
      id: "tryMeetings",
      title: t(locale, "setupTryMeetingsTitle"),
      subtitle: shortcut
        ? t(locale, "setupTryMeetingsShortcutSubtitle", { shortcut })
        : t(locale, "setupTryMeetingsSubtitle"),
      status: tried
        ? { kind: "ready", text: t(locale, "setupDone") }
        : { kind: "needed", text: t(locale, "setupNotYet") },
      actions: [],
    },
  ];
  return { ready: rows.every(settled), rows };
}

/** Summaries need the transform model. Null once it is on disk, since transcripts never need it. */
export function summaryModelRow(
  snapshot: Pick<Snapshot, "models" | "settings" | "systemLanguages">,
): ChecklistRow | null {
  const status = snapshot.models.transform;
  if (status.state === "installed" || status.state === "loading" || status.state === "ready") {
    return null;
  }
  const model = modelById.transform;
  const locale = snapshotLocale(snapshot);
  const title = t(locale, "setupSummaryModelTitle");
  return {
    id: model.id,
    title,
    subtitle: t(locale, "setupSummaryModelSubtitle", {
      name: model.name,
      vendor: model.vendor,
      size: model.size,
    }),
    ...modelState({ locale, title }, model, status),
  };
}
