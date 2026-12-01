import { t, type PlainMessageKey } from "../shared/i18n/catalog.ts";
import type { AppPage } from "./HubShell.tsx";

type HelpItem<Text> = {
  readonly anchor: string;
  readonly title: Text;
  readonly body: Text;
};

type Help<Text> = {
  readonly heading: Text;
  readonly overview: Text;
  readonly items: readonly HelpItem<Text>[];
};

export type ViewHelp = Help<string>;

/** Every page decides: its help, or null to show no info button until its help is written. */
export const viewHelp = {
  home: null,
  meetings: {
    heading: "helpMeetingsHeading",
    overview: "helpMeetingsOverview",
    items: [
      { anchor: "meetings.start", title: "helpMeetingsStartTitle", body: "helpMeetingsStartBody" },
      {
        anchor: "meetings.settings",
        title: "helpMeetingsSettingsTitle",
        body: "helpMeetingsSettingsBody",
      },
      { anchor: "meetings.tabs", title: "helpMeetingsTabsTitle", body: "helpMeetingsTabsBody" },
      {
        anchor: "meetings.search",
        title: "helpMeetingsSearchTitle",
        body: "helpMeetingsSearchBody",
      },
      { anchor: "meetings.list", title: "helpMeetingsListTitle", body: "helpMeetingsListBody" },
      {
        anchor: "meetings.overview",
        title: "helpMeetingsOverviewTitle",
        body: "helpMeetingsOverviewBody",
      },
    ],
  },
  insights: {
    heading: "helpInsightsHeading",
    overview: "helpInsightsOverview",
    items: [
      { anchor: "insights.pace", title: "helpInsightsPaceTitle", body: "helpInsightsPaceBody" },
      { anchor: "insights.words", title: "helpInsightsWordsTitle", body: "helpInsightsWordsBody" },
      { anchor: "insights.fixes", title: "helpInsightsFixesTitle", body: "helpInsightsFixesBody" },
      {
        anchor: "insights.streak",
        title: "helpInsightsStreakTitle",
        body: "helpInsightsStreakBody",
      },
      { anchor: "insights.where", title: "helpInsightsWhereTitle", body: "helpInsightsWhereBody" },
    ],
  },
  style: null,
  transforms: null,
  snippets: null,
  dictionary: null,
} as const satisfies Record<AppPage, Help<PlainMessageKey> | null>;

export type HelpPage = {
  [P in AppPage]: (typeof viewHelp)[P] extends null ? never : P;
}[AppPage];

export type HelpAnchor = (typeof viewHelp)[HelpPage]["items"][number]["anchor"];

export function helpFor(page: AppPage, locale: string | undefined): ViewHelp | null {
  const help: Help<PlainMessageKey> | null = viewHelp[page];
  return (
    help && {
      heading: t(locale, help.heading),
      overview: t(locale, help.overview),
      items: help.items.map(({ anchor, title, body }) => ({
        anchor,
        title: t(locale, title),
        body: t(locale, body),
      })),
    }
  );
}

export const helpAnchor = (anchor: HelpAnchor) => ({ "data-help": anchor });

/** The control for an anchor, if the page shows it; narrow windows hide some, like the overview. */
export function findAnchor(anchor: string): HTMLElement | null {
  const found = document.querySelector<HTMLElement>(`[data-help="${anchor}"]`);
  return found && found.getClientRects().length > 0 ? found : null;
}
