import { describe, expect, test, vi } from "vite-plus/test";

import { Channel, type Access, type HubApi } from "../shared/api.ts";
import type { Meeting, MeetingId, PersonId, SpeakerId, SpeakerName } from "../shared/meetings.ts";
import { createStartGuard } from "./access.ts";
import { registerHubCommands, type HubCommandDeps } from "./hub-commands.ts";
import type { Commands } from "./ipc.ts";
import type { MeetingVoices } from "./meeting-voices.ts";
import { addExemplar, newPerson, type Person } from "./people-store.ts";
import type { Store } from "./store.ts";
import type { ExemplarId } from "./voice-match.ts";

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

const S1 = "s1" as SpeakerId;
const OLA = "person:ola" as PersonId;
const ola: Person = addExemplar(newPerson("Ola Nowak", ["ola@example.com"], 1000, OLA), {
  id: "e1" as ExemplarId,
  embedding: [0.1, 0.2, 0.3],
  voiceModel: "wespeaker",
  addedAt: 1000,
  source: { meetingId: MEETING_ID as MeetingId, speakerId: S1 },
});
const byVoice = [{ kind: "voice", atMs: null }] as const;

/** Hub commands over one meeting with one speaker, the people store, and a recording voices module. */
function speakerCommands(naming: SpeakerName, remembered: Person | null = ola) {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const commands = {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) =>
      handlers.set(channel, handler),
  } as unknown as Commands<HubApi>;
  let meeting = {
    id: MEETING_ID,
    speakers: [{ id: S1, label: "Speaker 1", naming }],
  } as unknown as Meeting;
  const namingNow = () => meeting.speakers[0]!.naming;
  const calls: string[] = [];
  const voices = {
    confirmed: vi.fn(async (_id: MeetingId, _speaker: SpeakerId, _naming: unknown) => {
      calls.push(`confirmed while ${namingNow().kind}`);
      return remembered;
    }),
    rejected: vi.fn(async () => {
      calls.push(`rejected while ${namingNow().kind}`);
    }),
    forgetAll: vi.fn(async () => {
      calls.push("forgetAll");
    }),
    syncNames: vi.fn(async () => {
      calls.push("syncNames");
    }),
  } satisfies Partial<MeetingVoices>;
  let people: readonly Person[] = [ola];
  const deps = {
    meetings: {
      get: (id: MeetingId) => (id === meeting.id ? meeting : null),
      update: async (id: MeetingId, change: (current: Meeting) => Meeting) => {
        if (id === meeting.id) meeting = change(meeting);
        return meeting;
      },
      updateSettings: async () => {
        calls.push("updateSettings");
      },
    },
    meetingRecorder: {},
    voices,
    people: {
      list: async () => people,
      update: async (change: (current: readonly Person[]) => readonly Person[]) => {
        people = change(people);
        return people;
      },
    },
    log: () => {},
  } as unknown as HubCommandDeps;
  registerHubCommands(commands, deps);
  return {
    voices,
    calls,
    naming: namingNow,
    people: () => people,
    invoke: (channel: string, ...args: unknown[]) => handlers.get(channel)!({}, ...args),
  };
}

describe("hub commands for remembered voices", () => {
  test("accepting a name links the speaker to the remembered person, under their name", async () => {
    const h = speakerCommands({
      kind: "suggested",
      name: "Ola",
      personId: "email:ola@example.com" as PersonId,
      reasons: [{ kind: "attendee", atMs: null }],
    });
    await h.invoke(Channel.confirmSpeaker, MEETING_ID, S1);
    expect(h.voices.confirmed).toHaveBeenCalledWith(MEETING_ID, S1, {
      name: "Ola",
      personId: "email:ola@example.com",
    });
    expect(h.naming()).toEqual({ kind: "confirmed", name: "Ola Nowak", personId: OLA });
  });

  test("accepting a name while Recognize voices is off confirms it as it was", async () => {
    const auto = { kind: "auto", name: "Ola", personId: null, reasons: byVoice } as const;
    const h = speakerCommands(auto, null);
    await h.invoke(Channel.confirmSpeaker, MEETING_ID, S1);
    expect(h.naming()).toEqual({ kind: "confirmed", name: "Ola", personId: null });
  });

  test("Not Ola on a name a voice gave forgets the sample that matched, then drops the name", async () => {
    const h = speakerCommands({ kind: "auto", name: "Ola Nowak", personId: OLA, reasons: byVoice });
    await h.invoke(Channel.rejectSpeakerSuggestion, MEETING_ID, S1);
    expect(h.calls).toEqual(["rejected while auto"]);
    expect(h.naming()).toEqual({ kind: "unnamed" });
  });

  test("Not Ola on a name only the transcript gave leaves the voices alone", async () => {
    const introduced = [{ kind: "introduced", atMs: 1200 }] as const;
    const h = speakerCommands({
      kind: "suggested",
      name: "Ola",
      personId: null,
      reasons: introduced,
    });
    await h.invoke(Channel.rejectSpeakerSuggestion, MEETING_ID, S1);
    expect(h.voices.rejected).not.toHaveBeenCalled();
    expect(h.naming()).toEqual({ kind: "unnamed" });
  });

  test("renaming away from a name a voice gave forgets that match, then remembers the new person", async () => {
    const bea = newPerson("Bea", [], 1000, "person:bea" as PersonId);
    const h = speakerCommands(
      { kind: "auto", name: "Ola Nowak", personId: OLA, reasons: byVoice },
      bea,
    );
    await h.invoke(Channel.renameMeetingSpeaker, MEETING_ID, S1, " Bea ");
    expect(h.calls).toEqual(["rejected while auto", "confirmed while auto"]);
    expect(h.voices.confirmed).toHaveBeenCalledWith(MEETING_ID, S1, {
      name: "Bea",
      personId: null,
    });
    expect(h.naming()).toEqual({ kind: "confirmed", name: "Bea", personId: bea.id });
  });

  test("renaming to the name a voice gave keeps its sample", async () => {
    const h = speakerCommands({
      kind: "suggested",
      name: "Ola Nowak",
      personId: OLA,
      reasons: byVoice,
    });
    await h.invoke(Channel.renameMeetingSpeaker, MEETING_ID, S1, "ola nowak");
    expect(h.voices.rejected).not.toHaveBeenCalled();
    expect(h.naming()).toEqual({ kind: "confirmed", name: "Ola Nowak", personId: OLA });
  });

  test("clearing a speaker's name leaves them unnamed and remembers no one", async () => {
    const h = speakerCommands({ kind: "confirmed", name: "Ola Nowak", personId: OLA });
    await h.invoke(Channel.renameMeetingSpeaker, MEETING_ID, S1, "  ");
    expect(h.voices.confirmed).not.toHaveBeenCalled();
    expect(h.naming()).toEqual({ kind: "unnamed" });
  });

  test("the renderer gets remembered people without their voiceprints", async () => {
    const h = speakerCommands({ kind: "unnamed" });
    const people = await h.invoke(Channel.getPeople);
    expect(people).toEqual([
      {
        id: OLA,
        name: "Ola Nowak",
        aliases: ["ola@example.com"],
        voice: { consentedAt: 1000, samples: 1 },
      },
    ]);
    expect(JSON.stringify(people)).not.toContain("0.2");
  });

  test("renaming a person renames the meeting speakers linked to them", async () => {
    const h = speakerCommands({ kind: "unnamed" });
    await h.invoke(Channel.renamePerson, "not-a-person", "Bea");
    await h.invoke(Channel.renamePerson, OLA, "Aleksandra");
    expect(h.people().map(({ name }) => name)).toEqual(["Aleksandra"]);
    expect(h.calls).toEqual(["syncNames"]);
  });

  test("forgetting a person's voice keeps the person; deleting them removes them", async () => {
    const h = speakerCommands({ kind: "unnamed" });
    await h.invoke(Channel.forgetPersonVoice, OLA);
    expect(h.people()).toEqual([{ ...ola, voice: null }]);
    await h.invoke(Channel.deletePerson, OLA);
    expect(h.people()).toEqual([]);
  });

  test("remembering a forgotten voice again keeps no sample until a meeting confirms one", async () => {
    const h = speakerCommands({ kind: "unnamed" });
    await h.invoke(Channel.forgetPersonVoice, OLA);
    const before = Date.now();
    await h.invoke(Channel.rememberPersonVoice, OLA);
    const [remembered] = h.people();
    expect(remembered?.voice?.exemplars).toEqual([]);
    expect(remembered?.voice?.consentedAt).toBeGreaterThanOrEqual(before);
    await h.invoke(Channel.rememberPersonVoice, OLA);
    expect(h.people()).toEqual([remembered]);
    expect(await h.invoke(Channel.getPeople)).toEqual([
      expect.objectContaining({
        id: OLA,
        voice: { consentedAt: remembered?.voice?.consentedAt, samples: 0 },
      }),
    ]);
  });

  test("turning Recognize voices off forgets every kept voice after saving the setting", async () => {
    const h = speakerCommands({ kind: "unnamed" });
    await h.invoke(Channel.updateMeetingsSettings, { recognizeVoices: true });
    expect(h.calls).toEqual(["updateSettings"]);
    await h.invoke(Channel.updateMeetingsSettings, { recognizeVoices: false });
    expect(h.calls).toEqual(["updateSettings", "updateSettings", "forgetAll"]);
  });
});
