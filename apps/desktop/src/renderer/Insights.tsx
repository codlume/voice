import { Tooltip } from "@base-ui/react/tooltip";
import * as stylex from "@stylexjs/stylex";
import { InfoIcon } from "lucide-react";
import { memo, useEffect, useMemo, useState, type ReactNode } from "react";

import type { DayKey } from "../shared/insights.ts";
import type { Assignment } from "../shared/style.ts";
import { t } from "../shared/i18n/catalog.ts";
import { dateFormat } from "../shared/i18n/format.ts";
import { Card } from "./Card.tsx";
import { Popover, PopoverPopup, PopoverTrigger } from "./Popover.tsx";
import { ReadFailed } from "./ReadFailed.tsx";
import { ProgressBar } from "./Skeleton.tsx";
import {
  cellLabel,
  DAY_MS,
  fasterThanTyping,
  insightsView,
  percent,
  stepDay,
  TYPING_WPM,
  usage,
  type Heatmap,
  type Level,
  type UsageView,
} from "./insightsView.ts";
import type { HelpAnchor } from "./help.ts";
import { HelpTitle } from "./HelpPopover.tsx";
import { appNames, categoryLabel } from "./styleView.ts";
import { color, icon, leading, motion, radius, space, text } from "./tokens.stylex.ts";
import { tooltipPopupClass, tooltipPositionerClass } from "./tooltip.ts";
import { useLocale } from "./locale.tsx";
import { useInsights } from "./useInsights.ts";
import { useInstalledApps } from "./useInstalledApps.ts";
import { useToday } from "./useToday.ts";

const CELL = 12;
const GAP = 3;
const MAX_WEEKS = 53;

const styles = stylex.create({
  page: { display: "flex", flexDirection: "column", gap: space.xl },
  header: { display: "flex", flexDirection: "column", gap: space.md },
  lede: { margin: 0, color: color.mutedForeground, fontSize: text.sm, lineHeight: leading.sm },
  cards: { display: "flex", flexDirection: "column", gap: space.base },
  stats: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: space.base },
  // Adapted settings group text (MIT, see THIRD_PARTY_NOTICES.md): 500 for labels, 600 for numbers.
  stat: { display: "flex", flexDirection: "column", gap: space.xs, padding: space.base },
  label: {
    display: "flex",
    alignItems: "center",
    gap: space.xxs,
    margin: 0,
    fontSize: text.sm,
    fontWeight: 500,
    lineHeight: leading.sm,
  },
  value: {
    margin: 0,
    fontSize: text.xxxl,
    fontWeight: 600,
    lineHeight: leading.xxxl,
    letterSpacing: "-0.025em",
    fontVariantNumeric: "tabular-nums",
  },
  unit: {
    color: color.mutedForeground,
    fontSize: text.sm,
    fontWeight: 400,
    lineHeight: leading.sm,
    letterSpacing: "normal",
  },
  detail: { margin: 0, color: color.mutedForeground, fontSize: text.xs, lineHeight: leading.xs },
  fixes: { display: "flex", flexDirection: "column", margin: 0, padding: 0, listStyle: "none" },
  fix: {
    display: "flex",
    alignItems: "center",
    gap: space.xxs,
    color: color.mutedForeground,
    fontSize: text.xs,
    lineHeight: leading.xs,
  },
  count: { marginInlineStart: "auto", fontVariantNumeric: "tabular-nums" },
  // Adapted ghost icon button (MIT, see THIRD_PARTY_NOTICES.md), sized for a line of text.
  info: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: 20,
    height: 20,
    padding: 0,
    borderWidth: 0,
    borderRadius: radius.small,
    backgroundColor: {
      default: "transparent",
      ":hover": color.accent,
      ":is([data-popup-open])": color.accent,
    },
    color: {
      default: color.mutedForeground,
      ":hover": color.foreground,
      ":is([data-popup-open])": color.foreground,
    },
    transitionProperty: "background-color, color",
    transitionDuration: { default: motion.fast, [motion.reduced]: "0s" },
    cursor: "default",
  },
  streaks: { display: "flex", gap: space.xl },
  heatmap: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr)",
    columnGap: space.sm,
    rowGap: space.xxs,
    marginTop: space.sm,
  },
  months: {
    display: "grid",
    gridAutoColumns: CELL,
    columnGap: GAP,
    height: leading.xxs,
    color: color.mutedForeground,
    fontSize: text.xxs,
    lineHeight: leading.xxs,
  },
  month: (column: number) => ({
    gridColumnStart: column + 1,
    gridRowStart: 1,
    whiteSpace: "nowrap",
  }),
  weekdays: {
    display: "grid",
    gridTemplateRows: `repeat(7, ${CELL}px)`,
    rowGap: GAP,
    color: color.mutedForeground,
    fontSize: text.xxs,
    lineHeight: `${CELL}px`,
  },
  grid: {
    display: "grid",
    gridTemplateRows: `repeat(7, ${CELL}px)`,
    gridAutoFlow: "column",
    gridAutoColumns: CELL,
    gap: GAP,
  },
  // The global focus ring sits inside a control, which a 12px cell cannot fit, so it sits outside.
  cell: {
    borderRadius: 3,
    outline: { default: "none", ":focus-visible": `2px solid ${color.foreground}` },
    outlineOffset: 1,
  },
  legend: {
    gridColumnStart: 2,
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: GAP,
    marginTop: space.xxs,
    color: color.mutedForeground,
    fontSize: text.xxs,
    lineHeight: leading.xxs,
  },
  legendCell: { width: CELL, height: CELL },
  legendLabel: { marginInline: space.xxs },
  usage: {
    display: "flex",
    flexWrap: "wrap",
    columnGap: space.xl,
    rowGap: space.lg,
    marginTop: space.sm,
  },
  categories: { flexGrow: 3, flexShrink: 1, flexBasis: 400, minWidth: 0 },
  topApps: { flexGrow: 2, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  rows: {
    display: "flex",
    flexDirection: "column",
    gap: space.sm,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  row: {
    display: "grid",
    gridTemplateColumns: "9.5rem minmax(0, 1fr) 2.5rem 6.5rem",
    alignItems: "center",
    gap: space.md,
    fontSize: text.sm,
    lineHeight: leading.sm,
    fontVariantNumeric: "tabular-nums",
  },
  unused: { color: color.mutedForeground },
  share: { textAlign: "right" },
  sessions: { color: color.mutedForeground, fontSize: text.xs, lineHeight: leading.xs },
  subhead: {
    margin: 0,
    marginBottom: space.sm,
    color: color.mutedForeground,
    fontSize: text.xs,
    fontWeight: 500,
    lineHeight: leading.xs,
  },
  app: {
    display: "flex",
    gap: space.md,
    fontSize: text.sm,
    lineHeight: leading.sm,
    fontVariantNumeric: "tabular-nums",
  },
  appName: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  appShare: { marginInlineStart: "auto", color: color.mutedForeground },
});

// The heatmap ramps the accent over transparent, so cells read the same on any card fill.
const shades = stylex.create({
  none: { backgroundColor: `color-mix(in srgb, ${color.foreground} 7%, transparent)` },
  low: { backgroundColor: `color-mix(in srgb, ${color.primary} 30%, transparent)` },
  medium: { backgroundColor: `color-mix(in srgb, ${color.primary} 55%, transparent)` },
  high: { backgroundColor: `color-mix(in srgb, ${color.primary} 78%, transparent)` },
  top: { backgroundColor: color.primary },
});
const levels = [shades.none, shades.low, shades.medium, shades.high, shades.top] as const;

function useWeeksThatFit(): [(element: HTMLElement | null) => void, number | null] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [weeks, setWeeks] = useState<number | null>(null);
  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const fit = Math.floor((entry.contentRect.width + GAP) / (CELL + GAP));
      setWeeks(Math.min(MAX_WEEKS, Math.max(1, fit)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [setElement, weeks];
}

function Info({ label, children }: { label: string; children: string }) {
  const locale = useLocale();
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        aria-label={t(locale, "insightsAbout", { label })}
        aria-description={children}
        {...stylex.props(styles.info)}
      >
        <InfoIcon size={icon.sm} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverPopup side="top" title={label.charAt(0).toUpperCase() + label.slice(1)}>
        {children}
      </PopoverPopup>
    </Popover>
  );
}

function Stat({
  label,
  info,
  help,
  children,
}: {
  label: string;
  info?: string | undefined;
  help?: HelpAnchor;
  children: ReactNode;
}) {
  return (
    <Card style={styles.stat} help={help}>
      <h2 {...stylex.props(styles.label)}>
        {label}
        {info && <Info label={label}>{info}</Info>}
      </h2>
      {children}
    </Card>
  );
}

const weekday = dateFormat({ weekday: "short", timeZone: "UTC" });
const A_SUNDAY = Date.UTC(2026, 0, 4);
const weekdayLabels = (locale: string | undefined) =>
  Array.from({ length: 7 }, (_, row) => ({
    row,
    label: row % 2 === 1 ? weekday(locale).format(A_SUNDAY + row * DAY_MS) : "",
  }));

const HeatmapGrid = memo(function HeatmapGrid({ heatmap }: { heatmap: Heatmap }) {
  const [focused, setFocused] = useState<DayKey | null>(null);
  const locale = useLocale();
  const cells = heatmap.weeks.flat().filter((cell) => cell !== null);
  const tabStop = cells.some((cell) => cell.day === focused) ? focused : cells.at(-1)?.day;
  return (
    <Tooltip.Provider delay={150} closeDelay={0}>
      <Tooltip.Root<string>>
        {({ payload }) => (
          <>
            <div
              role="group"
              aria-label={t(locale, "insightsWordsPerDay")}
              {...stylex.props(styles.grid)}
            >
              {cells.map((cell) => (
                <Tooltip.Trigger
                  key={cell.day}
                  payload={cellLabel(cell, locale)}
                  render={<span role="img" aria-label={cellLabel(cell, locale)} />}
                  tabIndex={cell.day === tabStop ? 0 : -1}
                  data-day={cell.day}
                  onFocus={() => setFocused(cell.day)}
                  onKeyDown={(event) => {
                    const to = stepDay(heatmap, cell.day, event.key);
                    if (to === null) return;
                    event.preventDefault();
                    event.currentTarget.parentElement
                      ?.querySelector<HTMLElement>(`[data-day="${to}"]`)
                      ?.focus();
                  }}
                  {...stylex.props(styles.cell, levels[cell.level])}
                />
              ))}
            </div>
            <Tooltip.Portal>
              <Tooltip.Positioner side="top" sideOffset={6} className={tooltipPositionerClass()}>
                <Tooltip.Popup className={tooltipPopupClass()}>{payload}</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </>
        )}
      </Tooltip.Root>
    </Tooltip.Provider>
  );
});

function Activity({
  heatmap,
  fit,
}: {
  heatmap: Heatmap | null;
  fit: (element: HTMLElement | null) => void;
}) {
  const locale = useLocale();
  return (
    <div {...stylex.props(styles.heatmap)}>
      <span />
      <div aria-hidden="true" {...stylex.props(styles.months)}>
        {heatmap?.months.map(({ column, label }) => (
          <span key={column} {...stylex.props(styles.month(column))}>
            {label}
          </span>
        ))}
      </div>
      <div aria-hidden="true" {...stylex.props(styles.weekdays)}>
        {weekdayLabels(locale).map(({ row, label }) => (
          <span key={row}>{label}</span>
        ))}
      </div>
      <div ref={fit}>{heatmap && <HeatmapGrid heatmap={heatmap} />}</div>
      <div aria-hidden="true" {...stylex.props(styles.legend)}>
        <span {...stylex.props(styles.legendLabel)}>{t(locale, "insightsLess")}</span>
        {([0, 1, 2, 3, 4] as const satisfies readonly Level[]).map((level) => (
          <span key={level} {...stylex.props(styles.legendCell, styles.cell, levels[level])} />
        ))}
        <span {...stylex.props(styles.legendLabel)}>{t(locale, "insightsMore")}</span>
      </div>
    </div>
  );
}

function WhereYouDictate({ where }: { where: UsageView }) {
  const locale = useLocale();
  return (
    <Stat
      label={t(locale, "insightsWhere")}
      help="insights.where"
      info={t(locale, "insightsWhereInfo")}
    >
      {where.empty ? (
        <p {...stylex.props(styles.detail)}>{t(locale, "insightsWhereEmpty")}</p>
      ) : (
        <>
          <p {...stylex.props(styles.value)}>
            {where.appsUsed.toLocaleString(locale)}{" "}
            <span {...stylex.props(styles.unit)}>
              {t(locale, "insightsAppsUsed", { count: where.appsUsed })}
            </span>
          </p>
          <div {...stylex.props(styles.usage)}>
            <ul {...stylex.props(styles.rows, styles.categories)}>
              {where.categories.map(({ category, words, sessions, share }) => (
                <li key={category} {...stylex.props(styles.row, words === 0 && styles.unused)}>
                  <span>{categoryLabel(category, locale)}</span>
                  <span aria-hidden="true">
                    <ProgressBar value={share} label={categoryLabel(category, locale)} />
                  </span>
                  <span {...stylex.props(styles.share)}>{percent(share, locale)}</span>
                  <span {...stylex.props(styles.sessions)}>
                    {t(locale, "insightsDictationCount", { count: sessions })}
                  </span>
                </li>
              ))}
            </ul>
            <div {...stylex.props(styles.topApps)}>
              <h3 {...stylex.props(styles.subhead)}>{t(locale, "insightsTopApps")}</h3>
              <ol {...stylex.props(styles.rows)}>
                {where.topApps.map(({ bundleId, name, share }) => (
                  <li key={bundleId} {...stylex.props(styles.app)}>
                    <span title={name} {...stylex.props(styles.appName)}>
                      {name}
                    </span>
                    <span {...stylex.props(styles.appShare)}>{percent(share, locale)}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </>
      )}
    </Stat>
  );
}

export const Insights = memo(function Insights({
  assignments,
}: {
  assignments: readonly Assignment[];
}) {
  const read = useInsights();
  const insights = read.kind === "read" ? read.value : null;
  const today = useToday();
  const installed = useInstalledApps().apps;
  const [fit, weeks] = useWeeksThatFit();
  const locale = useLocale();
  const view = useMemo(
    () => insights && insightsView(insights, today, weeks ?? 1, locale),
    [insights, today, weeks, locale],
  );
  const where = useMemo(
    () => insights && usage(insights, appNames(assignments, installed, locale)),
    [insights, assignments, installed, locale],
  );

  return (
    <div {...stylex.props(styles.page)}>
      <header {...stylex.props(styles.header)}>
        <HelpTitle page="insights">{t(locale, "insightsTitle")}</HelpTitle>
        <p {...stylex.props(styles.lede)}>{t(locale, "insightsLede")}</p>
        {view?.totalWords === 0 && (
          <p {...stylex.props(styles.lede)}>{t(locale, "insightsEmptyLede")}</p>
        )}
      </header>
      {read.kind === "failed" && (
        <Card>
          <ReadFailed messageKey="insightsLoadFailed" retry={read.retry} />
        </Card>
      )}
      {view && (
        <div {...stylex.props(styles.cards)}>
          <div {...stylex.props(styles.stats)}>
            <Stat
              label={t(locale, "insightsPace")}
              help="insights.pace"
              info={
                view.pace
                  ? t(locale, "insightsPaceInfo", {
                      dictations: t(locale, "insightsDictationCount", {
                        count: view.pace.sessions,
                      }),
                      wpm: Math.round(TYPING_WPM),
                    })
                  : undefined
              }
            >
              {view.pace ? (
                <>
                  <p {...stylex.props(styles.value)}>
                    {view.pace.wpm}{" "}
                    <span {...stylex.props(styles.unit)}>{t(locale, "insightsWpm")}</span>
                  </p>
                  {view.pace.fasterThanTyping !== null && (
                    <p {...stylex.props(styles.detail)}>
                      {fasterThanTyping(view.pace.fasterThanTyping, locale)}
                    </p>
                  )}
                </>
              ) : (
                <p {...stylex.props(styles.detail)}>{t(locale, "insightsPaceEmpty")}</p>
              )}
            </Stat>
            <Stat label={t(locale, "insightsWords")} help="insights.words">
              <p {...stylex.props(styles.value)}>{view.totalWords.toLocaleString(locale)}</p>
              <p {...stylex.props(styles.detail)}>
                {t(locale, "insightsWordsDictated", { count: view.totalWords })}
              </p>
            </Stat>
            <Stat label={t(locale, "insightsFixes")} help="insights.fixes">
              <p {...stylex.props(styles.value)}>{view.fixes.total.toLocaleString(locale)}</p>
              {view.fixes.total === 0 ? (
                <p {...stylex.props(styles.detail)}>{t(locale, "insightsFixesNone")}</p>
              ) : (
                <ul {...stylex.props(styles.fixes)}>
                  {view.fixes.corrected > 0 && (
                    <li {...stylex.props(styles.fix)}>
                      {t(locale, "insightsWordsCorrected")}
                      <Info label={t(locale, "insightsWordsCorrectedAbout")}>
                        {t(locale, "insightsWordsCorrectedInfo")}
                      </Info>
                      {view.fixes.corrected < view.fixes.total && (
                        <span {...stylex.props(styles.count)}>
                          {view.fixes.corrected.toLocaleString(locale)}
                        </span>
                      )}
                    </li>
                  )}
                  {view.fixes.dictionaryFixes > 0 && (
                    <li {...stylex.props(styles.fix)}>
                      {t(locale, "insightsDictionaryFixes")}
                      <Info label={t(locale, "insightsDictionaryFixesAbout")}>
                        {t(locale, "insightsDictionaryFixesInfo")}
                      </Info>
                      {view.fixes.dictionaryFixes < view.fixes.total && (
                        <span {...stylex.props(styles.count)}>
                          {view.fixes.dictionaryFixes.toLocaleString(locale)}
                        </span>
                      )}
                    </li>
                  )}
                </ul>
              )}
            </Stat>
          </div>
          <Stat label={t(locale, "insightsStreak")} help="insights.streak">
            <div {...stylex.props(styles.streaks)}>
              <p {...stylex.props(styles.value)}>
                {view.streak.current}{" "}
                <span {...stylex.props(styles.unit)}>
                  {t(locale, "insightsStreakCurrent", { count: view.streak.current })}
                </span>
              </p>
              <p {...stylex.props(styles.value)}>
                {view.streak.longest}{" "}
                <span {...stylex.props(styles.unit)}>
                  {t(locale, "insightsStreakLongest", { count: view.streak.longest })}
                </span>
              </p>
            </div>
            <Activity heatmap={weeks === null ? null : view.heatmap} fit={fit} />
          </Stat>
          {where && <WhereYouDictate where={where} />}
        </div>
      )}
    </div>
  );
});
