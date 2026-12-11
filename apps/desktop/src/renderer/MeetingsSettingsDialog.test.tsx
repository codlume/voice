// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import type { CalendarPermission, HubApi } from "../shared/api.ts";
import { DEFAULT_MEETINGS_SETTINGS, type MeetingsSettings } from "../shared/meetings.ts";
import { MeetingsSettingsDialog } from "./MeetingsSettingsDialog.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.replaceChildren();
});

const settle = () => act(async () => {});
const text = () => document.body.textContent ?? "";

async function render(calendar: CalendarPermission, settings: Partial<MeetingsSettings> = {}) {
  const main = {
    updateMeetingsSettings: vi.fn(async () => {}),
    requestPermission: vi.fn(async () => {}),
  };
  const openPeople = vi.fn();
  (window as { voice?: HubApi }).voice = {
    getSnapshot: () => Promise.reject(new Error("not needed")),
    ...main,
  } as Partial<HubApi> as HubApi;
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root?.render(
      <MeetingsSettingsDialog
        open
        onOpenChange={() => {}}
        settings={{ ...DEFAULT_MEETINGS_SETTINGS, ...settings }}
        meetings={[]}
        calendar={calendar}
        onOpenPeople={openPeople}
      />,
    ),
  );
  await vi.waitFor(async () => {
    await settle();
    expect(text()).toContain("Name speakers from my calendar");
  });
  return { ...main, openPeople };
}

async function click(element: Element) {
  await act(async () => (element as HTMLElement).click());
  await settle();
}

const calendarSwitch = () => document.querySelector("#meetings-name-from-calendar")!;
const voicesSwitch = () => document.querySelector("#meetings-recognize-voices")!;
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((found) => found.textContent?.trim() === label);

const states = [
  {
    calendar: "notDetermined",
    says: "Voice needs access to your calendars to read the guest list.",
    action: "Allow access",
  },
  {
    calendar: "granted",
    says: "Voice reads the guests of the event you record.",
    action: null,
  },
  {
    calendar: "denied",
    says: "Calendar access is off for Voice. Turn it on in System Settings.",
    action: "Open System Settings",
  },
  {
    calendar: "unavailable",
    says: "Your organization or Screen Time manages calendar access on this Mac.",
    action: null,
  },
] as const;

describe("speaker names", () => {
  test("the calendar setting sits directly above Recognize voices under one heading", async () => {
    await render("granted");
    const heading = [...document.querySelectorAll("h2")].find(
      (found) => found.textContent === "Speaker names",
    );
    const switches = [...heading!.closest("section")!.querySelectorAll("[role=switch]")];
    expect(switches.map(({ id }) => id)).toEqual([
      "meetings-name-from-calendar",
      "meetings-recognize-voices",
    ]);
  });

  test("with the calendar setting off, it says nothing about calendar access", async () => {
    const main = await render("notDetermined");
    for (const { says } of states) expect(text()).not.toContain(says);
    expect(button("Allow access")).toBeUndefined();
    expect(main.requestPermission).not.toHaveBeenCalled();
  });

  test.each(states)(
    "with the calendar setting on and access $calendar, it says so and offers $action",
    async ({ calendar, says, action }) => {
      const main = await render(calendar, { nameFromCalendar: true });
      expect(text()).toContain(says);
      for (const other of states) if (other.says !== says) expect(text()).not.toContain(other.says);
      for (const label of ["Allow access", "Open System Settings"]) {
        expect(button(label) !== undefined).toBe(label === action);
      }
      if (action) {
        await click(button(action)!);
        expect(main.requestPermission).toHaveBeenCalledWith("calendar");
      }
    },
  );

  test("turning the calendar setting on saves it and asks macOS for access never asked about", async () => {
    const main = await render("notDetermined");
    await click(calendarSwitch());
    expect(main.updateMeetingsSettings).toHaveBeenCalledWith({ nameFromCalendar: true });
    expect(main.requestPermission).toHaveBeenCalledWith("calendar");
  });

  test.each(["granted", "denied", "unavailable"] as const)(
    "turning the calendar setting on with access %s saves it without asking",
    async (calendar) => {
      const main = await render(calendar);
      await click(calendarSwitch());
      expect(main.updateMeetingsSettings).toHaveBeenCalledWith({ nameFromCalendar: true });
      expect(main.requestPermission).not.toHaveBeenCalled();
    },
  );

  test("turning the calendar setting off saves it without asking", async () => {
    const main = await render("notDetermined", { nameFromCalendar: true });
    await click(calendarSwitch());
    expect(main.updateMeetingsSettings).toHaveBeenCalledWith({ nameFromCalendar: false });
    expect(main.requestPermission).not.toHaveBeenCalled();
  });

  test("Recognize voices saves its own setting", async () => {
    const main = await render("granted");
    await click(voicesSwitch());
    expect(main.updateMeetingsSettings).toHaveBeenCalledWith({ recognizeVoices: true });
    expect(main.requestPermission).not.toHaveBeenCalled();
  });

  test("Manage people opens the People settings", async () => {
    const main = await render("granted");
    await click(button("Manage people")!);
    expect(main.openPeople).toHaveBeenCalledOnce();
  });
});
