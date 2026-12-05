import type { ModelStatus, PillState } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";
import type { BusyDuring, Model } from "../shared/models.ts";

export type ModelAction = "Install" | "Retry" | "Uninstall" | "Cancel";

export type Activity = BusyDuring | "idle";

type ModelView = {
  text: string;
  actions: readonly { action: ModelAction; disabled: boolean }[];
};

export function activityOf(session: PillState): Activity {
  switch (session.kind) {
    case "listening":
    case "processing":
      return "dictation";
    case "transforming":
      return "transform";
    case "idle":
    case "done":
    case "transformDone":
    case "signInRequired":
      return "idle";
  }
}

export function modelView(
  model: Model,
  status: ModelStatus,
  { cleanupEnabled, activity }: { cleanupEnabled: boolean; activity: Activity },
  locale?: string,
): ModelView {
  const install = { action: "Install", disabled: false } as const;
  const retry = { action: "Retry", disabled: false } as const;
  const cancel = { action: "Cancel", disabled: false } as const;
  const uninstall = { action: "Uninstall", disabled: model.busyDuring === activity } as const;
  switch (status.state) {
    case "missing":
      return { text: t(locale, "models.notInstalled"), actions: [install] };
    case "downloading":
      return {
        text:
          status.progress === undefined
            ? t(locale, "models.downloading")
            : t(locale, "models.downloadingPercent", {
                percent: Math.round(status.progress * 100),
              }),
        actions: [cancel],
      };
    case "loading":
      return {
        text: status.preparing ? t(locale, "models.preparing") : t(locale, "models.loading"),
        actions: [],
      };
    case "ready":
      return { text: t(locale, "models.installed"), actions: [uninstall] };
    case "installed":
      return { text: installedText(model, cleanupEnabled, locale), actions: [uninstall] };
    case "failed":
      return { text: status.message, actions: [retry, uninstall] };
  }
}

function installedText(model: Model, cleanupEnabled: boolean, locale?: string): string {
  switch (model.id) {
    case "transform":
      return t(locale, "models.installedLoadsOnTransform");
    case "asr":
    case "cleanup":
      return cleanupEnabled
        ? t(locale, "models.installedLoadsOnEnglish")
        : t(locale, "models.installedLoadsWithCleanup");
  }
}
