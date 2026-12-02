// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vite-plus/test";

import { DEFAULT_SETTINGS, type Settings } from "../shared/api.ts";
import { GeneralSettings } from "./GeneralSettings.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

async function render(settings: Settings) {
  const updateSettings = vi.fn(async () => {});
  (window as unknown as { voice: unknown }).voice = {
    getSnapshot: vi.fn(),
    stopMicrophoneTest: vi.fn(async () => {}),
    updateSettings,
  };
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root?.render(
      <GeneralSettings
        settings={settings}
        microphones={{ kind: "ready", devices: [], defaultUid: null }}
        microphoneTest={{ kind: "off" }}
        microphonePermission="granted"
        updates={{
          version: "0.0.1",
          installedChannel: "stable",
          channel: "stable",
          status: { kind: "idle" },
        }}
        systemLanguages={["pl-PL", "en-US"]}
      />,
    ),
  );
  return { host, updateSettings };
}

const resetSpokenLanguage = (host: HTMLElement) =>
  host.querySelector<HTMLElement>('[aria-label="Reset Spoken language to default"]');

afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

test("Auto-detect is the default spoken language, so it offers no reset", async () => {
  const { host } = await render({ ...DEFAULT_SETTINGS, dictationLanguage: "auto" });
  expect(document.getElementById("setting-dictation-language")?.textContent).toBe("Auto-detect");
  expect(resetSpokenLanguage(host)).toBeNull();
});

test.each(["en", "pl"] as const)("resetting %s goes back to Auto-detect", async (language) => {
  const { host, updateSettings } = await render({
    ...DEFAULT_SETTINGS,
    dictationLanguage: language,
  });
  await act(async () => resetSpokenLanguage(host)?.click());
  expect(updateSettings).toHaveBeenCalledWith({ dictationLanguage: "auto" });
});
