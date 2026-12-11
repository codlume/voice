import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { MenuItemConstructorOptions } from "electron";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import type { Permissions, UpdateStatus } from "../shared/api.ts";
import { catalogs, type MessageKey } from "../shared/i18n/catalog.ts";
import { en } from "../shared/i18n/en.ts";
import { UI_LANGUAGES } from "../shared/i18n/locale.ts";
import { mainApp } from "../shared/i18n/en/main-app.ts";
import { mainHub } from "../shared/i18n/en/main-hub.ts";
import { mainMeetings } from "../shared/i18n/en/main-meetings.ts";
import { applicationMenuTemplate } from "./menu.ts";
import { trayMenuTemplate, trayStatus } from "./tray.ts";
import { setUiLocale, uiText } from "./ui-text.ts";
import { fixtureText } from "../shared/testing/ui-text.ts";

vi.mock("./ui-text.ts", async (original) => {
  const actual = await original<typeof import("./ui-text.ts")>();
  return { ...actual, uiText: vi.fn(actual.uiText) };
});

const { uiText: catalogText } =
  await vi.importActual<typeof import("./ui-text.ts")>("./ui-text.ts");
afterEach(() => vi.mocked(uiText).mockImplementation(catalogText));

const granted: Permissions = {
  microphone: "granted",
  accessibility: "granted",
  systemAudio: "granted",
  calendar: "notDetermined",
};
const actions = { allow() {}, open() {}, copyLastTranscript() {}, update() {} };

const flatten = (items: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] =>
  items.flatMap((item) => [item, ...(Array.isArray(item.submenu) ? flatten(item.submenu) : [])]);

const labels = (items: MenuItemConstructorOptions[]) =>
  flatten(items).flatMap((item) => (item.label === undefined ? [] : [item.label]));

function trayLabels(permissions: Permissions, update: UpdateStatus["kind"]) {
  return labels(
    trayMenuTemplate(
      {
        status: trayStatus(permissions),
        update,
        hasTranscript: true,
        access: "open",
        meeting: { toggle: "start", item: { id: "meeting" } },
      },
      actions,
    ),
  );
}

const menus = () => [
  ...labels(applicationMenuTemplate(() => {}, { development: true })),
  ...trayLabels({ ...granted, accessibility: "denied", microphone: "denied" }, "idle"),
  ...trayLabels(granted, "available"),
  ...trayLabels(granted, "ready"),
];

describe("main-process menus", () => {
  test("take every label from the catalog", () => {
    vi.mocked(uiText).mockImplementation((key) => fixtureText(`⟦${key}⟧`));
    for (const label of menus()) {
      expect(label).toMatch(/^⟦\w+⟧$/u);
      expect(Object.keys(en)).toContain(label.slice(1, -1));
    }
  });

  test("keep their English labels", () => {
    expect(labels(applicationMenuTemplate(() => {}, { development: false }))).toEqual([
      "View",
      "Actual Size",
      "Zoom In",
      "Zoom In",
      "Zoom Out",
    ]);
    expect(
      trayLabels({ ...granted, accessibility: "denied", microphone: "denied" }, "idle"),
    ).toEqual([
      "Shortcut off: allow Accessibility…",
      "Microphone off: allow access…",
      "Open Voice",
      "Copy last transcript",
      "Check for updates…",
      "Quit",
    ]);
    expect(trayLabels(granted, "available")).toContain("Download update…");
    expect(trayLabels(granted, "ready")).toContain("Restart to update…");
  });
});

const translated = UI_LANGUAGES.filter((language) => language !== "en");

describe.each(translated)("main-process menus in %s", (language) => {
  afterEach(() => setUiLocale("en"));

  test("show the translated message for every label, with nothing left to fill in", () => {
    vi.mocked(uiText).mockImplementation((key) => fixtureText(key));
    const keys = menus() as MessageKey[];
    vi.mocked(uiText).mockImplementation(catalogText);
    setUiLocale(language);
    const localized = menus();
    expect(localized).toEqual(keys.map((key) => catalogs[language][key]));
    expect(localized.filter((label) => /\{\w+\}/u.test(label))).toEqual([]);
    expect(localized).toContain(catalogs[language].trayQuit);
    expect(localized).not.toContain(en.trayQuit);
  });
});

describe("the main-process catalog", () => {
  test("keeps every main-process message in the English catalog as written", () => {
    for (const fragment of [mainApp, mainHub, mainMeetings]) {
      for (const [key, message] of Object.entries(fragment)) {
        expect(en[key as keyof typeof en], key).toEqual(message);
      }
    }
  });
});

const QUOTE = "[\"'`]";
const ANYWHERE = [
  `\\blabel:\\s*${QUOTE}`,
  `\\bshow(?:ErrorBox|MessageBox(?:Sync)?)\\(\\s*${QUOTE}`,
  `\\bshowErrorBox\\([^,]*,\\s*${QUOTE}`,
];
const BUILDERS = [...ANYWHERE, `\\bnew Error\\(\\s*${QUOTE}[A-Z]`, `\\bmessage:\\s*${QUOTE}[A-Z]`];
const GUARDED_BUILDERS = new Set(["menu.ts", "tray.ts", "index.ts", "hub-commands.ts"]);

const mainSources = readdirSync(import.meta.dirname).filter(
  (file) => file.endsWith(".ts") && !file.includes(".test") && !file.includes("test-harness"),
);

describe("main-process sources", () => {
  test.each(mainSources)("%s writes no inline menu label or dialog text", (file) => {
    const patterns = GUARDED_BUILDERS.has(file) ? BUILDERS : ANYWHERE;
    const source = readFileSync(join(import.meta.dirname, file), "utf8");
    const inline = patterns.flatMap((pattern) => source.match(new RegExp(pattern, "gu")) ?? []);
    expect(inline).toEqual([]);
  });
});
