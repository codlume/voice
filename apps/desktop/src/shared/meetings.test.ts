import { describe, expect, test } from "vite-plus/test";

import { t } from "./i18n/catalog.ts";
import {
  applyMeetingsChange,
  DEFAULT_MEETINGS_SETTINGS,
  meetingToggle,
  meetingToggleLabels,
  parseFolderDraft,
  parseMeetingId,
  parseMeetingsSettingsPatch,
  addSpeakers,
  renameSpeaker,
  resolveSpeakerTokens,
  retitle,
  searchMeeting,
  speakerDisplayName,
  spokenText,
  taskGroups,
  type Folder,
  type FolderId,
  type Meeting,
  type MeetingId,
  type MeetingStatus,
  type MeetingsState,
  type SpeakerId,
  type SpeakerName,
  type PersonId,
  type Speaker,
  type SummaryTask,
  type TranscriptEntry,
} from "./meetings.ts";
import { speakerToken } from "@voice/cleanup/summary";

const A = "11111111-1111-4111-8111-111111111111" as MeetingId;
const B = "22222222-2222-4222-8222-222222222222" as MeetingId;
const ONES = "33333333-3333-4333-8333-333333333333" as FolderId;
const MANUAL = "44444444-4444-4444-8444-444444444444" as FolderId;

const meeting = (id: MeetingId, createdAt: number, overrides: Partial<Meeting> = {}): Meeting => ({
  id,
  title: null,
  createdAt,
  spans: [],
  status: { kind: "ready" },
  folderIds: [],
  notes: "",
  summary: { kind: "none" },
  speakers: [],
  attendees: null,
  finalPassFailed: null,
  audio: { kind: "present" },
  transcriptRevision: 0,
  ...overrides,
});

const folders: Folder[] = [
  {
    id: ONES,
    name: "1:1s",
    createdAt: 0,
    kind: "auto",
    rule: { kind: "titleContains", text: "1:1" },
  },
  { id: MANUAL, name: "Clients", createdAt: 0, kind: "manual" },
];

const shown = (naming: SpeakerName) =>
  speakerDisplayName({ id: "s3" as SpeakerId, label: "Speaker 3", naming });

describe("meetings", () => {
  test("ids are UUIDs only, so none can name a path outside its folder", () => {
    expect(parseMeetingId(A)).toBe(A);
    expect(parseMeetingId("../settings")).toBeNull();
    expect(parseMeetingId(`${A}/..`)).toBeNull();
  });

  test("a patch upserts and removes meetings and keeps the list newest first", () => {
    const state: MeetingsState = {
      meetings: [meeting(B, 2), meeting(A, 1)],
      folders: [],
      settings: DEFAULT_MEETINGS_SETTINGS,
    };
    const renamed = meeting(A, 1, { notes: "new" });
    const next = applyMeetingsChange(state, {
      kind: "patch",
      upsert: [renamed],
      remove: [B],
      folders,
      settings: { ...DEFAULT_MEETINGS_SETTINGS, retention: "year" },
    });
    expect(next).toEqual({
      meetings: [renamed],
      folders,
      settings: { ...DEFAULT_MEETINGS_SETTINGS, retention: "year" },
    });
  });

  test("a title files the meeting into matching auto folders while they are on", () => {
    const titled = retitle(meeting(A, 1), "  Ana 1:1 ", folders, DEFAULT_MEETINGS_SETTINGS);
    expect(titled.title).toEqual("Ana 1:1");
    expect(titled.folderIds).toEqual([ONES]);

    const off = retitle(meeting(A, 1), "Ana 1:1", folders, {
      ...DEFAULT_MEETINGS_SETTINGS,
      autoFolders: false,
    });
    expect(off.folderIds).toEqual([]);

    expect(retitle(titled, "Ana 1:1 again", folders, DEFAULT_MEETINGS_SETTINGS).folderIds).toEqual([
      ONES,
    ]);
  });

  test("a blank title clears it so one can be generated", () => {
    const titled = meeting(A, 1, { title: "Old" });
    expect(retitle(titled, "   ", folders, DEFAULT_MEETINGS_SETTINGS).title).toBeNull();
  });

  test("settings patches keep only fields that parse", () => {
    expect(
      parseMeetingsSettingsPatch({
        maxLength: "4h",
        retention: "month",
        silencePrompt: false,
        autoFolders: "yes",
        recognizeVoices: "on",
        nameFromCalendar: 1,
      }),
    ).toEqual({ retention: "month", silencePrompt: false });
    expect(parseMeetingsSettingsPatch({ recognizeVoices: true, nameFromCalendar: true })).toEqual({
      recognizeVoices: true,
      nameFromCalendar: true,
    });
    expect(parseMeetingsSettingsPatch(null)).toEqual({});
  });

  test("voices are recognized only after the user turns it on", () => {
    expect(DEFAULT_MEETINGS_SETTINGS.recognizeVoices).toBe(false);
  });

  test("the calendar is read only after the user turns it on", () => {
    expect(DEFAULT_MEETINGS_SETTINGS.nameFromCalendar).toBe(false);
  });

  test("folder drafts need a name, and an auto folder needs its rule", () => {
    expect(parseFolderDraft({ name: "Clients", kind: "manual" })).toEqual({
      name: "Clients",
      kind: "manual",
    });
    expect(parseFolderDraft({ name: " ", kind: "manual" })).toBeNull();
    expect(parseFolderDraft({ name: "Series", kind: "auto" })).toBeNull();
    expect(
      parseFolderDraft({
        name: "Series",
        kind: "auto",
        rule: { kind: "calendarSeries", text: "x" },
      }),
    ).toBeNull();
  });

  test("speakers number on from the meeting's own, and a rename shows in every token", () => {
    const first = addSpeakers(meeting(A, 0), 2);
    expect(first.ids).toEqual(["s1", "s2"]);
    const more = addSpeakers(first.meeting, 1);
    expect(more.meeting.speakers.map(({ label }) => label)).toEqual([
      "Speaker 1",
      "Speaker 2",
      "Speaker 3",
    ]);
    const s2 = "s2" as SpeakerId;
    const markdown = `${speakerToken(s2)} owns it, with ${speakerToken("you")} and {{speaker:s9}}.`;
    expect(resolveSpeakerTokens(markdown, more.meeting.speakers)).toBe(
      "Speaker 2 owns it, with You and Others.",
    );
    const renamed = renameSpeaker(more.meeting, s2, " Tom ");
    expect(resolveSpeakerTokens(markdown, renamed.speakers)).toBe(
      "Tom owns it, with You and Others.",
    );
    expect(renamed.speakers[1]?.naming).toEqual({ kind: "confirmed", name: "Tom", personId: null });
    expect(renameSpeaker(renamed, s2, "  ").speakers[1]?.naming).toEqual({ kind: "unnamed" });
    expect(renameSpeaker(renamed, "s7" as SpeakerId, "Ann")).toBe(renamed);
  });

  test("a speaker shows a name Voice is sure of or the user gave, and its label otherwise", () => {
    const reasons = [{ kind: "introduced", atMs: 1200 }] as const;
    expect(shown({ kind: "unnamed" })).toBe("Speaker 3");
    expect(shown({ kind: "suggested", name: "Ola", personId: null, reasons })).toBe("Speaker 3");
    expect(shown({ kind: "auto", name: "Ola", personId: null, reasons })).toBe("Ola");
    expect(shown({ kind: "confirmed", name: "Tom", personId: null })).toBe("Tom");
  });
});

describe("meetingToggle", () => {
  const toggleWith = (status: MeetingStatus) => {
    const next = meetingToggle([meeting(A, 2), meeting(B, 1, { status })]);
    return { ...next, label: t("en", meetingToggleLabels[next.kind]) };
  };

  test.each<[MeetingStatus, object]>([
    [
      { kind: "recording", since: 0 },
      { kind: "stop", id: B, label: "Stop meeting" },
    ],
    [{ kind: "paused" }, { kind: "stop", id: B, label: "Stop meeting" }],
    [
      { kind: "starting", from: "new" },
      { kind: "wait", id: B, label: "Starting meeting…" },
    ],
    [
      { kind: "starting", from: "paused" },
      { kind: "wait", id: B, label: "Starting meeting…" },
    ],
  ])("a meeting %j makes the shortcut and the menu bar item %j", (status, expected) => {
    expect(toggleWith(status)).toEqual(expected);
  });

  test.each<MeetingStatus>([
    { kind: "finishing" },
    { kind: "confirmingShort" },
    { kind: "transcribing", step: "finalizing" },
    { kind: "summarizing", progress: null },
    { kind: "ready" },
  ])("a meeting no longer recording, %j, leaves them starting a new one", (status) => {
    expect(toggleWith(status)).toEqual({ kind: "start", label: "Start meeting" });
    expect(meetingToggle([])).toEqual({ kind: "start" });
  });
});

const said = (text: string, speakerId: SpeakerId | null): TranscriptEntry => ({
  kind: "segment",
  id: text,
  startMs: 0,
  endMs: 1,
  text,
  source: "system",
  speakerId,
});

describe("searchMeeting", () => {
  const ola = "s1" as SpeakerId;
  const met = meeting(A, 1, {
    title: "Wyjazd do Łodzi",
    speakers: [
      {
        id: ola,
        label: "Speaker 1",
        naming: { kind: "confirmed", name: "Ola Żółć", personId: null },
      },
    ],
    summary: {
      kind: "ready",
      summary: {
        markdown: "### Decisions\n- **{{speaker:s1}}** books the train",
        coversUntilMs: 1,
      },
    },
  });

  test("finds words typed without their accents and marks what matched", () => {
    expect(searchMeeting(met, "", "lodzi")).toEqual({
      id: A,
      field: "title",
      snippet: { before: "Wyjazd do ", match: "Łodzi", after: "" },
    });
    expect(searchMeeting(met, "", "ŁÓDŹ")?.snippet.match).toBe("Łodz");
  });

  test("searches the summary as it reads, with names and without Markdown", () => {
    expect(searchMeeting(met, "", "zolc books")).toEqual({
      id: A,
      field: "summary",
      snippet: { before: "Decisions Ola ", match: "Żółć books", after: " the train" },
    });
    expect(searchMeeting(met, "", "###")).toBeNull();
  });

  test("marks the match where folding changes the text's length or script", () => {
    const noted = { ...met, notes: "Die Straße 😀 nach Ἀθῆναι, ΣΟΦΟΣ cafe\u0301 İzmir" };
    const match = (query: string) => searchMeeting(noted, "", query)?.snippet.match;
    expect(match("strasse nach")).toBeUndefined();
    expect(match("straße 😀 nach")).toBe("Straße 😀 nach");
    expect(match("STRASSE")).toBe("Straße");
    expect(match("αθηναι, σοφοσ")).toBe("Ἀθῆναι, ΣΟΦΟΣ");
    expect(match("café izmir")).toBe("cafe\u0301 İzmir");
  });

  test("finds a renamed speaker in the transcript", () => {
    const quiet = { ...met, summary: { kind: "none" } } as const;
    expect(
      searchMeeting(quiet, spokenText(quiet, [said("I can do Friday", ola)]), "ola zolc"),
    ).toMatchObject({
      field: "transcript",
      snippet: { match: "Ola Żółć", after: ": I can do Friday" },
    });
    expect(
      searchMeeting(quiet, spokenText(quiet, [said("I can do Friday", null)]), "others: i can"),
    ).toMatchObject({
      field: "transcript",
    });
  });
});

const speaker = (n: number, naming: SpeakerName): Speaker => ({
  id: `s${n}` as SpeakerId,
  label: `Speaker ${n}`,
  naming,
});
const task = (owner: string | null, name: string): SummaryTask => ({
  owner,
  task: name,
  due: null,
  startMs: 0,
});
describe("structured summaries", () => {
  const ewa = "p-ewa" as PersonId;
  const speakers = [
    speaker(1, { kind: "confirmed", name: "Ola", personId: null }),
    speaker(2, { kind: "auto", name: "Ewa", personId: ewa, reasons: [] }),
    speaker(3, { kind: "confirmed", name: "Ewa", personId: ewa }),
    speaker(4, { kind: "suggested", name: "Ewa", personId: ewa, reasons: [] }),
  ];
  const owners = (tasks: SummaryTask[]) =>
    taskGroups(tasks, speakers).map((group) => [group.owner, group.tasks.map((item) => item.task)]);

  test("groups tasks by person, the user first and the unassigned last", () => {
    expect(
      owners([
        task(null, "Book a room"),
        task("s3", "Send notes"),
        task("s1", "Fix export"),
        task("you", "Ask legal"),
        task("s2", "Draft post"),
      ]),
    ).toEqual([
      ["you", ["Ask legal"]],
      ["s1", ["Fix export"]],
      ["s3", ["Send notes", "Draft post"]],
      [null, ["Book a room"]],
    ]);
  });

  test("a person's group sits where the earliest of their speakers does", () => {
    const named = [
      speaker(1, { kind: "auto", name: "Ewa", personId: ewa, reasons: [] }),
      speaker(2, { kind: "confirmed", name: "Ola", personId: null }),
      speaker(3, { kind: "confirmed", name: "Ewa", personId: ewa }),
    ];
    const tasks = [task("s3", "Send notes"), task("s2", "Fix export"), task("s1", "Draft post")];
    expect(
      taskGroups(tasks, named).map((group) => [group.owner, group.tasks.map((item) => item.task)]),
    ).toEqual([
      ["s3", ["Send notes", "Draft post"]],
      ["s2", ["Fix export"]],
    ]);
  });

  test("a suggested name does not merge a speaker into a person, and unknown owners follow", () => {
    expect(
      owners([task("others", "Call back"), task("s4", "Review"), task("s2", "Draft post")]),
    ).toEqual([
      ["s2", ["Draft post"]],
      ["s4", ["Review"]],
      ["others", ["Call back"]],
    ]);
  });

  test("search reads every section with names, deadlines included", () => {
    const met = meeting(A, 1, {
      speakers,
      summary: {
        kind: "ready",
        summary: {
          version: 2,
          tldr: "The team planned the launch.",
          decisions: [{ text: "Ship on Friday.", startMs: 0 }],
          actionItems: [
            { owner: "s1", task: "{{speaker:s1}} books the venue.", due: "by May 3", startMs: 0 },
          ],
          openQuestions: [{ text: "Who pays for catering?", startMs: 0 }],
          topics: [{ title: "Launch logistics", startMs: 0 }],
          partial: false,
          coversUntilMs: 1,
        },
      },
    });
    const match = (query: string) => searchMeeting(met, "", query);
    expect(match("ola books")).toMatchObject({
      field: "summary",
      snippet: { match: "Ola books", after: " the venue. — by May 3 Who pays for cate…" },
    });
    expect(match("may 3")?.field).toBe("summary");
    expect(match("catering")?.field).toBe("summary");
    expect(match("logistics")?.field).toBe("summary");
    expect(match("speaker:")).toBeNull();
  });
});
