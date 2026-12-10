import { describe, expect, test } from "vite-plus/test";

import { DEFAULT_SETTINGS, toNotepadSnapshot } from "./api.ts";
import type { Meeting, MeetingId } from "./meetings.ts";

const meeting: Meeting = {
  id: "00000000-0000-4000-8000-000000000001" as MeetingId,
  title: null,
  createdAt: 0,
  spans: [],
  status: { kind: "recording", since: 0 },
  folderIds: [],
  notes: "",
  summary: { kind: "none" },
  speakers: [],
  attendees: null,
  finalPassFailed: null,
  audio: { kind: "present" },
  transcriptRevision: 0,
};

const languages = (settings: Partial<typeof DEFAULT_SETTINGS>, systemLanguages = ["pl-PL"]) => {
  const { lang, notesLang } = toNotepadSnapshot(
    { settings: { ...DEFAULT_SETTINGS, ...settings }, systemLanguages },
    { meeting, prompt: null },
  );
  return { lang, notesLang };
};

describe("the notepad's languages", () => {
  test("shows the UI language while the notes keep the dictation language", () => {
    expect(languages({ uiLanguage: "pl", dictationLanguage: "en" })).toEqual({
      lang: "pl-PL",
      notesLang: "en",
    });
    expect(languages({ uiLanguage: "en", dictationLanguage: "pl" }, ["en-US"])).toEqual({
      lang: "en-US",
      notesLang: "pl",
    });
  });

  test("notes take the UI language when dictation detects the language", () => {
    expect(languages({ uiLanguage: "pl", dictationLanguage: "auto" })).toEqual({
      lang: "pl-PL",
      notesLang: "pl-PL",
    });
  });
});
