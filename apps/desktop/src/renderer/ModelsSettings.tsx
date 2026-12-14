import * as stylex from "@stylexjs/stylex";
import { useState } from "react";

import type { ModelStatus, PillState, Settings, Snapshot } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";
import { models, type Model, type ModelId } from "../shared/models.ts";
import { Button } from "./Button.tsx";
import { Card } from "./Card.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import { useLocale } from "./locale.tsx";
import { activityOf, modelView, type Activity, type ModelAction } from "./modelView.ts";
import { pageStyles } from "./pageStyles.ts";
import { Section, styles } from "./settingsParts.tsx";
import { useAction } from "./useAction.ts";
import { hubApi } from "./voice.ts";

const modelActions = {
  Install: (id) => hubApi().installModel(id),
  Retry: (id) => hubApi().installModel(id),
  Uninstall: (id) => hubApi().uninstallModel(id),
  Cancel: (id) => hubApi().uninstallModel(id),
} satisfies Record<ModelAction, (id: ModelId) => Promise<void>>;

const modelText = {
  asr: {
    purpose: "models.asrPurpose",
    uninstallTitle: "models.asrUninstallTitle",
    uninstallDescription: "models.asrUninstallDescription",
  },
  cleanup: {
    purpose: "models.cleanupPurpose",
    uninstallTitle: "models.cleanupUninstallTitle",
    uninstallDescription: "models.cleanupUninstallDescription",
  },
  transform: {
    purpose: "models.transformPurpose",
    uninstallTitle: "models.transformUninstallTitle",
    uninstallDescription: "models.transformUninstallDescription",
  },
} as const;

const actionText = {
  Install: {
    label: "models.install",
    named: "models.installModel",
    failed: "models.installFailed",
  },
  Retry: { label: "models.retry", named: "models.retryModel", failed: "models.retryFailed" },
  Uninstall: {
    label: "models.uninstall",
    named: "models.uninstallModel",
    failed: "models.uninstallFailed",
  },
  Cancel: { label: "models.cancel", named: "models.cancelModel", failed: "models.cancelFailed" },
} as const satisfies Record<ModelAction, unknown>;

function ModelSection({
  model,
  status,
  cleanupEnabled,
  activity,
}: {
  model: Model;
  status: ModelStatus;
  cleanupEnabled: boolean;
  activity: Activity;
}) {
  const locale = useLocale();
  const { pending, error, run: runAction } = useAction();
  const [confirmingUninstall, setConfirmingUninstall] = useState(false);
  const view = modelView(model, status, { cleanupEnabled, activity }, locale);
  const text = modelText[model.id];
  const canUninstall = view.actions.some(
    ({ action, disabled }) => action === "Uninstall" && !disabled,
  );
  if (confirmingUninstall && !canUninstall) setConfirmingUninstall(false);

  const run = (action: ModelAction) =>
    runAction(
      () => modelActions[action](model.id),
      t(locale, actionText[action].failed, { name: model.name }),
    );

  return (
    <Section label={t(locale, text.purpose)}>
      <Card>
        <div {...stylex.props(styles.row)}>
          <div {...stylex.props(styles.rowText)}>
            <span {...stylex.props(styles.rowTitle)}>{model.name}</span>
            <p {...stylex.props(styles.rowDetail)}>
              {model.vendor} · {model.size}
            </p>
            <p
              role="status"
              aria-live="polite"
              {...stylex.props(styles.rowDetail, status.state === "failed" && pageStyles.error)}
            >
              {view.text}
            </p>
          </div>
          {view.actions.length > 0 && (
            <div {...stylex.props(styles.actions)}>
              {view.actions.map(({ action, disabled }) => (
                <Button
                  key={action}
                  variant={action === "Install" || action === "Retry" ? "primary" : "secondary"}
                  aria-label={t(locale, actionText[action].named, { name: model.name })}
                  disabled={pending || disabled}
                  onClick={() => {
                    if (action === "Uninstall") setConfirmingUninstall(true);
                    else void run(action);
                  }}
                >
                  {t(locale, actionText[action].label)}
                </Button>
              ))}
            </div>
          )}
        </div>
      </Card>
      {error && (
        <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirmingUninstall}
        onOpenChange={setConfirmingUninstall}
        title={t(locale, text.uninstallTitle)}
        description={t(locale, text.uninstallDescription, { size: model.size })}
        actions={[
          {
            label: t(locale, "models.uninstall"),
            variant: "destructive",
            onClick: () => {
              void run("Uninstall");
            },
          },
        ]}
      />
    </Section>
  );
}

export function ModelsSettings({
  models: statuses,
  settings,
  session,
}: {
  models: Snapshot["models"];
  settings: Settings;
  session: PillState;
}) {
  const activity = activityOf(session);
  return (
    <div {...stylex.props(styles.page)}>
      {models.map((model) => (
        <ModelSection
          key={model.id}
          model={model}
          status={statuses[model.id]}
          cleanupEnabled={settings.cleanup.enabled}
          activity={activity}
        />
      ))}
    </div>
  );
}
