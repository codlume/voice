import { describe, expect, test, vi } from "vite-plus/test";

import type { Permissions } from "../shared/api.ts";
import { trayMenuTemplate, trayStatus, trayStatusItems, type TrayMenu } from "./tray.ts";

const granted: Permissions = {
  microphone: "granted",
  accessibility: "granted",
  systemAudio: "notDetermined",
  calendar: "notDetermined",
};

const labels = (permissions: Permissions) =>
  trayStatusItems(trayStatus(permissions), () => {}).map((item) => item.label ?? item.type);

describe("tray status", () => {
  test("says nothing while dictation has what it needs, whatever meetings lack", () => {
    expect(trayStatus(granted)).toEqual({ kind: "ok" });
    expect(labels({ ...granted, systemAudio: "denied" })).toEqual([]);
  });

  test("offers to allow each missing dictation permission, the shortcut first", () => {
    expect(labels({ ...granted, accessibility: "denied" })).toEqual([
      "Shortcut off: allow Accessibility…",
      "separator",
    ]);
    expect(labels({ ...granted, microphone: "notDetermined" })).toEqual([
      "Microphone off: allow access…",
      "separator",
    ]);
    expect(labels({ ...granted, microphone: "denied", accessibility: "notDetermined" })).toEqual([
      "Shortcut off: allow Accessibility…",
      "Microphone off: allow access…",
      "separator",
    ]);
  });

  test("an Allow item asks for its own permission", () => {
    const allow = vi.fn();
    const items = trayStatusItems(
      trayStatus({ ...granted, microphone: "denied", accessibility: "denied" }),
      allow,
    );
    for (const item of items) item.click?.(undefined as never, undefined, undefined as never);
    expect(allow.mock.calls).toEqual([["accessibility"], ["microphone"]]);
  });
});

const menu = (overrides: Partial<TrayMenu>): TrayMenu => ({
  status: { kind: "ok" },
  update: "idle",
  hasTranscript: true,
  access: "open",
  meeting: { toggle: "start", item: { id: "meeting", label: "Start meeting" } },
  ...overrides,
});

describe("tray menu while locked", () => {
  const actions = { allow: () => {}, open: vi.fn(), copyLastTranscript: vi.fn(), update: () => {} };
  const items = (overrides: Partial<TrayMenu>) => trayMenuTemplate(menu(overrides), actions);

  test("offers Sign in to Voice first, hides Start meeting, and keeps Copy last transcript", () => {
    const locked = items({ access: "locked" });
    expect(locked.slice(0, 2).map((item) => item.label ?? item.type)).toEqual([
      "Sign in to Voice…",
      "separator",
    ]);
    expect(locked.find((item) => item.id === "meeting")).toBeUndefined();
    const copy = locked.find((item) => item.label === "Copy last transcript");
    expect(copy?.enabled).toBe(true);
    copy?.click?.(undefined as never, undefined, undefined as never);
    expect(actions.copyLastTranscript).toHaveBeenCalledOnce();
  });

  test("Sign in to Voice opens the Voice window", () => {
    items({ access: "locked" })[0]?.click?.(undefined as never, undefined, undefined as never);
    expect(actions.open).toHaveBeenCalledOnce();
  });

  test("keeps Stop meeting for a meeting that started before the lock", () => {
    const locked = items({
      access: "locked",
      meeting: { toggle: "stop", item: { id: "meeting", label: "Stop meeting" } },
    });
    expect(locked.find((item) => item.id === "meeting")?.label).toBe("Stop meeting");
  });

  test("shows no sign-in item and keeps Start meeting while open", () => {
    const open = items({});
    expect(open.map((item) => item.label)).not.toContain("Sign in to Voice…");
    expect(open.find((item) => item.id === "meeting")?.label).toBe("Start meeting");
  });
});
