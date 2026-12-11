// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { DEFAULT_SETTINGS, type PillApi, type PillState, type Snapshot } from "../shared/api.ts";
import type { HistoryState } from "../shared/history.ts";
import { catalogs, t } from "../shared/i18n/catalog.ts";
import type { UiLanguage } from "../shared/i18n/locale.ts";
import { dayKey, EMPTY_INSIGHTS } from "../shared/insights.ts";
import { DEFAULT_MEETINGS_SETTINGS, type PersonId } from "../shared/meetings.ts";
import { GeneralSettings } from "./GeneralSettings.tsx";
import { History } from "./History.tsx";
import { Home } from "./Home.tsx";
import { Insights } from "./Insights.tsx";
import { LocaleProvider } from "./locale.tsx";
import { PeopleSettings } from "./PeopleSettings.tsx";
import { PillCapsule } from "./PillCapsule.tsx";
import { Style } from "./Style.tsx";
import { Transforms } from "./Transforms.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languages: [Exclude<UiLanguage, "en">, string, string][] = [
  ["de", "de-DE", "Deutsch"],
  ["es", "es-ES", "Español"],
  ["fr", "fr-FR", "Français"],
  ["it", "it-IT", "Italiano"],
  ["nl", "nl-NL", "Nederlands"],
  ["pl", "pl-PL", "Polski"],
  ["pt", "pt-BR", "Português"],
];

const baseSnapshot: Snapshot = {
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
  permissions: {
    microphone: "granted",
    accessibility: "granted",
    systemAudio: "granted",
    calendar: "granted",
  },
  speakerModel: "ready",
  loginItem: "off",
  models: {
    asr: { state: "ready" },
    cleanup: { state: "ready" },
    transform: { state: "installed" },
  },
  settings: DEFAULT_SETTINGS,
  systemLanguages: ["en-US"],
  account: { kind: "signedOut" },
  access: "open",
  signInGate: false,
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

function expectClean(...messages: string[]) {
  const text = surfaceText();
  expect(text.filter((part) => /\{\w+\}/u.test(part))).toEqual([]);
  expect(text.flatMap((part) => part.match(keyPattern)?.[0] ?? [])).toEqual([]);
  const readable = [document.body.textContent, ...text].join("\n");
  for (const message of messages) expect(readable).toContain(message);
}

describe.each(languages)("with %s as the UI language", (language, locale, endonym) => {
  const messages = catalogs[language];
  const snapshot: Snapshot = {
    ...baseSnapshot,
    settings: { ...DEFAULT_SETTINGS, uiLanguage: language },
    systemLanguages: [locale, "en-US"],
  };
  const render = (node: ReactNode) =>
    act(async () => root.render(<LocaleProvider snapshot={snapshot}>{node}</LocaleProvider>));
  const expectDocumentLanguage = () =>
    expect(document.documentElement.lang).toMatch(new RegExp(`^${language}\\b`, "u"));

  test("Home is translated", async () => {
    await render(<Home snapshot={snapshot} history={history} onOpenInsights={() => {}} />);
    expectDocumentLanguage();
    expectClean(messages.homeTryIt, messages.historyTitle);
  });

  test("History is translated", async () => {
    await render(<History history={history} today={dayKey(new Date(now))} />);
    expectDocumentLanguage();
    expectClean(messages.historySearchLabel, messages.historyCopy);
  });

  test("Settings General shows the App language row with the language chosen", async () => {
    await render(
      <GeneralSettings
        settings={snapshot.settings}
        microphones={snapshot.microphones}
        microphoneTest={snapshot.microphoneTest}
        microphonePermission={snapshot.permissions.microphone}
        updates={snapshot.updates}
        systemLanguages={snapshot.systemLanguages}
      />,
    );
    expectDocumentLanguage();
    expectClean(messages.uiLanguageSection, messages.uiLanguageTitle);
    expect(document.getElementById("setting-ui-language")?.textContent).toBe(endonym);
  });

  test("Transforms is translated", async () => {
    await render(
      <Transforms
        settings={snapshot.settings}
        model={snapshot.models.transform}
        optionCharacters={{}}
        onOpenModels={() => {}}
      />,
    );
    expectDocumentLanguage();
    expectClean(messages.transformsTitle, messages.transformsSubtitle);
  });

  test("Style is translated", async () => {
    await render(<Style settings={snapshot.settings} />);
    expectDocumentLanguage();
    expectClean(messages.styleTitle, messages.styleSubtitle);
  });

  test("Insights is translated", async () => {
    await render(<Insights assignments={[]} />);
    expectDocumentLanguage();
    expectClean(messages.insightsWhere, messages.insightsLess);
  });

  test("Settings People is translated, with a voiceprint count and the Recognize voices notice", async () => {
    const voice = (window as unknown as { voice: Record<string, unknown> }).voice;
    voice.getPeople = async () => [
      {
        id: "person:ola" as PersonId,
        name: "Ola",
        aliases: [],
        voice: { consentedAt: 1, samples: 2 },
      },
    ];
    voice.getMeetings = async () => ({
      meetings: [],
      folders: [],
      settings: { ...DEFAULT_MEETINGS_SETTINGS, recognizeVoices: false },
    });
    await render(<PeopleSettings onOpenMeetingSettings={() => {}} />);
    await act(async () => {});
    expectDocumentLanguage();
    expectClean(
      messages["people.section"],
      messages["people.recognizeOffTitle"],
      messages["people.forgetButton"],
      t(locale, "people.voiceSamples", { count: 2 }),
    );
  });

  test.each<[PillState, "flowBarListening" | "flowBarTranscribing" | "flowBarTransforming"]>([
    [{ kind: "listening" }, "flowBarListening"],
    [{ kind: "processing", overdue: false }, "flowBarTranscribing"],
    [{ kind: "transforming", loading: false }, "flowBarTransforming"],
  ])("the Flow Bar pill in %j is translated", async (session, key) => {
    (window as { voice?: PillApi }).voice = {
      getPillSnapshot: vi.fn(),
      onLevel: () => () => {},
      setPillClickable: async () => {},
      openNotepad: async () => {},
      allowPermission: vi.fn(async () => {}),
    } as Partial<PillApi> as PillApi;
    await act(async () =>
      root.render(<PillCapsule session={session} alwaysShowPill meeting={null} lang={locale} />),
    );
    expectClean(messages[key]);
  });
});
