import { describe, expect, test, vi } from "vite-plus/test";

import { Channel, type Access, type HubApi } from "../shared/api.ts";
import type { Meeting } from "../shared/meetings.ts";
import { createStartGuard } from "./access.ts";
import { registerHubCommands, type HubCommandDeps } from "./hub-commands.ts";
import type { Commands } from "./ipc.ts";
import type { Store } from "./store.ts";

vi.mock("electron", () => ({ app: {}, BrowserWindow: {}, clipboard: {}, dialog: {}, shell: {} }));

const MEETING_ID = "5f0c6f4e-3c1a-4b8e-9d2f-1a2b3c4d5e6f";
const recordingMeeting = {
  id: MEETING_ID,
  status: { kind: "recording" },
} as unknown as Meeting;

function meetingCommandsWith(
  assertNotRestarting: () => void,
  { access = "open", meetings = [] }: { access?: Access; meetings?: Meeting[] } = {},
) {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const start = vi.fn(async () => ({ kind: "refused", message: "not under test" }));
  const toggle = vi.fn(async () => ({ kind: "refused", message: "not under test" }));
  const resume = vi.fn(async () => ({ kind: "refused", message: "not under test" }));
  const microphoneTest = { start: vi.fn(), stop: vi.fn() };
  const commands = {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) =>
      handlers.set(channel, handler),
  } as unknown as Commands<HubApi>;
  let state = { access, signInNotice: false } as Store["state"];
  const store = {
    get state() {
      return state;
    },
    update: (change: (current: Store["state"]) => Store["state"]) => {
      state = change(state);
    },
  } as unknown as Store;
  const deps = {
    store,
    refuseWhenLocked: createStartGuard(store),
    running: () => true,
    assertNotRestarting,
    meetings: { state: () => ({ meetings }) },
    meetingRecorder: { start, toggle, resume },
    microphoneTest,
    log: () => {},
  } as unknown as HubCommandDeps;
  registerHubCommands(commands, deps);
  return {
    store,
    start,
    toggle,
    resume,
    microphoneTest,
    press: () => handlers.get(Channel.startMeeting)?.({}),
    pressShortcut: () => handlers.get(Channel.toggleMeeting)?.({}),
    pressResume: () => handlers.get(Channel.resumeMeeting)?.({}, MEETING_ID),
    testMicrophone: () => handlers.get(Channel.startMicrophoneTest)?.({}),
  };
}

describe("hub commands", () => {
  test("a meeting cannot start while a restart is under way", () => {
    const { start, press } = meetingCommandsWith(() => {
      throw new Error("Voice is restarting.");
    });
    expect(press).toThrow("Voice is restarting.");
    expect(start).not.toHaveBeenCalled();
  });

  test("the meeting shortcut in the Voice window does nothing while a restart is under way", () => {
    const { toggle, pressShortcut } = meetingCommandsWith(() => {
      throw new Error("Voice is restarting.");
    });
    expect(pressShortcut).toThrow("Voice is restarting.");
    expect(toggle).not.toHaveBeenCalled();
  });

  test("the meeting shortcut in the Voice window toggles the meeting otherwise", () => {
    const { toggle, pressShortcut } = meetingCommandsWith(() => {});
    void pressShortcut();
    expect(toggle).toHaveBeenCalledOnce();
  });

  test("a meeting starts when no restart is under way", () => {
    const { start, press } = meetingCommandsWith(() => {});
    void press();
    expect(start).toHaveBeenCalledOnce();
  });

  describe("while access is locked", () => {
    const locked = { access: "locked" } as const;

    test("starting a meeting is refused with signInRequired", async () => {
      const { start, press } = meetingCommandsWith(() => {}, locked);
      expect(await press()).toEqual({ kind: "signInRequired" });
      expect(start).not.toHaveBeenCalled();
    });

    test("the meeting shortcut is refused with the sign-in notice when it would start a meeting", async () => {
      const { store, toggle, pressShortcut } = meetingCommandsWith(() => {}, locked);
      expect(await pressShortcut()).toEqual({ kind: "signInRequired" });
      expect(toggle).not.toHaveBeenCalled();
      expect(store.state.signInNotice).toBe(true);
    });

    test("the meeting shortcut still stops a meeting that started before the lock", () => {
      const { toggle, pressShortcut } = meetingCommandsWith(() => {}, {
        ...locked,
        meetings: [recordingMeeting],
      });
      void pressShortcut();
      expect(toggle).toHaveBeenCalledOnce();
    });

    test("resuming a meeting is refused with signInRequired", async () => {
      const { resume, pressResume } = meetingCommandsWith(() => {}, locked);
      expect(await pressResume()).toEqual({ kind: "signInRequired" });
      expect(resume).not.toHaveBeenCalled();
    });

    test("the microphone test is refused with signInRequired", async () => {
      const { microphoneTest, testMicrophone } = meetingCommandsWith(() => {}, locked);
      expect(await testMicrophone()).toEqual({ kind: "signInRequired" });
      expect(microphoneTest.start).not.toHaveBeenCalled();
    });
  });

  test("resuming a meeting and the microphone test go ahead while access is open", () => {
    const { resume, microphoneTest, pressResume, testMicrophone } = meetingCommandsWith(() => {});
    void pressResume();
    void testMicrophone();
    expect(resume).toHaveBeenCalledWith(MEETING_ID);
    expect(microphoneTest.start).toHaveBeenCalledOnce();
  });
});
