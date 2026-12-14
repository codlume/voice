import * as stylex from "@stylexjs/stylex";
import { speakerToken } from "@voice/cleanup/summary";
import { Fragment, type ReactNode } from "react";

import { t } from "../shared/i18n/catalog.ts";
import { clock } from "../shared/meeting-markdown.ts";
import {
  foundNothing,
  taskGroups,
  type Speaker,
  type StructuredSummary,
  type Summary,
} from "../shared/meetings.ts";
import { useLocale } from "./locale.tsx";
import { inlineRuns, summaryBlocks, type Block } from "./meetingsView.ts";
import { color, leading, radius, space, text as size } from "./tokens.stylex.ts";

const styles = stylex.create({
  // A neutral tint: a name is not a link, so it never takes the primary color.
  name: {
    paddingInline: space.xxs,
    borderRadius: radius.xs,
    backgroundColor: `color-mix(in srgb, ${color.mutedForeground} 15%, transparent)`,
    color: color.foreground,
    fontWeight: 500,
  },
  bold: { fontWeight: 600 },
  summary: {
    display: "flex",
    flexDirection: "column",
    gap: space.md,
    fontSize: size.base,
    lineHeight: leading.base,
  },
  paragraph: { margin: 0 },
  heading: {
    margin: 0,
    marginTop: space.sm,
    fontSize: size.base,
    fontWeight: 600,
    lineHeight: leading.base,
  },
  list: {
    margin: 0,
    paddingLeft: space.lg,
    display: "flex",
    flexDirection: "column",
    gap: space.xxs,
  },
  nested: { marginTop: space.xxs },
  section: { display: "flex", flexDirection: "column", gap: space.xs },
  owner: { margin: 0, marginTop: space.xs, fontSize: size.base, fontWeight: 600 },
  items: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: space.xxs,
  },
  item: { display: "flex", alignItems: "baseline", gap: space.sm },
  // The transcript's time, made a button: it opens the transcript at the line.
  time: {
    flexShrink: 0,
    padding: 0,
    borderWidth: 0,
    borderRadius: radius.xs,
    backgroundColor: "transparent",
    color: { default: color.mutedForeground, ":hover": color.foreground },
    font: "inherit",
    fontSize: size.xs,
    lineHeight: leading.xs,
    fontVariantNumeric: "tabular-nums",
    cursor: "pointer",
    outline: { default: "none", ":focus-visible": `2px solid ${color["--ring"]}` },
    outlineOffset: 2,
  },
  note: { margin: 0, color: color.mutedForeground, fontSize: size.sm, lineHeight: leading.sm },
});

export function Inline({ text, speakers }: { text: string; speakers: readonly Speaker[] }) {
  return inlineRuns(text, speakers, useLocale()).map((run) =>
    run.name ? (
      <mark key={run.at} {...stylex.props(styles.name, run.bold && styles.bold)}>
        {run.text}
      </mark>
    ) : run.bold ? (
      <strong key={run.at} {...stylex.props(styles.bold)}>
        {run.text}
      </strong>
    ) : (
      <Fragment key={run.at}>{run.text}</Fragment>
    ),
  );
}

function SummaryBlock({ block, speakers }: { block: Block; speakers: readonly Speaker[] }) {
  if (block.kind === "heading") {
    return (
      <h3 {...stylex.props(styles.heading)}>
        <Inline text={block.text} speakers={speakers} />
      </h3>
    );
  }
  if (block.kind === "paragraph") {
    return (
      <p {...stylex.props(styles.paragraph)}>
        <Inline text={block.text} speakers={speakers} />
      </p>
    );
  }
  return (
    <ul {...stylex.props(styles.list)}>
      {block.items.map((item) => (
        <li key={item.line}>
          <Inline text={item.text} speakers={speakers} />
          {item.children.length > 0 && (
            <ul {...stylex.props(styles.list, styles.nested)}>
              {item.children.map((child) => (
                <li key={child.line}>
                  <Inline text={child.text} speakers={speakers} />
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

export function SummaryMarkdown({
  markdown,
  speakers,
}: {
  markdown: string;
  speakers: readonly Speaker[];
}) {
  return (
    <div {...stylex.props(styles.summary)}>
      {summaryBlocks(markdown).map((block) => (
        <SummaryBlock key={block.line} block={block} speakers={speakers} />
      ))}
    </div>
  );
}

type Jump = (startMs: number) => void;

function Item({
  startMs,
  onJump,
  children,
}: {
  startMs: number;
  onJump: Jump;
  children: ReactNode;
}) {
  const locale = useLocale();
  const time = clock(startMs);
  return (
    <li {...stylex.props(styles.item)}>
      <button
        type="button"
        aria-label={t(locale, "meetingsSummaryShowInTranscript", { time })}
        onClick={() => onJump(startMs)}
        {...stylex.props(styles.time)}
      >
        {time}
      </button>
      <span>{children}</span>
    </li>
  );
}

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section {...stylex.props(styles.section)}>
      <h3 {...stylex.props(styles.heading)}>{heading}</h3>
      {children}
    </section>
  );
}

function Points({
  points,
  speakers,
  onJump,
}: {
  points: readonly { text: string; startMs: number }[];
  speakers: readonly Speaker[];
  onJump: Jump;
}) {
  return (
    <ul {...stylex.props(styles.items)}>
      {points.map(({ text, startMs }) => (
        <Item key={`${startMs}:${text}`} startMs={startMs} onJump={onJump}>
          <Inline text={text} speakers={speakers} />
        </Item>
      ))}
    </ul>
  );
}

function StructuredSummaryView({
  summary,
  speakers,
  onJump,
}: {
  summary: StructuredSummary;
  speakers: readonly Speaker[];
  onJump: Jump;
}) {
  const locale = useLocale();
  const groups = taskGroups(summary.actionItems, speakers);
  const topics = summary.topics.map(({ title, startMs }) => ({ text: title, startMs }));
  return (
    <div {...stylex.props(styles.summary)}>
      {summary.tldr.trim() !== "" && (
        <p {...stylex.props(styles.paragraph)}>
          <Inline text={summary.tldr} speakers={speakers} />
        </p>
      )}
      {foundNothing(summary) && (
        <p {...stylex.props(styles.note)}>{t(locale, "meetingsSummaryNothingFound")}</p>
      )}
      {summary.decisions.length > 0 && (
        <Section heading={t(locale, "meetingsSummaryDecisions")}>
          <Points points={summary.decisions} speakers={speakers} onJump={onJump} />
        </Section>
      )}
      {groups.length > 0 && (
        <Section heading={t(locale, "meetingsSummaryActionItems")}>
          {groups.map(({ owner, tasks }) => (
            <Fragment key={owner ?? ""}>
              <h4 {...stylex.props(styles.owner)}>
                {owner === null ? (
                  t(locale, "meetingsSummaryUnassigned")
                ) : (
                  <Inline text={speakerToken(owner)} speakers={speakers} />
                )}
              </h4>
              <ul {...stylex.props(styles.items)}>
                {tasks.map(({ task, due, startMs }) => (
                  <Item key={`${startMs}:${task}`} startMs={startMs} onJump={onJump}>
                    <Inline text={due === null ? task : `${task} — ${due}`} speakers={speakers} />
                  </Item>
                ))}
              </ul>
            </Fragment>
          ))}
        </Section>
      )}
      {summary.openQuestions.length > 0 && (
        <Section heading={t(locale, "meetingsSummaryOpenQuestions")}>
          <Points points={summary.openQuestions} speakers={speakers} onJump={onJump} />
        </Section>
      )}
      {topics.length > 0 && (
        <Section heading={t(locale, "meetingsSummaryTopics")}>
          <Points points={topics} speakers={speakers} onJump={onJump} />
        </Section>
      )}
      {summary.partial && (
        <p {...stylex.props(styles.note)}>{t(locale, "meetingsSummaryPartial")}</p>
      )}
    </div>
  );
}

/** A meeting's summary: structured with times that open the transcript, or Markdown as it was saved. */
export function SummaryView({
  summary,
  speakers,
  onJump,
}: {
  summary: Summary;
  speakers: readonly Speaker[];
  onJump: Jump;
}) {
  return "markdown" in summary ? (
    <SummaryMarkdown markdown={summary.markdown} speakers={speakers} />
  ) : (
    <StructuredSummaryView summary={summary} speakers={speakers} onJump={onJump} />
  );
}
