import * as stylex from "@stylexjs/stylex";
import { useState } from "react";

import type { DiagnosticsConsent, Settings } from "../shared/api.ts";
import { DEFAULT_SETTINGS } from "../shared/api.ts";
import {
  historyRetentions,
  type HistoryEntry,
  type HistoryRetention,
  type HistoryState,
} from "../shared/history.ts";
import { t } from "../shared/i18n/catalog.ts";
import { Button } from "./Button.tsx";
import { Card } from "./Card.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import { retentionLoss, type RetentionLoss } from "./historyView.ts";
import { useLocale } from "./locale.tsx";
import { retentionSentence } from "./meetingsView.ts";
import { pageStyles } from "./pageStyles.ts";
import { Select } from "./Select.tsx";
import { resetTo, Row, Section, styles, update } from "./settingsParts.tsx";
import { useAction } from "./useAction.ts";
import { useMeetings } from "./useMeetings.ts";
import { Switch } from "./Switch.tsx";
import { hubApi } from "./voice.ts";

const retentionLabel = (locale: string | undefined, retention: HistoryRetention) =>
  ({
    memory: t(locale, "privacy.retentionMemory"),
    day: t(locale, "privacy.retentionDay"),
    month: t(locale, "privacy.retentionMonth"),
    forever: t(locale, "privacy.retentionForever"),
  })[retention];
// Outside the component so the purity lint sees the clock read happens on a click, not a render.
const lossNow = (entries: readonly HistoryEntry[], from: HistoryRetention, to: HistoryRetention) =>
  retentionLoss(entries, from, to, Date.now());
const lossQuestion = (
  locale: string | undefined,
  to: HistoryRetention,
  { kind, count }: RetentionLoss,
) =>
  kind === "older"
    ? {
        title: t(locale, "privacy.olderLossTitle", { period: retentionLabel(locale, to) }),
        description: t(locale, "privacy.olderLossDescription", { count }),
        confirm: t(locale, "privacy.olderLossConfirm"),
      }
    : {
        title: t(locale, "privacy.savedLossTitle"),
        description: t(locale, "privacy.savedLossDescription", { count }),
        confirm: t(locale, "privacy.savedLossConfirm"),
      };

export function DataPrivacySettings({
  settings,
  history,
  onOpenMeetingSettings,
}: {
  settings: Settings;
  history: HistoryState;
  onOpenMeetingSettings: () => void;
}) {
  const locale = useLocale();
  const meetings = useMeetings();
  const diagnosticsAction = useAction();
  const changeDiagnostics = (diagnostics: DiagnosticsConsent) =>
    update(diagnosticsAction, { diagnostics }, locale);
  const clearAction = useAction();
  const [confirmingClear, setConfirmingClear] = useState(false);
  return (
    <div {...stylex.props(styles.page)}>
      <Section label={t(locale, "privacy.diagnosticsSection")}>
        <Card>
          <Row
            nativeLabel
            title={t(locale, "privacy.diagnosticsTitle")}
            detail={t(locale, "privacy.diagnosticsDetail")}
            onReset={resetTo(settings.diagnostics, DEFAULT_SETTINGS.diagnostics, changeDiagnostics)}
          >
            <Switch
              id="setting-diagnostics"
              checked={settings.diagnostics === "on"}
              onChange={(on) => changeDiagnostics(on ? "on" : "off")}
            />
          </Row>
        </Card>
        {diagnosticsAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {diagnosticsAction.error}
          </p>
        )}
      </Section>

      <HistorySection history={history} />

      <Section label={t(locale, "privacy.meetingsSection")}>
        <Card>
          <Row
            title={t(locale, "privacy.keepMeetingsTitle")}
            detail={
              meetings
                ? retentionSentence(meetings.settings.retention, locale)
                : t(locale, "privacy.readingMeetings")
            }
            onReset={undefined}
          >
            <Button variant="secondary" onClick={onOpenMeetingSettings}>
              {t(locale, "privacy.meetingSettingsButton")}
            </Button>
          </Row>
        </Card>
      </Section>

      <Section label={t(locale, "privacy.insightsSection")}>
        <Card>
          <Row
            title={t(locale, "privacy.clearInsightsTitle")}
            detail={t(locale, "privacy.clearInsightsDetail")}
            onReset={undefined}
          >
            <Button
              variant="secondary"
              aria-label={t(locale, "privacy.clearInsightsTitle")}
              onClick={() => setConfirmingClear(true)}
            >
              {t(locale, "privacy.clearButton")}
            </Button>
          </Row>
        </Card>
        {clearAction.error && (
          <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
            {clearAction.error}
          </p>
        )}
        <ConfirmDialog
          open={confirmingClear}
          onOpenChange={setConfirmingClear}
          title={t(locale, "privacy.clearInsightsConfirmTitle")}
          description={t(locale, "privacy.clearInsightsConfirmDescription")}
          actions={[
            {
              label: t(locale, "privacy.clearConfirm"),
              variant: "destructive",
              onClick: () => {
                void clearAction.run(
                  () => hubApi().clearInsights(),
                  t(locale, "privacy.clearInsightsFailed"),
                );
              },
            },
          ]}
        />
      </Section>
    </div>
  );
}

type Asking = { open: boolean; to: HistoryRetention } & ReturnType<typeof lossQuestion>;

function HistorySection({ history: { entries, retention } }: { history: HistoryState }) {
  const locale = useLocale();
  const action = useAction();
  const apply = (to: HistoryRetention) => {
    void action.run(
      () => hubApi().setHistoryRetention(to),
      t(locale, "privacy.changeRetentionFailed"),
    );
  };
  const [asking, setAsking] = useState<Asking | null>(null);
  const change = (to: HistoryRetention) => {
    const loss = lossNow(entries, retention, to);
    if (loss) setAsking({ open: true, to, ...lossQuestion(locale, to, loss) });
    else apply(to);
  };
  const [confirmingClear, setConfirmingClear] = useState(false);
  const retentionOptions = historyRetentions.map((value) => ({
    value,
    label: retentionLabel(locale, value),
  }));
  return (
    <Section label={t(locale, "privacy.historySection")}>
      <Card>
        <Row
          title={t(locale, "privacy.keepHistoryTitle")}
          detail={t(locale, "privacy.keepHistoryDetail")}
          disabled={action.pending}
          onReset={resetTo(retention, "memory", change)}
        >
          <Select
            id="setting-history-retention"
            style={styles.select}
            value={retention}
            options={retentionOptions}
            disabled={action.pending}
            onChange={change}
          />
        </Row>
        <Row
          title={t(locale, "privacy.clearHistoryTitle")}
          detail={t(locale, "privacy.clearHistoryDetail")}
          onReset={undefined}
        >
          <Button
            variant="secondary"
            aria-label={t(locale, "privacy.clearHistoryTitle")}
            onClick={() => setConfirmingClear(true)}
          >
            {t(locale, "privacy.clearButton")}
          </Button>
        </Row>
      </Card>
      {action.error && (
        <p role="alert" {...stylex.props(pageStyles.error, styles.note)}>
          {action.error}
        </p>
      )}
      {asking && (
        <ConfirmDialog
          open={asking.open}
          onOpenChange={(open) => setAsking({ ...asking, open })}
          title={asking.title}
          description={asking.description}
          actions={[
            { label: asking.confirm, variant: "destructive", onClick: () => apply(asking.to) },
          ]}
        />
      )}
      <ConfirmDialog
        open={confirmingClear}
        onOpenChange={setConfirmingClear}
        title={t(locale, "privacy.clearHistoryConfirmTitle")}
        description={t(locale, "privacy.clearHistoryConfirmDescription")}
        actions={[
          {
            label: t(locale, "privacy.clearConfirm"),
            variant: "destructive",
            onClick: () => {
              void action.run(
                () => hubApi().clearHistory(),
                t(locale, "privacy.clearHistoryFailed"),
              );
            },
          },
        ]}
      />
    </Section>
  );
}
