// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import type { HubApi, KnownPerson } from "../shared/api.ts";
import { DEFAULT_MEETINGS_SETTINGS, type PersonId } from "../shared/meetings.ts";
import { PeopleSettings } from "./PeopleSettings.tsx";
import { fakeMeetingsMain } from "./testing/meetingsFake.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const OLA = "person:ola" as PersonId;
const ola = (voice: KnownPerson["voice"]): KnownPerson => ({
  id: OLA,
  name: "Ola Nowak",
  aliases: [],
  voice,
});

let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.replaceChildren();
});

async function render(people: readonly KnownPerson[], { recognizeVoices = true } = {}) {
  const { api } = fakeMeetingsMain({
    state: {
      meetings: [],
      folders: [],
      settings: { ...DEFAULT_MEETINGS_SETTINGS, recognizeVoices },
    },
    transcripts: {},
    people,
  });
  const calls = {
    renamePerson: vi.fn(api.renamePerson),
    rememberPersonVoice: vi.fn(api.rememberPersonVoice),
    forgetPersonVoice: vi.fn(api.forgetPersonVoice),
    deletePerson: vi.fn(api.deletePerson),
  };
  (window as { voice?: HubApi }).voice = {
    getSnapshot: () => Promise.reject(new Error("not needed")),
    ...api,
    ...calls,
  } as Partial<HubApi> as HubApi;
  const onOpenMeetingSettings = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(<PeopleSettings onOpenMeetingSettings={onOpenMeetingSettings} />),
  );
  await settle();
  return { ...calls, onOpenMeetingSettings };
}

const settle = () => act(async () => {});
const text = () => document.body.textContent ?? "";

function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (element) => element.textContent?.trim() === name,
  );
  if (!found) throw new Error(`no button reads “${name}”`);
  return found;
}

async function click(element: Element) {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    element.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    (element as HTMLElement).click();
  });
  await settle();
}

const nameField = () => document.querySelector<HTMLInputElement>("input[aria-label='Name']")!;

async function type(value: string) {
  const field = nameField();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function press(key: string) {
  await act(async () => {
    nameField().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
  await settle();
}

describe("People settings", () => {
  test("with no one named yet, says where people come from", async () => {
    await render([]);
    expect(text()).toContain("No one yet");
    expect(text()).toContain("People you name in a meeting show up here.");
  });

  test("each person shows how much of their voice is remembered", async () => {
    await render([
      ola(null),
      {
        id: "person:bea" as PersonId,
        name: "Bea",
        aliases: [],
        voice: { consentedAt: 1, samples: 0 },
      },
      {
        id: "person:jan" as PersonId,
        name: "Jan",
        aliases: [],
        voice: { consentedAt: 1, samples: 1 },
      },
      {
        id: "person:ida" as PersonId,
        name: "Ida",
        aliases: [],
        voice: { consentedAt: 1, samples: 3 },
      },
    ]);
    const rows = [...document.querySelectorAll("li")].map((row) => row.textContent);
    expect(rows[0]).toContain("Voice not remembered");
    expect(rows[1]).toContain("Voice remembered, no voiceprints yet");
    expect(rows[2]).toContain("Voice remembered, 1 voiceprint");
    expect(rows[3]).toContain("Voice remembered, 3 voiceprints");
  });

  test("rename saves on Enter and shows the new name", async () => {
    const h = await render([ola(null)]);
    await click(button("Rename"));
    await type("  Aleksandra ");
    await press("Enter");
    expect(h.renamePerson).toHaveBeenCalledWith(OLA, "Aleksandra");
    expect(text()).toContain("Aleksandra");
    expect(text()).not.toContain("Ola Nowak");
  });

  test("rename saves with the Save button", async () => {
    const h = await render([ola(null)]);
    await click(button("Rename"));
    await type("Ola K.");
    await click(button("Save"));
    expect(h.renamePerson).toHaveBeenCalledWith(OLA, "Ola K.");
    expect(text()).toContain("Ola K.");
  });

  test("Escape or Cancel leaves the name as it was", async () => {
    const h = await render([ola(null)]);
    await click(button("Rename"));
    await type("Someone else");
    await press("Escape");
    expect(nameField()).toBeNull();
    await click(button("Rename"));
    expect(nameField().value).toBe("Ola Nowak");
    await type("Someone else");
    await click(button("Cancel"));
    expect(h.renamePerson).not.toHaveBeenCalled();
    expect(text()).toContain("Ola Nowak");
  });

  test("a blank name cannot be saved", async () => {
    const h = await render([ola(null)]);
    await click(button("Rename"));
    await type("   ");
    expect(button("Save").disabled).toBe(true);
    await press("Enter");
    expect(h.renamePerson).not.toHaveBeenCalled();
    expect(nameField()).not.toBeNull();
  });

  test("remembering a voice waits for the person's consent", async () => {
    const h = await render([ola(null)]);
    await click(button("Remember voice…"));
    const confirm = button("Remember voice");
    expect(confirm.disabled).toBe(true);
    const consent = [...document.querySelectorAll("label")].find(
      (label) => label.textContent === "Ola Nowak agreed to have their voice remembered",
    );
    await click(consent!.querySelector("input[type=checkbox]")!);
    expect(confirm.disabled).toBe(false);
    await click(confirm);
    expect(h.rememberPersonVoice).toHaveBeenCalledWith(OLA);
    expect(text()).toContain("Voice remembered, no voiceprints yet");
    expect(button("Forget voice…")).toBeTruthy();
  });

  test("consent is asked again each time the dialog opens", async () => {
    const h = await render([ola(null)]);
    await click(button("Remember voice…"));
    await click(document.querySelector("input[type=checkbox]")!);
    await click(button("Cancel"));
    await click(button("Remember voice…"));
    expect(button("Remember voice").disabled).toBe(true);
    expect(h.rememberPersonVoice).not.toHaveBeenCalled();
  });

  test("forgetting a voice keeps the person, with their voice not remembered", async () => {
    const h = await render([ola({ consentedAt: 1, samples: 3 })]);
    await click(button("Forget voice…"));
    expect(text()).toContain("Forget the voice of Ola Nowak?");
    await click(button("Forget voice"));
    expect(h.forgetPersonVoice).toHaveBeenCalledWith(OLA);
    expect(text()).toContain("Ola Nowak");
    expect(text()).toContain("Voice not remembered");
    expect(button("Remember voice…")).toBeTruthy();
  });

  test("deleting a person removes their row", async () => {
    const h = await render([ola({ consentedAt: 1, samples: 3 })]);
    await click(button("Delete…"));
    await click(button("Delete"));
    expect(h.deletePerson).toHaveBeenCalledWith(OLA);
    expect(document.querySelectorAll("li")).toHaveLength(0);
    expect(text()).toContain("No one yet");
  });

  test("a change that fails says so and keeps showing what was saved", async () => {
    const h = await render([ola({ consentedAt: 1, samples: 3 })]);
    h.forgetPersonVoice.mockRejectedValueOnce(new Error("disk full"));
    await click(button("Forget voice…"));
    await click(button("Forget voice"));
    expect(document.querySelector("[role=alert]")).not.toBeNull();
    expect(text()).toContain("Voice remembered, 3 voiceprints");
  });

  test("while Recognize voices is off, says voices wait for it and links to Meeting settings", async () => {
    const h = await render([ola(null)], { recognizeVoices: false });
    expect(text()).toContain("Recognize voices is off");
    await click(button("Meeting settings…"));
    expect(h.onOpenMeetingSettings).toHaveBeenCalled();
    expect(button("Remember voice…")).toBeTruthy();
  });

  test("while Recognize voices is on, says nothing about it", async () => {
    await render([ola(null)]);
    expect(text()).not.toContain("Recognize voices is off");
  });
});
