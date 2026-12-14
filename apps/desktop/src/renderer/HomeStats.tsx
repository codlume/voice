import * as stylex from "@stylexjs/stylex";
import { useMemo, type ReactNode } from "react";

import type { DayKey } from "../shared/insights.ts";
import { t } from "../shared/i18n/catalog.ts";
import type { Assignment } from "../shared/style.ts";
import { a11y } from "./a11y.ts";
import { AppIcon } from "./AppIcon.tsx";
import { Card } from "./Card.tsx";
import {
  fasterThanTyping,
  insightsView,
  percent,
  usage,
  type InsightsView,
  type UsageView,
} from "./insightsView.ts";
import { ReadFailed } from "./ReadFailed.tsx";
import { appNames } from "./styleView.ts";
import { color, layout, leading, motion, space, text } from "./tokens.stylex.ts";
import { useLocale } from "./locale.tsx";
import { useInsights } from "./useInsights.ts";
import { useInstalledApps } from "./useInstalledApps.ts";

const styles = stylex.create({
  aside: {
    display: "flex",
    flexDirection: "column",
    gap: space.lg,
    position: {
      default: "sticky",
      [layout.narrow]: "static",
      "@media (max-height: 600px)": "static",
    },
    top: 0,
    flexShrink: 0,
    width: { default: 250, [layout.narrow]: "auto" },
    order: { default: 0, [layout.narrow]: -1 },
  },
  link: {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    padding: 0,
    borderWidth: 0,
    borderRadius: "inherit",
    backgroundColor: { default: "transparent", ":hover": color.accent },
    color: "inherit",
    transitionProperty: "background-color",
    transitionDuration: { default: motion.fast, [motion.reduced]: "0s" },
    font: "inherit",
    textAlign: "left",
    cursor: "pointer",
  },
  foot: {
    paddingBlock: space.md,
    paddingInline: space.base,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.border,
    color: color.mutedForeground,
    fontSize: text.xs,
    lineHeight: leading.xs,
    fontVariantNumeric: "tabular-nums",
  },
  statList: {
    display: "flex",
    flexDirection: { default: "column", [layout.narrow]: "row" },
    flexWrap: "wrap",
    gap: { default: space.sm, [layout.narrow]: space.xl },
    padding: space.base,
  },
  stat: { display: "flex", alignItems: "baseline", gap: space.sm },
  statValue: {
    fontSize: text.xxxl,
    fontWeight: 600,
    lineHeight: leading.xxxl,
    letterSpacing: "-0.025em",
    fontVariantNumeric: "tabular-nums",
  },
  statLabel: { color: color.mutedForeground, fontSize: text.sm, lineHeight: leading.sm },
  topApps: { display: "flex", flexDirection: "column", gap: space.md, padding: space.base },
  label: {
    margin: 0,
    color: color.mutedForeground,
    fontSize: text.xs,
    fontWeight: 500,
    lineHeight: leading.xs,
  },
  appList: {
    display: "flex",
    flexDirection: { default: "column", [layout.narrow]: "row" },
    flexWrap: { default: "nowrap", [layout.narrow]: "wrap" },
    gap: { default: space.sm, [layout.narrow]: space.lg },
  },
  app: {
    display: "flex",
    alignItems: "center",
    gap: space.sm,
    minWidth: 0,
    maxWidth: "100%",
    fontSize: text.sm,
    lineHeight: leading.sm,
    fontVariantNumeric: "tabular-nums",
  },
  appName: {
    flexGrow: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  appShare: { color: color.mutedForeground },
});

function InsightsLink({
  onOpen,
  foot,
  children,
}: {
  onOpen: () => void;
  foot: ReactNode;
  children: ReactNode;
}) {
  const locale = useLocale();
  return (
    <Card>
      <button type="button" onClick={onOpen} {...stylex.props(styles.link)}>
        <span {...stylex.props(a11y.visuallyHidden)}>{t(locale, "homeStatsOpenInsights")}</span>
        {children}
        {foot && <span {...stylex.props(styles.foot)}>{foot}</span>}
      </button>
    </Card>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <span {...stylex.props(styles.stat)}>
      <span {...stylex.props(styles.statValue)}>{value}</span>
      <span {...stylex.props(styles.statLabel)}>{label}</span>
    </span>
  );
}

function Stats({ view, onOpen }: { view: InsightsView | null; onOpen: () => void }) {
  const locale = useLocale();
  return (
    <InsightsLink
      onOpen={onOpen}
      foot={view?.pace?.fasterThanTyping && fasterThanTyping(view.pace.fasterThanTyping, locale)}
    >
      <span {...stylex.props(styles.statList)}>
        <Stat
          value={view ? view.totalWords.toLocaleString(locale) : "–"}
          label={t(locale, "homeStatsWords", { count: view?.totalWords ?? 0 })}
        />
        <Stat value={view?.pace ? String(view.pace.wpm) : "–"} label={t(locale, "insightsWpm")} />
        <Stat
          value={view ? String(view.streak.current) : "–"}
          label={t(locale, "homeStatsStreak", { count: view?.streak.current ?? 0 })}
        />
      </span>
    </InsightsLink>
  );
}

function TopApps({ where, onOpen }: { where: UsageView; onOpen: () => void }) {
  const locale = useLocale();
  return (
    <InsightsLink
      onOpen={onOpen}
      foot={
        where.appsUsed > where.topApps.length &&
        t(locale, "homeStatsAppsUsed", { count: where.appsUsed })
      }
    >
      <span {...stylex.props(styles.topApps)}>
        <span {...stylex.props(styles.label)}>{t(locale, "insightsTopApps")}</span>
        <span {...stylex.props(styles.appList)}>
          {where.topApps.map(({ bundleId, name, share }) => (
            <span key={bundleId} {...stylex.props(styles.app)}>
              <AppIcon bundleId={bundleId} name={name} size={20} decorative />
              <span title={name} {...stylex.props(styles.appName)}>
                {name}
              </span>
              <span {...stylex.props(styles.appShare)}>{percent(share, locale)}</span>
            </span>
          ))}
        </span>
      </span>
    </InsightsLink>
  );
}

export function YourStats({
  today,
  assignments,
  onOpenInsights,
}: {
  today: DayKey;
  assignments: readonly Assignment[];
  onOpenInsights: () => void;
}) {
  const read = useInsights();
  const insights = read.kind === "read" ? read.value : null;
  const installed = useInstalledApps().apps;
  const locale = useLocale();
  const view = useMemo(
    () => insights && insightsView(insights, today, 1, locale),
    [insights, today, locale],
  );
  const where = useMemo(
    () => insights && usage(insights, appNames(assignments, installed, locale)),
    [insights, assignments, installed, locale],
  );
  return (
    <aside aria-label={t(locale, "homeStatsLabel")} {...stylex.props(styles.aside)}>
      {read.kind === "failed" ? (
        <Card>
          <ReadFailed messageKey="insightsLoadFailed" retry={read.retry} />
        </Card>
      ) : (
        <Stats view={view} onOpen={onOpenInsights} />
      )}
      {where && where.topApps.length > 0 && <TopApps where={where} onOpen={onOpenInsights} />}
    </aside>
  );
}
