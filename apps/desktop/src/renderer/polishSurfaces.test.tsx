// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { DEFAULT_SETTINGS, type PillApi, type PillState, type Snapshot } from "../shared/api.ts";
import type { HistoryState } from "../shared/history.ts";
import { catalogs } from "../shared/i18n/catalog.ts";
import { dayKey, EMPTY_INSIGHTS } from "../shared/insights.ts";
import { GeneralSettings } from "./GeneralSettings.tsx";
import { History } from "./History.tsx";
import { Home } from "./Home.tsx";
import { Insights } from "./Insights.tsx";
import { LocaleProvider } from "./locale.tsx";
import { PillCapsule } from "./PillCapsule.tsx";
import { Style } from "./Style.tsx";
import { Transforms } from "./Transforms.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pl = catalogs.pl;

const snapshot: Snapshot = {
  microphones: { kind: "ready", devices: [], defaultUid: null },
  microphoneTest: { kind: "off" },
  optionCharacters: {},
  updates: {
    version: "0.0.1",
    installedChannel: "stable",
    channel: "stable",
    status: { kind: "idle" },
  },
  session: { kind: "idle" },
  permissions: { microphone: "granted", accessibility: "granted", systemAudio: "granted" },
  speakerModel: "ready",
  loginItem: "off",
  models: {
    asr: { state: "ready" },
    cleanup: { state: "ready" },
    transform: { state: "installed" },
  },
  settings: { ...DEFAULT_SETTINGS, uiLanguage: "pl" },
  systemLanguages: ["pl-PL", "en-US"],
  account: { kind: "signedOut" },
  meetingNotices: [],
  restartNotice: null,
};

const now = Date.now();
const history: HistoryState = {
  entries: [
    { id: "one", at: now - 60_000, raw: "um meet anna", text: "Meet Anna.", status: "inserted" },
    { id: "two", at: now - 120_000, raw: "Call Ola.", text: "Call Ola.", status: "notInserted" },
  ],
  retention: "forever",
  saveFailed: false,
};
const insights = {
  ...EMPTY_INSIGHTS,
  days: { [dayKey(new Date(now))]: 120 },
  recent: [{ words: 120, ms: 40_000 }],
};

let root: Root;

beforeEach(() => {
  document.documentElement.lang = "";
  const replies: Record<string, unknown> = {
    getInsights: insights,
    getInstalledApps: [],
    getAppIcons: {},
    getLastTransform: null,
  };
  (window as unknown as { voice: unknown }).voice = new Proxy<Record<string, unknown>>(
    { getSnapshot: vi.fn() },
    {
      get: (target, name: string) => {
        if (name in target) return target[name];
        if (name.startsWith("on")) return () => () => {};
        return async () => replies[name];
      },
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const inPolish = (node: ReactNode) =>
  act(async () => root.render(<LocaleProvider snapshot={snapshot}>{node}</LocaleProvider>));

const textAttributes = ["aria-label", "aria-description", "title", "placeholder"];

function surfaceText(): string[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const text: string[] = [];
  while (walker.nextNode()) text.push(walker.currentNode.textContent ?? "");
  const attributes = [...document.body.querySelectorAll("*")].flatMap((element) =>
    textAttributes.flatMap((name) => element.getAttribute(name) ?? []),
  );
  return [...text, ...attributes];
}

const keyPattern = new RegExp(
  `(?<![\\w.])(${Object.keys(catalogs.en)
    .map((key) => key.replaceAll(".", "\\."))
    .join("|")})(?![\\w.])`,
  "u",
);

function expectClean(...polish: string[]) {
  const text = surfaceText();
  expect(text.filter((part) => /\{\w+\}/u.test(part))).toEqual([]);
  expect(text.flatMap((part) => part.match(keyPattern)?.[0] ?? [])).toEqual([]);
  const readable = [document.body.textContent, ...text].join("\n");
  for (const message of polish) expect(readable).toContain(message);
}

const expectPolishDocument = () => expect(document.documentElement.lang).toMatch(/^pl\b/u);

describe("with Polish as the UI language", () => {
  test("Home is in Polish", async () => {
    await inPolish(<Home snapshot={snapshot} history={history} onOpenInsights={() => {}} />);
    expectPolishDocument();
    expectClean(pl.homeTryIt, pl.historyTitle);
  });

  test("History is in Polish", async () => {
    await inPolish(<History history={history} today={dayKey(new Date(now))} />);
    expectPolishDocument();
    expectClean(pl.historySearchLabel, pl.historyCopy);
  });

  test("Settings General shows the App language row with Polski chosen", async () => {
    await inPolish(
      <GeneralSettings
        settings={snapshot.settings}
        microphones={snapshot.microphones}
        microphoneTest={snapshot.microphoneTest}
        microphonePermission={snapshot.permissions.microphone}
        updates={snapshot.updates}
        systemLanguages={snapshot.systemLanguages}
      />,
    );
    expectPolishDocument();
    expectClean(pl.uiLanguageSection, pl.uiLanguageTitle);
    expect(document.getElementById("setting-ui-language")?.textContent).toBe("Polski");
  });

  test("Transforms is in Polish", async () => {
    await inPolish(
      <Transforms
        settings={snapshot.settings}
        model={snapshot.models.transform}
        optionCharacters={{}}
        onOpenModels={() => {}}
      />,
    );
    expectPolishDocument();
    expectClean(pl.transformsTitle, pl.transformsSubtitle);
  });

  test("Style is in Polish", async () => {
    await inPolish(<Style settings={snapshot.settings} />);
    expectPolishDocument();
    expectClean(pl.styleTitle, pl.styleSubtitle);
  });

  test("Insights is in Polish", async () => {
    await inPolish(<Insights assignments={[]} />);
    expectPolishDocument();
    expectClean(pl.insightsWhere, pl.insightsLess);
  });

  test.each<[PillState, "flowBarListening" | "flowBarTranscribing" | "flowBarTransforming"]>([
    [{ kind: "listening" }, "flowBarListening"],
    [{ kind: "processing", overdue: false }, "flowBarTranscribing"],
    [{ kind: "transforming", loading: false }, "flowBarTransforming"],
  ])("the Flow Bar pill in %j is in Polish", async (session, key) => {
    (window as { voice?: PillApi }).voice = {
      getPillSnapshot: vi.fn(),
      onLevel: () => () => {},
      setPillClickable: async () => {},
      openNotepad: async () => {},
      allowPermission: vi.fn(async () => {}),
    } as Partial<PillApi> as PillApi;
    await act(async () =>
      root.render(<PillCapsule session={session} alwaysShowPill meeting={null} lang="pl-PL" />),
    );
    expectClean(pl[key]);
  });
});
