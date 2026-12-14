// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, test, vi, type Mock } from "vite-plus/test";

import { DEFAULT_SETTINGS, type HubApi, type KnownPerson, type Snapshot } from "../shared/api.ts";
import {
  DEFAULT_MEETINGS_SETTINGS,
  type Attendee,
  type Folder,
  type FolderId,
  type Meeting,
  type MeetingId,
  type MeetingPartial,
  type MeetingTranscriptChange,
  type OpenMeetingRequest,
  type PersonId,
  type Speaker,
  type SpeakerId,
  type SpeakerName,
  type StructuredSummary,
  type TranscriptEntry,
} from "../shared/meetings.ts";
import { LocaleScope } from "./locale.tsx";
import { Meetings } from "./Meetings.tsx";
import { fakeMeetingsMain } from "./testing/meetingsFake.ts";
import { fixtureText } from "../shared/testing/ui-text.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.replaceChildren();
});

const MINUTE = 60_000;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as MeetingId;
const hoursAgo = (hours: number) => Date.now() - hours * 3_600_000;

function meeting(
  n: number,
  title: string,
  startedAt: number,
  patch: Partial<Meeting> = {},
): Meeting {
  return {
    id: id(n),
    title: title,
    createdAt: startedAt,
    spans: [{ startedAt, endedAt: startedAt + 30 * MINUTE }],
    status: { kind: "ready" },
    folderIds: [],
    notes: "",
    summary: { kind: "none" },
    speakers: [],
    attendees: null,
    finalPassFailed: null,
    audio: { kind: "present" },
    transcriptRevision: 0,
    ...patch,
  };
}

const summary = (markdown: string) => ({
  kind: "ready" as const,
  summary: { markdown, coversUntilMs: 30 * MINUTE },
});

const PRIYA = "s1" as SpeakerId;
const TOM = "s2" as SpeakerId;
const syncSpeakers: Speaker[] = [
  {
    id: PRIYA,
    label: "Speaker 1",
    naming: { kind: "confirmed", name: "Priya Shah", personId: null },
  },
  { id: TOM, label: "Speaker 2", naming: { kind: "unnamed" } },
];
const syncSummary =
  "{{speaker:s1}} agreed to ship the export fix.\n\n### Decisions\n- Ship on Thursday\n\n### Next Steps\n- **{{speaker:s2}}**\n  - Draft the launch email";

const transcript: TranscriptEntry[] = [
  {
    kind: "segment",
    id: "a",
    startMs: 0,
    endMs: 1,
    text: "Morning all",
    source: "mic",
  },
  { kind: "marker", marker: "dictated", atMs: 2000 },
  {
    kind: "segment",
    id: "b",
    startMs: 3000,
    endMs: 4000,
    text: "The export bug is fixed",
    source: "system",
    speakerId: PRIYA,
  },
  {
    kind: "segment",
    id: "c",
    startMs: 5000,
    endMs: 6000,
    text: "I will draft the email",
    source: "system",
    speakerId: TOM,
  },
];

const setUp: Snapshot = {
  microphones: { kind: "loading" },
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
    calendar: "notDetermined",
  },
  speakerModel: "ready",
  loginItem: "off",
  models: {
    asr: { state: "ready" },
    cleanup: { state: "ready" },
    transform: { state: "installed" },
  },
  settings: DEFAULT_SETTINGS,
  systemLanguages: [],
  account: { kind: "signedOut" },
  access: "open",
  signInGate: false,
  meetingNotices: [],
  restartNotice: null,
};

type Spied<T> = {
  [K in keyof T]: T[K] extends (...args: never[]) => unknown ? Mock<T[K]> : T[K];
};

const spied = <T extends object>(api: T) =>
  Object.fromEntries(
    Object.entries(api).map(([name, command]) => [name, vi.fn(command)]),
  ) as Spied<T>;

function fakeMain(meetings: Meeting[], folders: Folder[] = []) {
  const main = fakeMeetingsMain({
    state: { meetings, folders, settings: DEFAULT_MEETINGS_SETTINGS },
    transcripts: { [id(1)]: transcript },
  });
  const naming =
    (change: (naming: SpeakerName) => SpeakerName) =>
    async (meetingId: MeetingId, speakerId: SpeakerId) => {
      const detail = await main.api.getMeeting(meetingId);
      if (!detail) return;
      const speakers = detail.meeting.speakers.map((speaker) =>
        speaker.id === speakerId ? { ...speaker, naming: change(speaker.naming) } : speaker,
      );
      main.publish({ ...detail.meeting, speakers });
    };
  const api = {
    ...spied(main.api),
    confirmSpeaker: vi.fn(
      naming((name) =>
        name.kind === "suggested" || name.kind === "auto"
          ? { kind: "confirmed", name: name.name, personId: name.personId }
          : name,
      ),
    ),
    rejectSpeakerSuggestion: vi.fn(
      naming((name) =>
        name.kind === "suggested" || name.kind === "auto" ? { kind: "unnamed" } : name,
      ),
    ),
    requestPermission: vi.fn(async () => {}),
    downloadSpeakerModel: vi.fn(async () => {}),
    watchMeetingPermissions: vi.fn(async () => {}),
    installModel: vi.fn(async () => {}),
  };
  (window as { voice?: HubApi }).voice = {
    getSnapshot: () => Promise.reject(new Error("not needed")),
    ...api,
  } as Partial<HubApi> as HubApi;
  return {
    ...api,
    publish: main.publish,
    async push(event: MeetingTranscriptChange | MeetingPartial) {
      await act(async () => main.push(event));
    },
  };
}

const lineClass = (said: string) =>
  [...document.querySelectorAll("li p")].find((p) => p.textContent === said)?.className;

function Page({
  snapshot,
  sidebar,
  request = null,
}: {
  snapshot: Snapshot;
  sidebar: HTMLElement | null;
  request?: OpenMeetingRequest | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Meetings
      snapshot={snapshot}
      settings={{ open, setOpen }}
      sidebar={sidebar}
      request={request}
      onOpenPeople={() => {}}
    />
  );
}

async function render(
  snapshot: Snapshot = setUp,
  sidebar: HTMLElement | null = null,
  locale?: string,
) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <LocaleScope locale={locale}>
        <Page snapshot={snapshot} sidebar={sidebar} />
      </LocaleScope>,
    ),
  );
  await settle();
}

async function openSearch() {
  const field = document.querySelector<HTMLInputElement>("input[aria-label='Search meetings']")!;
  await act(async () => field.focus());
  return field;
}

const settle = () => act(async () => {});
const text = () => document.body.textContent ?? "";
const waitForText = (needle: string) =>
  vi.waitFor(
    async () => {
      await settle();
      expect(text()).toContain(needle);
    },
    { timeout: 2000 },
  );

function byText(needle: string, selector = "button, [role=tab], [role=radio]"): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>(selector)].find(
    (element) => element.textContent?.trim() === needle,
  );
  if (!found) throw new Error(`no ${selector} reads “${needle}”`);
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

async function type(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = Object.getPrototypeOf(element) as object;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function press(field: HTMLInputElement, key: string) {
  await act(async () => {
    field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

const alertText = () => document.querySelector("[role=alert]")?.textContent;
const thoughts = () => document.querySelector<HTMLTextAreaElement>("textarea")!;

const overviewTitle = () =>
  document.querySelector("aside[aria-label='Meeting overview'] h2")?.textContent;

const sample = () => [
  meeting(1, "Weekly product sync", hoursAgo(0), {
    summary: summary(syncSummary),
    speakers: syncSpeakers,
  }),
  meeting(2, "Planowanie sprintu", hoursAgo(26)),
  meeting(3, "Morning standup", hoursAgo(27)),
];

describe("Past notes", () => {
  test("groups meetings under their day", async () => {
    fakeMain(sample());
    await render();
    const days = [...document.querySelectorAll("section[aria-label]")].map((section) => ({
      day: section.querySelector("h2")?.textContent,
      titles: [...section.querySelectorAll("li > div > button")].map((b) => b.textContent),
    }));
    expect(days[0]).toEqual({ day: "Today", titles: ["Weekly product sync"] });
    expect(days.flatMap(({ titles }) => titles)).toEqual([
      "Weekly product sync",
      "Planowanie sprintu",
      "Morning standup",
    ]);
    expect(days.length).toBeGreaterThan(1);
  });

  test("the panel shows the overview with speaker names highlighted", async () => {
    fakeMain(sample());
    await render();
    const panel = document.querySelector("aside[aria-label='Meeting overview']")!;
    expect(panel.querySelector("h2")?.textContent).toBe("Weekly product sync");
    await waitForText("Overview");
    await vi.waitFor(async () => {
      await settle();
      expect(panel.querySelector("mark")?.textContent).toBe("Priya Shah");
    });
    expect(panel.textContent).toContain("agreed to ship the export fix.");
    expect(panel.textContent).not.toContain("Decisions");
  });

  test("the overview shows a rename at once, from the same summary", async () => {
    const main = fakeMain(sample());
    await render();
    const panel = document.querySelector("aside[aria-label='Meeting overview']")!;
    await waitForText("Overview");

    await act(() => main.renameMeetingSpeaker(id(1), PRIYA, "Priya S."));

    await vi.waitFor(() => expect(panel.querySelector("mark")?.textContent).toBe("Priya S."));
    expect(panel.textContent).not.toContain("{{speaker:");
  });

  test("search shows where each meeting matched, and says when nothing does", async () => {
    const main = fakeMain(sample());
    await render();
    const search = await openSearch();
    await type(search, "export bug");
    await waitForText("Transcript: You: Morning all Priya Shah: The export bug is fixed");
    expect(document.querySelector("li mark")?.textContent).toBe("export bug");
    expect(main.searchMeetings).toHaveBeenLastCalledWith("export bug");
    expect(document.querySelectorAll("li").length).toBe(1);
    await type(search, "zzz");
    await waitForText("No meetings match “zzz”.");
  });

  test("meetings that cannot be read say so and can be read again", async () => {
    const main = fakeMain(sample());
    main.getMeetings.mockRejectedValueOnce(new Error("io"));
    await render();
    await waitForText("Could not load your meetings.");
    await click(byText("Try again"));
    await waitForText("Weekly product sync");
    expect(text()).not.toContain("Could not load your meetings.");
  });

  test("a new search does not say nothing matches before main answers", async () => {
    const main = fakeMain(sample());
    await render();
    const search = await openSearch();
    await type(search, "zzzz");
    await waitForText("No meetings match “zzzz”.");
    await press(search, "Escape");
    let answer!: () => void;
    const searchMeetings = main.searchMeetings.getMockImplementation()!;
    main.searchMeetings.mockImplementationOnce(async (query) => {
      await new Promise<void>((resolve) => {
        answer = resolve;
      });
      return searchMeetings(query);
    });
    await type(await openSearch(), "sync");
    await vi.waitFor(() => expect(main.searchMeetings).toHaveBeenLastCalledWith("sync"));
    expect(text()).not.toContain("No meetings match");
    expect(text()).toContain("Planowanie sprintu");
    await act(async () => answer());
    await vi.waitFor(() => expect(text()).not.toContain("Planowanie sprintu"));
  });

  test("typing over a search that matched nothing names the new search", async () => {
    const main = fakeMain(sample());
    await render();
    const search = await openSearch();
    await type(search, "zzzz");
    await waitForText("No meetings match “zzzz”.");
    let answer!: () => void;
    const searchMeetings = main.searchMeetings.getMockImplementation()!;
    main.searchMeetings.mockImplementationOnce(async (query) => {
      await new Promise<void>((resolve) => {
        answer = resolve;
      });
      return searchMeetings(query);
    });
    await type(search, "sync");
    await vi.waitFor(() => expect(main.searchMeetings).toHaveBeenLastCalledWith("sync"));
    expect(text()).toContain("No meetings match “sync”.");
    expect(text()).not.toContain("zzzz");
    await act(async () => answer());
    await vi.waitFor(() => expect(text()).not.toContain("No meetings match"));
    expect(text()).toContain("Weekly product sync");
  });

  test("a search main cannot answer says so", async () => {
    const main = fakeMain(sample());
    main.searchMeetings.mockRejectedValueOnce(new Error("io"));
    await render();
    await type(await openSearch(), "export bug");
    await waitForText("Could not search your meetings.");
  });

  test("the panel follows the search results", async () => {
    fakeMain(sample());
    await render();
    const row = [...document.querySelectorAll("li")].find((li) =>
      li.textContent?.includes("Planowanie sprintu"),
    )!;
    await act(async () => row.dispatchEvent(new PointerEvent("pointerover", { bubbles: true })));
    expect(overviewTitle()).toBe("Planowanie sprintu");
    await type(await openSearch(), "export bug");
    await waitForText("Transcript: You: Morning all");
    expect(overviewTitle()).toBe("Weekly product sync");
  });

  test("while the meetings are read the page shows placeholder rows, not meetings", async () => {
    const main = fakeMain(sample());
    main.getMeetings.mockImplementationOnce(() => new Promise(() => {}));
    await render();
    expect(document.querySelector("h1")?.textContent).toBe("Meetings");
    expect(document.querySelector("[aria-busy=true]")).not.toBeNull();
    expect(document.querySelectorAll("section[aria-label] li")).toHaveLength(0);
    expect(text()).not.toContain("Weekly product sync");
  });

  test("a row shows its length and folders, the first two by name", async () => {
    const folders = ["Product", "Roadmap", "Hiring"].map((name, n): Folder => ({
      id: `00000000-0000-4000-9000-00000000000${n}` as FolderId,
      name,
      createdAt: 0,
      kind: "manual",
    }));
    const [sync, ...rest] = sample();
    fakeMain([{ ...sync!, folderIds: folders.map((folder) => folder.id) }, ...rest], folders);
    await render();
    const row = [...document.querySelectorAll("li")].find((li) =>
      li.textContent?.includes("Weekly product sync"),
    )!;
    expect(row.textContent).toContain("30 min");
    expect(row.textContent).toContain("ProductRoadmap+1");
    expect(row.textContent).not.toContain("Hiring");
  });

  test("without meetings it says how to start, with no calendar talk", async () => {
    fakeMain([]);
    await render();
    expect(text()).toContain("No meetings yet");
    expect(text().toLowerCase()).not.toContain("calendar");
    expect(document.querySelector("aside")).toBeNull();
  });

  test("Start meeting starts one, and a refused start says why", async () => {
    const main = fakeMain([]);
    await render();
    await click(document.querySelector<HTMLElement>('[data-help="meetings.start"]')!);
    expect(main.startMeeting).toHaveBeenCalledOnce();
    await waitForText("Recording ·");
    main.startMeeting.mockResolvedValueOnce({
      kind: "refused",
      message: fixtureText("Recording did not start."),
    });
    await click(byText("Stop"));
    await click(document.querySelector<HTMLElement>('[data-help="meetings.start"]')!);
    await waitForText("Recording did not start.");
  });
});

describe("meeting notices", () => {
  test("show on the page with their meeting, open it, and dismiss through main", async () => {
    fakeMain(sample());
    const dismissMeetingNotice = vi.fn(async () => {});
    window.voice = { ...window.voice, dismissMeetingNotice } as HubApi;
    await render({
      ...setUp,
      meetingNotices: [
        {
          key: 2,
          id: id(1),
          text: "The summary could not be written.",
          actions: [],
          dismissable: true,
        },
        { key: 1, id: id(9), text: "Recording did not start.", actions: [], dismissable: true },
      ],
    });
    const notices = [...document.querySelectorAll("[role=status]")].map((p) => p.textContent);
    expect(notices).toEqual([
      "Weekly product sync The summary could not be written.",
      "Recording did not start.",
    ]);
    await click(byText("Dismiss"));
    expect(dismissMeetingNotice).toHaveBeenCalledWith(2);
    await click(byText("Open"));
    await waitForText("All meetings");
    expect(text()).toContain("The summary could not be written.");
    expect(text()).not.toContain("Recording did not start.");
  });
});

describe("a failed final pass", () => {
  test("offers to try again or delete the kept audio, and cannot be dismissed", async () => {
    fakeMain(sample());
    const retryMeetingTranscript = vi.fn(
      async (meetingId: MeetingId) => ({ kind: "ok", id: meetingId }) as const,
    );
    const deleteMeetingAudio = vi.fn(
      async () =>
        ({ kind: "refused", message: fixtureText("There is no kept audio to delete.") }) as const,
    );
    window.voice = { ...window.voice, retryMeetingTranscript, deleteMeetingAudio } as HubApi;
    await render({
      ...setUp,
      meetingNotices: [
        {
          key: 3,
          id: id(1),
          text: "The final transcript could not be made.",
          actions: ["retryFinalPass", "deleteAudio"],
          dismissable: false,
        },
      ],
    });
    expect(text()).not.toContain("Dismiss");
    await click(byText("Try again"));
    expect(retryMeetingTranscript).toHaveBeenCalledWith(id(1));
    await click(byText("Delete audio"));
    expect(deleteMeetingAudio).toHaveBeenCalledWith(id(1));
    await waitForText("There is no kept audio to delete.");
  });
});

describe("a ready summary", () => {
  test("offers Regenerate, which asks main for a new summary", async () => {
    const main = fakeMain(sample());
    await render();
    await click(byText("Weekly product sync"));
    await waitForText("Regenerate");
    await click(byText("Regenerate"));
    expect(main.generateMeetingSummary).toHaveBeenCalledWith(id(1));
    await waitForText("Writing the summary…");
  });

  test("main's request opens its meeting on the Summary tab, even over another tab", async () => {
    fakeMain(sample());
    await render();
    await click(byText("Weekly product sync"));
    await waitForText("All meetings");
    await click(byText("Transcript"));
    const request: OpenMeetingRequest = { id: id(1), tab: "summary" };
    await act(async () => root!.render(<Page snapshot={setUp} sidebar={null} request={request} />));
    await waitForText("Next Steps");
    const selected = document.querySelector("[role=tab][aria-selected=true]");
    expect(selected?.textContent).toBe("Summary");
  });
});

const headings = (selector: string) =>
  [...document.querySelectorAll(selector)].map((heading) => heading.textContent);

const timeOf = (said: string) =>
  [...document.querySelectorAll("li")]
    .find((item) => item.textContent?.includes(said))!
    .querySelector("button")!;

// The rows `scrollIntoView` was called on, as the page scrolls to them.
function spyOnScrolls() {
  const scrolled: Element[] = [];
  const spy = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
    this: Element,
  ) {
    scrolled.push(this);
  });
  return { scrolled, [Symbol.dispose]: () => spy.mockRestore() };
}

describe("a structured summary", () => {
  const structured: StructuredSummary = {
    version: 2,
    tldr: "{{speaker:s1}} fixed the export bug.",
    decisions: [{ text: "Ship the fix on Thursday.", startMs: 3000 }],
    actionItems: [
      { owner: null, task: "Book the demo room.", due: null, startMs: 3000 },
      {
        owner: TOM,
        task: "Draft the launch email.",
        due: "before {{speaker:s1}} is back",
        startMs: 5000,
      },
    ],
    openQuestions: [{ text: "Who tells support?", startMs: 5500 }],
    topics: [{ title: "Export fix", startMs: 0 }],
    partial: true,
    coversUntilMs: 30 * MINUTE,
  };

  async function openStructured(locale?: string) {
    fakeMain([
      meeting(1, "Weekly product sync", hoursAgo(0), {
        summary: { kind: "ready", summary: structured },
        speakers: syncSpeakers,
      }),
    ]);
    await render(setUp, null, locale);
    await click(byText("Weekly product sync"));
    await waitForText(structured.decisions[0]!.text);
  }

  test("shows its sections under headings in the UI language, tasks under their owner", async () => {
    await openStructured("pl");
    expect(headings("h3")).toEqual(["Decyzje", "Zadania", "Otwarte pytania", "Tematy"]);
    expect(headings("h4")).toEqual(["Mówca 2", "Nieprzypisane"]);
    expect(text()).toContain("Draft the launch email. — before Priya Shah is back");
    expect(text()).toContain("Części spotkania nie udało się podsumować.");
    expect(
      document.querySelector("button[aria-label='Pokaż 00:05 w transkrypcji']")?.textContent,
    ).toBe("00:05");
  });

  test("a decision's time opens the transcript at the line it was said, every time", async () => {
    using spy = spyOnScrolls();
    await openStructured();
    expect(timeOf("Ship the fix").getAttribute("aria-label")).toBe("Show 00:03 in the transcript");
    await click(timeOf("Ship the fix"));
    expect(document.querySelector("[role=tab][aria-selected=true]")?.textContent).toBe(
      "Transcript",
    );
    await vi.waitFor(() => expect(spy.scrolled).toHaveLength(1));
    expect(spy.scrolled[0]!.textContent).toContain("The export bug is fixed");
    await click(byText("Summary"));
    await click(timeOf("Ship the fix"));
    await vi.waitFor(() => expect(spy.scrolled).toHaveLength(2));
    expect(spy.scrolled[1]!.textContent).toContain("The export bug is fixed");
  });

  test("a question's time between two lines opens the line said before it", async () => {
    using spy = spyOnScrolls();
    await openStructured();
    await click(timeOf("Who tells support?"));
    await vi.waitFor(() => expect(spy.scrolled).toHaveLength(1));
    expect(spy.scrolled[0]!.textContent).toContain("I will draft the email");
  });
});

async function openMeeting(status: Meeting["status"]) {
  fakeMain([meeting(1, "Weekly product sync", hoursAgo(0), { status })]);
  const commands = {
    resumeMeeting: vi.fn(async (meetingId: MeetingId) => ({ kind: "ok", id: meetingId }) as const),
    keepMeeting: vi.fn(async (meetingId: MeetingId) => ({ kind: "ok", id: meetingId }) as const),
    discardMeeting: vi.fn(async (meetingId: MeetingId) => ({ kind: "ok", id: meetingId }) as const),
    pauseMeeting: vi.fn(
      async () =>
        ({ kind: "refused", message: fixtureText("The meeting is not recording.") }) as const,
    ),
    stopMeeting: vi.fn(async (meetingId: MeetingId) => ({ kind: "ok", id: meetingId }) as const),
  };
  window.voice = { ...window.voice, ...commands } as HubApi;
  await render();
  await click(byText("Weekly product sync"));
  await waitForText("All meetings");
  return commands;
}

async function openMoreActions() {
  await click(document.querySelector("button[aria-label='More actions']")!);
  return [...document.querySelectorAll("[role=menuitem]")].map((item) => item.textContent);
}

describe("a meeting's recording controls", () => {
  test("a finished meeting resumes into itself, and can be deleted", async () => {
    const commands = await openMeeting({ kind: "ready" });
    await click(byText("Resume"));
    expect(commands.resumeMeeting).toHaveBeenCalledWith(id(1));
    expect(await openMoreActions()).toEqual([
      "Copy as Markdown",
      "Export .md",
      "Move to folder",
      "Delete meeting",
    ]);
  });

  test("a meeting asking whether it started by mistake is kept or discarded from the page", async () => {
    const commands = await openMeeting({ kind: "confirmingShort" });
    expect(text()).toContain("Started by mistake?");
    await click(byText("Keep"));
    expect(commands.keepMeeting).toHaveBeenCalledWith(id(1));
    await click(byText("Discard"));
    expect(commands.discardMeeting).toHaveBeenCalledWith(id(1));
  });

  test("a live meeting pauses and stops from the page, shows why a command did nothing, and cannot be deleted", async () => {
    const commands = await openMeeting({ kind: "recording", since: hoursAgo(0) });
    expect(await openMoreActions()).not.toContain("Delete meeting");
    await click(byText("Pause"));
    await waitForText("The meeting is not recording.");
    await click(byText("Stop"));
    expect(commands.stopMeeting).toHaveBeenCalledWith(id(1));
  });

  test("a summary in progress shows its step", async () => {
    await openMeeting({ kind: "summarizing", progress: { step: 2, total: 3 } });
    expect(text()).toContain("Writing the summary… Step 2 of 3.");
  });
});

async function openSync() {
  const main = fakeMain(sample());
  await render();
  await click(byText("Weekly product sync"));
  await waitForText("All meetings");
  return main;
}

describe("a meeting", () => {
  test("shows its summary, thoughts and transcript tabs", async () => {
    await openSync();
    expect(
      document.querySelector<HTMLInputElement>("input[aria-label='Meeting title']")?.value,
    ).toBe("Weekly product sync");
    await waitForText("Next Steps");
    await vi.waitFor(async () => {
      await settle();
      expect(document.querySelector("mark")?.textContent).toBe("Priya Shah");
    });
    await click(byText("Transcript"));
    await waitForText("Dictated at 00:02");
    expect(text()).toContain("You");
    expect(text()).toContain("The export bug is fixed");
    await click(byText("My thoughts"));
    expect(document.querySelector("textarea[aria-label='My thoughts']")).not.toBeNull();
  });

  test("renaming a speaker shows the name in the transcript and the summary", async () => {
    const main = await openSync();
    await waitForText("Speaker 2");
    await click(byText("Transcript"));
    await waitForText("I will draft the email");
    const field = await openRename("Speaker 2", "Speaker 2");
    await type(field, "Tom Becker");
    await press(field, "Enter");
    expect(main.renameMeetingSpeaker).toHaveBeenCalledWith(id(1), TOM, "Tom Becker");
    await vi.waitFor(() => expect(nameField("Speaker 2")).toBeNull());
    expect(speakerChip("Speaker 2").textContent).toBe("Tom Becker");
    expect(text()).not.toContain("Speaker 2I will draft");
    await click(byText("Summary"));
    await vi.waitFor(async () => {
      await settle();
      expect(marks()).toEqual(["Priya Shah", "Tom Becker"]);
    });
  });

  test("Escape puts back the title and closes a speaker's name without saving them", async () => {
    const main = await openSync();
    const title = document.querySelector<HTMLInputElement>("input[aria-label='Meeting title']")!;
    await act(async () => title.focus());
    await type(title, "Temp title");
    await press(title, "Escape");
    expect(title.value).toBe("Weekly product sync");
    expect(main.renameMeeting).not.toHaveBeenCalled();

    const name = await openRename("Priya Shah", "Speaker 1");
    expect(name.value).toBe("Priya Shah");
    await type(name, "Wrong");
    await press(name, "Escape");
    await vi.waitFor(() => expect(nameField("Speaker 1")).toBeNull());
    expect(main.renameMeetingSpeaker).not.toHaveBeenCalled();
    expect((await openRename("Priya Shah", "Speaker 1")).value).toBe("Priya Shah");
  });

  test("a title main writes while the user types it does not replace the draft", async () => {
    const main = await openSync();
    const title = document.querySelector<HTMLInputElement>("input[aria-label='Meeting title']")!;
    await act(async () => title.focus());
    await type(title, "Q4 pricing");
    const [synced] = sample();
    await act(async () => main.publish({ ...synced!, title: "Generated" }));
    expect(title.value).toBe("Q4 pricing");
    await press(title, "Enter");
    expect(main.renameMeeting).toHaveBeenCalledWith(id(1), "Q4 pricing");
  });

  test("a failed rename keeps the typed title, which Enter saves again without the old title showing", async () => {
    const main = await openSync();
    const title = document.querySelector<HTMLInputElement>("input[aria-label='Meeting title']")!;
    main.renameMeeting.mockRejectedValueOnce(new Error("io"));
    await act(async () => title.focus());
    await type(title, "Roadmap review");
    await press(title, "Enter");
    await vi.waitFor(() => expect(alertText()).toBe("io"));
    expect(title.value).toBe("Roadmap review");

    let land!: () => void;
    main.renameMeeting.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          land = resolve;
        }),
    );
    await act(async () => title.focus());
    await press(title, "Enter");
    expect(main.renameMeeting).toHaveBeenLastCalledWith(id(1), "Roadmap review");
    expect(title.value).toBe("Roadmap review");
    const [synced] = sample();
    await act(async () => {
      main.publish({ ...synced!, title: "Roadmap review" });
      land();
    });
    expect(title.value).toBe("Roadmap review");
    expect(alertText()).toBeUndefined();
  });

  test("while it records, saved lines append and unconfirmed text shows in gray until replaced", async () => {
    const recording = meeting(4, "Live sync", hoursAgo(0), {
      spans: [],
      status: { kind: "recording", since: Date.now() },
    });
    const main = fakeMain([recording]);
    await render();
    await click(byText("Live sync"));
    await click(byText("Transcript"));
    await waitForText("No transcript yet.");
    await main.push({ id: id(4), source: "system", text: "so the export" });
    await waitForText("so the export");
    expect(text()).toContain("Others");
    await main.push({
      id: id(4),
      entries: [
        {
          kind: "segment",
          id: "x",
          startMs: 0,
          endMs: 1000,
          text: "So the export works.",
          source: "system",
          speakerId: null,
        },
      ],
      revision: 1,
    });
    await main.push({ id: id(4), source: "system", text: "" });
    await waitForText("So the export works.");
    expect(text()).not.toContain("so the export");
    await main.push({ id: id(4), source: "mic", text: "and the import" });
    await waitForText("and the import");
    expect(lineClass("and the import")).not.toBe(lineClass("So the export works."));
  });

  test("a line saved while the meeting is read again still shows, without reopening", async () => {
    const live = meeting(4, "Live sync", hoursAgo(0), {
      spans: [],
      status: { kind: "recording", since: Date.now() },
    });
    const main = fakeMain([live]);
    await render();
    await click(byText("Live sync"));
    await click(byText("Transcript"));
    await waitForText("No transcript yet.");
    const answers: (() => void)[] = [];
    const read = window.voice as HubApi;
    const getMeeting = read.getMeeting;
    read.getMeeting = (meetingId) =>
      getMeeting(meetingId).then(
        (detail) => new Promise((resolve) => answers.push(() => resolve(detail))),
      );
    await act(async () => main.publish({ ...live, transcriptRevision: 1 }));
    await main.push({
      id: id(4),
      entries: [
        {
          kind: "segment",
          id: "y",
          startMs: 0,
          endMs: 1000,
          text: "Pushed during the read.",
          source: "mic",
        },
      ],
      revision: 2,
    });
    await act(async () => answers.forEach((answer) => answer()));
    await waitForText("Pushed during the read.");
  });

  test("a transcript that cannot be read says so and can be read again", async () => {
    const main = await openSync();
    main.getMeeting.mockRejectedValueOnce(new Error("io"));
    await click(byText("Transcript"));
    await waitForText("Could not load the transcript.");
    await click(byText("Try again"));
    await waitForText("The export bug is fixed");
    expect(text()).not.toContain("Could not load the transcript.");
  });

  test("only a rewrite of the transcript reads it again, not an edit, a status or a pushed line", async () => {
    const main = await openSync();
    await click(byText("Transcript"));
    await waitForText("I will draft the email");
    main.getMeeting.mockClear();
    const [synced] = sample();
    await act(async () => main.publish({ ...synced!, notes: "edited in the notepad" }));
    await act(async () => main.renameMeetingSpeaker(id(1), TOM, "Tom Becker"));
    await waitForText("Tom Becker");
    const line = { kind: "marker", marker: "dictated", atMs: 0 } as const;
    await main.push({ id: id(1), entries: [line], revision: 1 });
    await act(async () =>
      main.publish({
        ...synced!,
        status: { kind: "summarizing", progress: null },
        transcriptRevision: 1,
      }),
    );
    expect(main.getMeeting).not.toHaveBeenCalled();
    await act(async () => main.publish({ ...synced!, transcriptRevision: 2 }));
    expect(main.getMeeting).toHaveBeenCalledOnce();
  });

  test("saves thoughts once typing pauses, and again on leaving", async () => {
    const main = await openSync();
    await click(byText("My thoughts"));
    const area = document.querySelector<HTMLTextAreaElement>("textarea")!;
    await type(area, "Ask Tom");
    await type(area, "Ask Tom about drivers");
    await vi.waitFor(
      async () => {
        await settle();
        expect(main.updateMeetingNotes).toHaveBeenCalledOnce();
      },
      { timeout: 2000 },
    );
    expect(main.updateMeetingNotes).toHaveBeenCalledWith(id(1), "Ask Tom about drivers");
    await type(area, "Ask Tom about drivers today");
    await click(byText("All meetings"));
    expect(main.updateMeetingNotes).toHaveBeenLastCalledWith(id(1), "Ask Tom about drivers today");
  });

  test("a failed save keeps the thoughts across tabs and leaving the meeting, until one lands", async () => {
    const main = await openSync();
    const reopenThoughts = async () => {
      await click(byText("All meetings"));
      await click(byText("Weekly product sync"));
      await click(byText("My thoughts"));
    };
    main.updateMeetingNotes.mockRejectedValue(new Error("disk full"));
    await click(byText("My thoughts"));
    await type(thoughts(), "Ask about pricing");
    await waitForText("disk fullTry again");

    await click(byText("Transcript"));
    await click(byText("My thoughts"));
    expect(thoughts().value).toBe("Ask about pricing");
    await waitForText("disk fullTry again");

    await reopenThoughts();
    expect(thoughts().value).toBe("Ask about pricing");
    await waitForText("disk fullTry again");

    main.updateMeetingNotes.mockReset();
    await click(byText("Try again"));
    expect(main.updateMeetingNotes).toHaveBeenCalledWith(id(1), "Ask about pricing");
    await vi.waitFor(() => expect(text()).not.toContain("Try again"));

    const [synced] = sample();
    await act(async () => main.publish({ ...synced!, notes: "Edited in the notepad" }));
    expect(thoughts().value).toBe("Edited in the notepad");
    await reopenThoughts();
    expect(thoughts().value).toBe("Edited in the notepad");
    expect(main.updateMeetingNotes).toHaveBeenCalledOnce();
  });

  test("failed thoughts the user only looks at again are not sent over newer notes", async () => {
    const main = await openSync();
    main.updateMeetingNotes.mockRejectedValue(new Error("disk full"));
    await click(byText("My thoughts"));
    await type(thoughts(), "Ask about pricing");
    await waitForText("disk fullTry again");
    await click(byText("All meetings"));
    await vi.waitFor(() => expect(main.updateMeetingNotes).toHaveBeenCalledTimes(2));

    main.updateMeetingNotes.mockReset();
    const [synced] = sample();
    await act(async () => main.publish({ ...synced!, notes: "Written in the notepad" }));
    await click(byText("Weekly product sync"));
    await click(byText("My thoughts"));
    expect(thoughts().value).toBe("Ask about pricing");
    await waitForText("disk fullTry again");
    await click(byText("All meetings"));
    expect(main.updateMeetingNotes).not.toHaveBeenCalled();

    await click(byText("Weekly product sync"));
    await click(byText("My thoughts"));
    await click(byText("Try again"));
    expect(main.updateMeetingNotes).toHaveBeenCalledExactlyOnceWith(id(1), "Ask about pricing");
    await vi.waitFor(() => expect(text()).not.toContain("Try again"));
  });

  test("a live meeting's page offers the same controls and words as the notepad", async () => {
    const recording = meeting(4, "Live sync", hoursAgo(0), {
      spans: [],
      status: { kind: "recording", since: Date.now() },
    });
    const main = fakeMain([recording]);
    await render();
    await click(byText("Live sync"));
    await waitForText("All meetings");
    await click(document.querySelector("[aria-label='Pause']")!);
    expect(main.pauseMeeting).toHaveBeenCalledWith(id(4));
    await act(async () => main.publish({ ...recording, status: { kind: "finishing" } }));
    expect(text()).toContain("Wrapping up…");
    expect(document.querySelector("[aria-label='Stop']")).toBeNull();
  });

  test("a short meeting's overview and page say the same about its missing summary", async () => {
    const at = hoursAgo(1);
    fakeMain([
      meeting(7, "Quick check", at, { spans: [{ startedAt: at, endedAt: at + 3 * MINUTE }] }),
    ]);
    await render();
    const row = [...document.querySelectorAll("li")].find((li) =>
      li.textContent?.includes("Quick check"),
    )!;
    await act(async () => row.dispatchEvent(new PointerEvent("pointerover", { bubbles: true })));
    const short = "Short meetings get a summary only when you ask for one.";
    expect(document.querySelector("aside")?.textContent).toContain(short);
    await click(byText("Quick check"));
    await waitForText("All meetings");
    expect(text()).toContain(short);
  });

  test("asks before deleting, then returns to the list", async () => {
    const main = await openSync();
    await openMoreActions();
    await click(byText("Delete meeting", "[role=menuitem]"));
    await waitForText("Delete “Weekly product sync”?");
    expect(main.deleteMeeting).not.toHaveBeenCalled();
    await click(byText("Delete"));
    expect(main.deleteMeeting).toHaveBeenCalledWith(id(1));
    await waitForText("Past notes");
    expect(text()).not.toContain("Weekly product sync");
  });

  test("More actions copies the meeting and moves it into a folder", async () => {
    const product: Folder = {
      id: "00000000-0000-4000-8000-00000000f001" as FolderId,
      name: "Product",
      createdAt: 0,
      kind: "manual",
    };
    const main = fakeMain(sample(), [product]);
    await render();
    await click(byText("Weekly product sync"));
    await waitForText("All meetings");
    await openMoreActions();
    await click(byText("Copy as Markdown", "[role=menuitem]"));
    expect(main.copyMeetingMarkdown).toHaveBeenCalledWith(id(1));
    await waitForText("Copied as Markdown");

    await openMoreActions();
    await click(byText("Move to folder", "[role=menuitem]"));
    await waitForText("New folder…");
    await click(byText("Product", "[role=menuitemcheckbox]"));
    expect(main.setMeetingInFolder).toHaveBeenCalledWith(id(1), product.id, true);
  });

  test("the transcript shows placeholder lines while it is read", async () => {
    const main = await openSync();
    main.getMeeting.mockImplementationOnce(() => new Promise(() => {}));
    await click(byText("Transcript"));
    expect(document.querySelector("[role=tabpanel] [aria-busy=true]")).not.toBeNull();
    expect(document.querySelector("ol[aria-label=Transcript]")).toBeNull();
    expect(text()).not.toContain("No transcript yet.");
  });

  test("a short meeting offers Generate summary, which asks main for it", async () => {
    const main = fakeMain(sample());
    await render();
    await click(byText("Morning standup"));
    await waitForText("Generate summary");
    await click(byText("Generate summary"));
    expect(main.generateMeetingSummary).toHaveBeenCalledWith(id(3));
    await waitForText("Writing the summary…");
  });

  test("a long meeting without a summary offers one in words that fit its length and state", async () => {
    const stored = meeting(5, "Planning", hoursAgo(1));
    const transcribing = meeting(6, "Retro", hoursAgo(2), {
      status: { kind: "transcribing", step: "finalizing" },
    });
    const main = fakeMain([stored, transcribing]);
    await render();
    await click(byText("Planning"));
    await waitForText("This meeting has no summary yet.");
    expect(text()).not.toContain("Short meetings");
    await click(byText("Generate summary"));
    expect(main.generateMeetingSummary).toHaveBeenCalledWith(id(5));
    await click(byText("All meetings"));
    await click(byText("Retro"));
    await waitForText("The summary is written once the transcript is final.");
  });

  test("a summary that needed the missing model offers its download above the failure", async () => {
    const meetings = sample();
    const message = fixtureText("Download the summary model, then try again.");
    meetings[2] = { ...meetings[2]!, summary: { kind: "failed", message, previous: null } };
    const main = fakeMain(meetings);
    await render({ ...setUp, models: { ...setUp.models, transform: { state: "missing" } } });
    await click(byText("Morning standup"));
    await waitForText("Download the summary model, then try again.");
    expect(text()).toContain("Summaries use Gemma 4 E2B by Google (3.1 GB).");
    await click(byText("Download"));
    expect(main.installModel).toHaveBeenCalledWith("transform");
  });
});

const speakerChip = (label: string) =>
  document.querySelector<HTMLElement>(`[role=group][aria-label='${label}']`)!;
const nameField = (label: string) =>
  document.querySelector<HTMLInputElement>(`input[aria-label='Name for ${label}']`);
const marks = () => [...document.querySelectorAll("mark")].map((mark) => mark.textContent);

async function openRename(shown: string, label: string) {
  await click(document.querySelector(`button[aria-label='Rename ${shown}']`)!);
  await vi.waitFor(() => expect(nameField(label)).not.toBeNull());
  return nameField(label)!;
}

const choiceGroup = "[role=group][aria-label='Known names']";
const choices = () =>
  [...document.querySelectorAll(`${choiceGroup} button`)].map((choice) => choice.textContent);

/** Weekly product sync with Speaker 2 named as given; Speaker 1 is Priya Shah, confirmed. */
async function openNamed(naming: SpeakerName, attendees: Attendee[] | null = null) {
  const main = fakeMain([
    meeting(1, "Weekly product sync", hoursAgo(0), {
      summary: summary(syncSummary),
      speakers: [syncSpeakers[0]!, { id: TOM, label: "Speaker 2", naming }],
      attendees,
    }),
  ]);
  await render();
  await click(byText("Weekly product sync"));
  await waitForText("All meetings");
  return main;
}

const known = (name: string): KnownPerson => ({
  id: `person:${name}` as PersonId,
  name,
  aliases: [],
  voice: { consentedAt: 0, samples: 1 },
});

const tomek: SpeakerName = {
  kind: "suggested",
  name: "Tomek",
  personId: null,
  reasons: [{ kind: "introduced", atMs: 5000 }],
};
const autoTom: SpeakerName = {
  kind: "auto",
  name: "Tom Becker",
  personId: null,
  reasons: [{ kind: "attendee", atMs: null }],
};

describe("speaker chips", () => {
  test("accepting a suggestion keeps the name, on the chip and in the summary", async () => {
    const main = await openNamed(tomek);
    expect(speakerChip("Speaker 2").textContent).toBe("Tomek?AcceptNot Tomek");
    expect(marks()).toEqual(["Priya Shah", "Speaker 2"]);
    await click(byText("Accept"));
    expect(main.confirmSpeaker).toHaveBeenCalledWith(id(1), TOM);
    expect(speakerChip("Speaker 2").textContent).toBe("Tomek");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Rename Tomek");
    expect(marks()).toEqual(["Priya Shah", "Tomek"]);
  });

  test("rejecting a suggestion brings back Speaker N", async () => {
    const main = await openNamed(tomek);
    await click(byText("Not Tomek"));
    expect(main.rejectSpeakerSuggestion).toHaveBeenCalledWith(id(1), TOM);
    expect(speakerChip("Speaker 2").textContent).toBe("Speaker 2");
    expect(text()).not.toContain("Tomek");
  });

  test("an automatic name shows as auto until undone, which brings back Speaker N", async () => {
    const main = await openNamed(autoTom);
    expect(speakerChip("Speaker 2").textContent).toBe("Tom BeckerautoUndo");
    expect(speakerChip("Speaker 2").querySelector("[title='Named automatically']")).not.toBeNull();
    expect(marks()).toEqual(["Priya Shah", "Tom Becker"]);
    await click(byText("Undo"));
    expect(main.rejectSpeakerSuggestion).toHaveBeenCalledWith(id(1), TOM);
    expect(speakerChip("Speaker 2").textContent).toBe("Speaker 2");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Rename Speaker 2");
    expect(marks()).toEqual(["Priya Shah", "Speaker 2"]);
  });

  test.each([
    { kind: "unnamed", naming: { kind: "unnamed" }, shown: "Speaker 2", prefilled: "" },
    { kind: "suggested", naming: tomek, shown: "Tomek?", prefilled: "" },
    { kind: "auto", naming: autoTom, shown: "Tom Becker", prefilled: "Tom Becker" },
    {
      kind: "confirmed",
      naming: { kind: "confirmed", name: "Tom", personId: null },
      shown: "Tom",
      prefilled: "Tom",
    },
  ] satisfies {
    kind: SpeakerName["kind"];
    naming: SpeakerName;
    shown: string;
    prefilled: string;
  }[])(
    "renaming a speaker named $kind from its popover shows the name everywhere",
    async ({ naming, shown, prefilled }) => {
      const main = await openNamed(naming);
      const field = await openRename(shown, "Speaker 2");
      expect(field.value).toBe(prefilled);
      await type(field, "Thomas");
      await click(byText("Save"));
      expect(main.renameMeetingSpeaker).toHaveBeenCalledWith(id(1), TOM, "Thomas");
      await vi.waitFor(() => expect(nameField("Speaker 2")).toBeNull());
      expect(speakerChip("Speaker 2").textContent).toBe("Thomas");
      expect(marks()).toEqual(["Priya Shah", "Thomas"]);
      await click(byText("Transcript"));
      await waitForText("Thomas00:05I will draft the email");
    },
  );

  test("the popover offers attendees, then the meeting's names, once each, and names in one click", async () => {
    const main = await openNamed({ kind: "unnamed" }, [
      { name: "priya shah", email: null },
      { name: "Ola Kowalska", email: "ola@example.com" },
    ]);
    await openRename("Speaker 2", "Speaker 2");
    expect(choices()).toEqual(["priya shah", "Ola Kowalska"]);
    await click(byText("Ola Kowalska", `${choiceGroup} button`));
    expect(main.renameMeetingSpeaker).toHaveBeenCalledWith(id(1), TOM, "Ola Kowalska");
    await vi.waitFor(() => expect(nameField("Speaker 2")).toBeNull());
    expect(speakerChip("Speaker 2").textContent).toBe("Ola Kowalska");
  });

  test("a name already used in the meeting is one click, and the speaker's own name is not offered", async () => {
    const main = await openNamed(tomek);
    await openRename("Tomek?", "Speaker 2");
    expect(choices()).toEqual(["Priya Shah"]);
    await click(byText("Priya Shah", `${choiceGroup} button`));
    expect(main.renameMeetingSpeaker).toHaveBeenCalledWith(id(1), TOM, "Priya Shah");
  });

  test("people named in earlier meetings come after the meeting's names, once each, and name in one click", async () => {
    const main = await openNamed(tomek, [{ name: "Ola Kowalska", email: null }]);
    main.getPeople.mockResolvedValue([known("Sam Patel"), known("PRIYA SHAH"), known("tomek")]);
    await openRename("Tomek?", "Speaker 2");
    await vi.waitFor(() => expect(choices()).toEqual(["Ola Kowalska", "Priya Shah", "Sam Patel"]));
    await click(byText("Sam Patel", `${choiceGroup} button`));
    expect(main.renameMeetingSpeaker).toHaveBeenCalledWith(id(1), TOM, "Sam Patel");
  });

  test("people who cannot be read leave the meeting's own choices", async () => {
    const main = await openNamed(tomek);
    main.getPeople.mockRejectedValue(new Error("locked"));
    await openRename("Tomek?", "Speaker 2");
    await vi.waitFor(() => expect(main.getPeople).toHaveBeenCalled());
    expect(choices()).toEqual(["Priya Shah"]);
  });

  test("the popover asks who the speaker is with a line they said and its time, read only once opened", async () => {
    const main = await openNamed({ kind: "unnamed" });
    expect(main.getMeeting).not.toHaveBeenCalled();
    await openRename("Speaker 2", "Speaker 2");
    expect(main.getMeeting).toHaveBeenCalledWith(id(1));
    await waitForText("Who is Speaker 2?");
    await waitForText("00:05I will draft the email");
  });

  test("a naming main cannot save says why on the chip", async () => {
    const main = await openNamed(tomek);
    main.confirmSpeaker.mockRejectedValueOnce(new Error("disk full"));
    await click(byText("Accept"));
    await vi.waitFor(() => expect(alertText()).toBe("disk full"));
    expect(speakerChip("Speaker 2").textContent).toBe("Tomek?AcceptNot Tomek");
  });
});

describe("Folders", () => {
  test("creates, renames and deletes folders", async () => {
    const main = fakeMain(sample());
    await render();
    await click(byText("Folders"));
    await waitForText("No folders yet");

    await click(byText("New folder"));
    await click(byText("Automatic"));
    const [name, keyword] = document.querySelectorAll<HTMLInputElement>(
      "[role=dialog] input[placeholder]",
    );
    await type(name!, "Standups");
    await type(keyword!, "standup");
    await click(byText("Create folder"));
    expect(main.createFolder).toHaveBeenCalledWith({
      name: "Standups",
      kind: "auto",
      rule: { kind: "titleContains", text: "standup" },
    });
    await waitForText("Automatic: title contains “standup”");

    await click(document.querySelector("[aria-label='Edit folder Standups']")!);
    const renamed = document.querySelector<HTMLInputElement>("[role=dialog] input[placeholder]")!;
    await type(renamed, "Daily standups");
    await click(byText("Save"));
    expect(main.updateFolder).toHaveBeenCalledWith(expect.any(String), {
      name: "Daily standups",
      kind: "auto",
      rule: { kind: "titleContains", text: "standup" },
    });

    await click(document.querySelector("[aria-label='Delete folder Daily standups']")!);
    await waitForText("Only the folder is deleted. Its meetings stay.");
    await click(byText("Delete folder"));
    expect(main.deleteFolder).toHaveBeenCalledOnce();
    await waitForText("No folders yet");
  });

  test("editing one folder after cancelling another shows only the second folder", async () => {
    const alpha: Folder = {
      id: "00000000-0000-4000-9000-000000000001" as FolderId,
      name: "Alpha",
      createdAt: 0,
      kind: "auto",
      rule: { kind: "titleContains", text: "alpha" },
    };
    const beta: Folder = {
      id: "00000000-0000-4000-9000-000000000002" as FolderId,
      name: "Beta",
      createdAt: 0,
      kind: "manual",
    };
    const main = fakeMain(sample(), [alpha, beta]);
    await render();
    await click(byText("Folders"));
    await click(document.querySelector("[aria-label='Edit folder Alpha']")!);
    await type(document.querySelector<HTMLInputElement>("[role=dialog] input")!, "Alpha typed");
    await click(byText("Cancel"));
    await click(document.querySelector("[aria-label='Edit folder Beta']")!);
    const fields = document.querySelectorAll<HTMLInputElement>("[role=dialog] input[placeholder]");
    expect([...fields].map((field) => field.value)).toEqual(["Beta"]);
    await click(byText("Save"));
    expect(main.updateFolder).toHaveBeenCalledWith(beta.id, { name: "Beta", kind: "manual" });
  });

  test("a retry after a failed move adds the meeting to the folder it already made", async () => {
    const main = fakeMain(sample());
    await render();
    main.setMeetingInFolder.mockRejectedValueOnce(new Error("io"));
    await click(document.querySelector("[aria-label='Add “Weekly product sync” to a folder']")!);
    await waitForText("New folder…");
    await click(byText("New folder…", "[role=menuitem]"));
    await waitForText("Create folder");
    await type(document.querySelector<HTMLInputElement>("[role=dialog] input")!, "Pricing");
    await click(byText("Create folder"));
    await waitForText("io");
    await click(byText("Create folder"));
    await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());
    expect(main.createFolder).toHaveBeenCalledOnce();
    const made = await main.createFolder.mock.results[0]!.value;
    expect(main.setMeetingInFolder).toHaveBeenLastCalledWith(id(1), made.id, true);
  });

  test("a row's folder button opens its menu by keyboard and by pointer", async () => {
    const product: Folder = {
      id: "00000000-0000-4000-8000-00000000f001" as FolderId,
      name: "Product",
      createdAt: 0,
      kind: "manual",
    };
    const main = fakeMain(sample(), [product]);
    await render();
    const label = "[aria-label='Add “Weekly product sync” to a folder']";
    const folderButton = () => document.querySelector<HTMLButtonElement>(label)!;
    expect(folderButton().getAttribute("aria-haspopup")).toBe("menu");
    expect(folderButton().getAttribute("aria-expanded")).toBe("false");

    await act(async () => folderButton().focus());
    expect(document.activeElement).toBe(folderButton());
    expect(folderButton().getAttribute("aria-expanded")).toBe("false");
    await act(async () => folderButton().click());
    await waitForText("New folder…");
    expect(folderButton().getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await vi.waitFor(() => expect(document.querySelector("[role=menu]")).toBeNull());
    expect(document.activeElement).toBe(folderButton());
    expect(folderButton().getAttribute("aria-expanded")).toBe("false");

    const other = "[aria-label='Add “Planowanie sprintu” to a folder']";
    await act(async () => {
      document
        .querySelector(other)!
        .dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    });
    await click(document.querySelector(other)!);
    await waitForText("Product");
    expect(document.querySelector(other)!.getAttribute("aria-expanded")).toBe("true");
    await click(byText("Product", "[role=menuitemcheckbox]"));
    expect(main.setMeetingInFolder).toHaveBeenCalledWith(id(2), product.id, true);
  });

  test("a row's folder menu follows folder changes made after the list loaded", async () => {
    const product: Folder = {
      id: "00000000-0000-4000-8000-00000000f001" as FolderId,
      name: "Product",
      createdAt: 0,
      kind: "manual",
    };
    const main = fakeMain(sample(), [product]);
    await render();
    const label = "[aria-label='Add “Morning standup” to a folder']";
    const menuItems = async () => {
      await click(document.querySelector(label)!);
      await waitForText("New folder…");
      const items = [...document.querySelectorAll("[role=menuitemcheckbox]")].map(
        (item) => item.textContent,
      );
      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });
      await vi.waitFor(() => expect(document.querySelector("[role=menu]")).toBeNull());
      return items;
    };
    expect(await menuItems()).toEqual(["Product"]);
    await act(async () => main.publish({ ...sample()[0]!, title: "Renamed sync" }));
    await waitForText("Renamed sync");
    expect(await menuItems()).toEqual(["Product"]);
    await act(async () => main.updateFolder(product.id, { name: "Roadmap", kind: "manual" }));
    expect(await menuItems()).toEqual(["Roadmap"]);
  });

  test("an automatic folder needs a word to look for", async () => {
    const main = fakeMain([]);
    await render();
    await click(byText("Folders"));
    await click(byText("New folder"));
    await click(byText("Automatic"));
    await type(
      document.querySelector<HTMLInputElement>("[role=dialog] input[placeholder]")!,
      "Standups",
    );
    await click(byText("Create folder"));
    expect(main.createFolder).not.toHaveBeenCalled();
    expect(text()).toContain("Enter a word to look for in titles.");
  });
});

test("the settings say how long transcripts are kept", async () => {
  fakeMain(sample());
  await render();
  await click(document.querySelector("[aria-label='Meeting settings']")!);
  await waitForText("Keep meetings");
  expect(text()).toContain(
    "Transcripts, summaries and your thoughts stay on this Mac until you delete them.",
  );
});

const progress = () => document.querySelector("[role=progressbar]")?.getAttribute("aria-label");

describe("Set up Meetings", () => {
  test("a new Mac asks for both permissions and a first meeting, and Grant asks macOS", async () => {
    const main = fakeMain([]);
    const sidebar = document.createElement("aside");
    document.body.append(sidebar);
    await render(
      {
        ...setUp,
        permissions: {
          microphone: "notDetermined",
          accessibility: "granted",
          systemAudio: "denied",
          calendar: "notDetermined",
        },
        speakerModel: "missing",
      },
      sidebar,
    );
    const card = sidebar.textContent ?? "";
    expect(card).toContain("Set up Meetings");
    expect(progress()).toBe("0 of 4 done");
    expect(card).toContain("System Audio RecordingAllow Voice in System Settings");
    expect(card).toContain("Speaker detection");
    expect(card).toContain("Click Start meeting or press ⌥M, talk a little, then stop");
    expect(card).toContain("Always get consent before recording others.");
    await click(document.querySelector("[aria-label='Grant Microphone']")!);
    expect(main.requestPermission).toHaveBeenCalledWith("microphone");
    await click(document.querySelector("[aria-label='Open System Audio Recording']")!);
    expect(main.requestPermission).toHaveBeenLastCalledWith("systemAudio");
    await click(document.querySelector("[aria-label='Download Speaker detection']")!);
    expect(main.downloadSpeakerModel).toHaveBeenCalledOnce();
  });

  test("below macOS 14.4 it says only the microphone is recorded and goes once a meeting exists", async () => {
    const unavailable: Snapshot = {
      ...setUp,
      permissions: { ...setUp.permissions, systemAudio: "unavailable" },
    };
    fakeMain([]);
    await render(unavailable);
    expect(text()).toContain("Needs macOS 14.4 or later");
    expect(progress()).toBe("3 of 4 done");
    await act(async () => root?.unmount());
    document.body.replaceChildren();

    fakeMain(sample());
    await render(unavailable);
    expect(text()).not.toContain("Set up Meetings");
  });

  test("without the summary model the page offers its download and still lists meetings", async () => {
    const main = fakeMain(sample());
    await render({ ...setUp, models: { ...setUp.models, transform: { state: "missing" } } });
    expect(text()).toContain("Summaries use Gemma 4 E2B by Google (3.1 GB). Transcripts work");
    expect(text()).toContain("Weekly product sync");
    expect(text()).not.toContain("Set up Meetings");
    await click(byText("Download"));
    expect(main.installModel).toHaveBeenCalledWith("transform");
  });

  test("the summary model's notice shows its download, and a failed one offers Retry", async () => {
    const main = fakeMain(sample());
    await render({
      ...setUp,
      models: { ...setUp.models, transform: { state: "downloading", progress: 0.42 } },
    });
    expect(text()).toContain("Downloading 42%");
    expect(progress()).toBe("Summary model download");
    await act(async () => root?.unmount());
    document.body.replaceChildren();

    await render({
      ...setUp,
      models: {
        ...setUp.models,
        transform: { state: "failed", message: fixtureText("The download stalled.") },
      },
    });
    expect(text()).toContain("The download stalled.");
    await click(document.querySelector("[aria-label='Retry Summary model']")!);
    expect(main.installModel).toHaveBeenCalledWith("transform");
  });
});
