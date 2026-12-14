import { expect, test } from "vite-plus/test";

import { renderSummaryMarkdown, SPEAKER_TOKEN, storedSummary } from "./markdown.ts";
import type { MeetingSummaryV2, Speaker } from "./provider.ts";

const speakers: Speaker[] = [
  { id: "you", label: "You" },
  { id: "s1", label: "Speaker 1" },
  { id: "s2", label: "Speaker 2" },
];

const at = { evidence: [1] as [number], atMs: 0 };
const nothing: MeetingSummaryV2 = {
  version: 2,
  language: "en",
  title: null,
  tldr: "",
  decisions: [],
  actionItems: [],
  openQuestions: [],
  topics: [],
  dropped: 0,
  partial: false,
};

const summary: MeetingSummaryV2 = {
  ...nothing,
  tldr: "The hotfix ships today. Speaker 1 fixes the export and You review it.",
  decisions: [
    { ...at, text: "Ship 4.12.1 as a hotfix today." },
    { ...at, text: "Column reordering moves to next sprint." },
  ],
  actionItems: [
    { ...at, atMs: 754_000, owner: "s1", task: "Open the PR, as Speaker 2 asked.", due: "by 2 pm" },
    { ...at, owner: null, task: "Tell the support team.", due: null },
    { ...at, owner: "you", task: "Review the PR.", due: null },
  ],
  openQuestions: [{ ...at, text: "does the export need a migration" }],
  topics: [
    { title: "The export bug", start: 1, atMs: 3000, points: [] },
    { title: "Column reordering", start: 40, atMs: 3_725_000, points: [] },
  ],
};

test("renders every section with each speaker as a token written by code", () => {
  expect(renderSummaryMarkdown(summary, speakers)).toBe(
    [
      "The hotfix ships today. {{speaker:s1}} fixes the export and You review it.",
      "",
      "### Decisions",
      "",
      "- Ship 4.12.1 as a hotfix today.",
      "- Column reordering moves to next sprint.",
      "",
      "### Next Steps",
      "",
      "**{{speaker:you}}**",
      "- [00:00] Review the PR.",
      "",
      "**{{speaker:s1}}**",
      "- [12:34] Open the PR, as {{speaker:s2}} asked. — by 2 pm",
      "",
      "**Unassigned**",
      "- [00:00] Tell the support team.",
      "",
      "### Open Questions",
      "",
      "- Does the export need a migration.",
      "",
      "### Topics",
      "",
      "- [00:03] The export bug",
      "- [1:02:05] Column reordering",
      "",
    ].join("\n"),
  );
});

test("a rename needs no regeneration: tokens resolve to the current name", () => {
  const names = new Map([
    ["you", "You"],
    ["s1", "Anna"],
    ["s2", "Speaker 2"],
  ]);

  const renamed = renderSummaryMarkdown(summary, speakers).replace(SPEAKER_TOKEN, (_, id: string) =>
    names.get(id)!,
  );

  expect(renamed).toContain("**Anna**\n- [12:34] Open the PR");
  expect(renamed).toContain("as Speaker 2 asked");
  expect(renamed).not.toContain("{{speaker:");
});

test("a label is matched whole, so Speaker 1 is not found inside Speaker 12", () => {
  const many: Speaker[] = [
    { id: "s1", label: "Speaker 1" },
    { id: "s12", label: "Speaker 12" },
  ];
  const markdown = renderSummaryMarkdown(
    { ...nothing, tldr: "Speaker 12 and Speaker 1 agreed." },
    many,
  );

  expect(markdown).toBe("{{speaker:s12}} and {{speaker:s1}} agreed.\n");
});

test("English headings over Polish text, and empty sections left out", () => {
  const markdown = renderSummaryMarkdown(
    {
      ...nothing,
      tldr: "Przechodzimy na Wplatomat24.",
      actionItems: [{ ...at, owner: null, task: "Zadzwonić do Mirki", due: "do piątku" }],
    },
    speakers,
  );

  expect(markdown).toBe(
    "Przechodzimy na Wplatomat24.\n\n### Next Steps\n\n**Unassigned**\n- [00:00] Zadzwonić do Mirki. — do piątku\n",
  );
});

test("a due that says nothing is not printed", () => {
  const markdown = renderSummaryMarkdown(
    {
      ...nothing,
      actionItems: [
        { ...at, owner: "s1", task: "Send the contract.", due: '""' },
        { ...at, owner: "s1", task: "Call the venue.", due: "" },
      ],
    },
    speakers,
  );

  expect(markdown).toContain("- [00:00] Send the contract.\n- [00:00] Call the venue.");
  expect(markdown).not.toContain(" — ");
});

test("bullets read as sentences, and a word cased on purpose keeps its case", () => {
  const markdown = renderSummaryMarkdown(
    {
      ...nothing,
      decisions: ["iOS ships first", "the launch moves to Tuesday", "Ask “why now?”"].map(
        (text) => ({ text, evidence: at.evidence, atMs: at.atMs }),
      ),
      actionItems: [{ ...at, owner: "s1", task: "zadzwonić do Mirki (biuro)", due: null }],
    },
    speakers,
  );

  expect(markdown).toContain(
    "- iOS ships first.\n- The launch moves to Tuesday.\n- Ask “why now?”\n",
  );
  expect(markdown).toContain("- [00:00] Zadzwonić do Mirki (biuro).\n");
});

test("a meeting that settled nothing says so, and a partial summary says what is missing", () => {
  expect(renderSummaryMarkdown(nothing, speakers)).toBe(
    "No decisions, tasks or open questions were found.\n",
  );
  expect(
    renderSummaryMarkdown({ ...nothing, tldr: "The hotfix ships today.", partial: true }, speakers),
  ).toBe("The hotfix ships today.\n\nPart of the meeting could not be summarized.\n");
});

test("the stored summary has the rendered text, and each item keeps when it was said", () => {
  expect(storedSummary(summary, speakers)).toEqual({
    version: 2,
    tldr: "The hotfix ships today. {{speaker:s1}} fixes the export and You review it.",
    decisions: [
      { text: "Ship 4.12.1 as a hotfix today.", startMs: 0 },
      { text: "Column reordering moves to next sprint.", startMs: 0 },
    ],
    actionItems: [
      {
        owner: "s1",
        task: "Open the PR, as {{speaker:s2}} asked.",
        due: "by 2 pm",
        startMs: 754_000,
      },
      { owner: null, task: "Tell the support team.", due: null, startMs: 0 },
      { owner: "you", task: "Review the PR.", due: null, startMs: 0 },
    ],
    openQuestions: [{ text: "Does the export need a migration.", startMs: 0 }],
    topics: [
      { title: "The export bug", startMs: 3000 },
      { title: "Column reordering", startMs: 3_725_000 },
    ],
    partial: false,
  });
});

test("a stored due that says nothing is null, and one that names a speaker is a token", () => {
  const stored = storedSummary(
    {
      ...nothing,
      actionItems: [
        { ...at, owner: "s1", task: "send the contract", due: '""' },
        { ...at, owner: "s1", task: "Call the venue.", due: "" },
        { ...at, owner: null, task: "Book the room.", due: " before Speaker 2 leaves " },
      ],
      partial: true,
    },
    speakers,
  );

  expect(stored.actionItems.map(({ task, due }) => [task, due])).toEqual([
    ["Send the contract.", null],
    ["Call the venue.", null],
    ["Book the room.", "before {{speaker:s2}} leaves"],
  ]);
  expect(stored.partial).toBe(true);
});
