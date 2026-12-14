import assert from "node:assert/strict";
import { test } from "node:test";

import {
  renderSummaryMarkdown,
  storedSummary,
} from "../../../../packages/cleanup/src/summary/markdown.ts";
import { scoreMeeting, scoreSpeakers, scoreSummary, speakerLine } from "./meeting-score.mjs";

/** @import { Speaker } from "../../../../apps/desktop/src/shared/meetings.ts" */

const turn = (source, startMs, endMs, text) => ({ source, startMs, endMs, text });
const mic = (startMs, endMs, text) => ({ source: "mic", startMs, endMs, text });
const system = (startMs, endMs, text) => ({ source: "system", startMs, endMs, text });

// meeting-pl-doubletalk-turns.json, as scripts/fixtures.mjs generates it.
const turns = [
  turn(
    "system",
    500,
    5686,
    "Dobra, to lecimy. Pierwsze pytanie dotyczy wdrożenia nowej wersji aplikacji.",
  ),
  turn("system", 6286, 10141, "Czy zespół testowy skończył już sprawdzać aplikację mobilną?"),
  turn(
    "mic",
    11341,
    16154,
    "Tak, skończyli wczoraj wieczorem i nie znaleźli żadnych poważnych błędów.",
  ),
  turn(
    "system",
    17354,
    24166,
    "Świetnie, to super. Szybko poszło. W takim razie wypuszczamy nową wersję w czwartek po południu.",
  ),
  turn("mic", 19854, 23237, "Czekaj, w czwartek mam spotkanie z klientem."),
  turn(
    "system",
    25366,
    30715,
    "Dobrze, to przesuńmy wydanie na piątek rano, czyli o dziewiątej czasu polskiego.",
  ),
  turn("mic", 31915, 36017, "Piątek rano mi pasuje. Wyślę zaproszenie do całego zespołu."),
  turn(
    "system",
    37217,
    43703,
    "Jeszcze jedno. Marketing prosi o krótką notatkę dla klientów przed wydaniem, najlepiej do środy.",
  ),
  turn("mic", 40717, 43835, "Zapisuję, notatka dla klientów do środy."),
  turn("system", 45035, 49513, "Dzięki, to wszystko z mojej strony. Do usłyszenia w piątek."),
  turn("mic", 50013, 52041, "Dzięki, do usłyszenia."),
];
const systemTexts = (...indexes) => indexes.map((index) => turns[index]?.text);

// The final mic lines of a run with the gate on.
const afterFix = [
  mic(11300, 16100, "Tak, skończyli wczoraj wieczorem i nie znaleźli żadnych poważnych błędów."),
  mic(19620, 22900, "Czekaj, czwartek mam spotkanie z klientem."),
  mic(31540, 35540, "Piątek rano mi pasuje. Wyślę zaproszenie do całego zespołu."),
  mic(40500, 43860, "Zapisuję notatka dla klientów do środy."),
  mic(49780, 51540, "Dzięki, do usłyszenia."),
];

test("a clean run keeps the user's words and has no echo or stray words", () => {
  assert.deepEqual(scoreMeeting(turns, afterFix), {
    userTurns: 5,
    userWords: { kept: 34, total: 35 },
    doubleTalkWords: { kept: 12, total: 13 },
    userTurnsLost: [],
    echoKept: [],
    echoWords: 0,
    strayWords: 0,
  });
});

test("decomposed Unicode scores like composed text", () => {
  const decomposed = afterFix.map((line) => ({ ...line, text: line.text.normalize("NFD") }));
  assert.deepEqual(scoreMeeting(turns, decomposed), scoreMeeting(turns, afterFix));
});

test("the run before the fix scores all six echoed system turns, merged lines included", () => {
  const beforeFix = [
    mic(
      500,
      10260,
      "Dobra, to lecimy. Pierwsze pytanie dotyczy wdrożenia nowej wersji aplikacji. Czy zespół testowy skończył już sprawdzać aplikację mobilną?",
    ),
    mic(11140, 16100, "Tak, skończyli wczoraj wieczorem i nie znaleźli żadnych poważnych błędów."),
    mic(
      17380,
      30820,
      "Świetnie, to super. Szybko poszukaj, w takim czasie jak mam uszczękanie z wylicznym. popołudniu. Dobrze, to przesuńmy wydanie na piątek rano, czyli o 9 czasu polskiego.",
    ),
    mic(31700, 36020, "5 rano mi pasuje. Wyślę zaproszenie do całego zespołu."),
    mic(
      36980,
      43620,
      "Jeszcze jedno. Marketing prosi o krótką notatkę dla klienta przed wydaniem notatkę dla jakiejś doświadczeń.",
    ),
    mic(
      44900,
      51460,
      "Dzięki, to wszystko z mojej strony. Do usłyszenia w piątek. Dzięki, do usłyszenia.",
    ),
  ];
  const score = scoreMeeting(turns, beforeFix);
  assert.deepEqual(score.echoKept, systemTexts(0, 1, 3, 5, 7, 9));
  assert.deepEqual(score.userTurnsLost, [turns[4]?.text, turns[8]?.text]);
  assert.deepEqual(score.userWords, { kept: 24, total: 35 });
  assert.deepEqual(score.doubleTalkWords, { kept: 3, total: 13 });
  assert.equal(score.echoWords, 55);
  assert.equal(score.strayWords, 67);
});

test("a word heard seconds before the user says it is stray, not the user's", () => {
  const routeAsSpeakers = [
    mic(11140, 16100, "Tak, skończyli wczoraj wieczorem i nie znaleźli żadnych poważnych błędów."),
    mic(20900, 24420, "czasie jak mam uszczękanie z wylicznym. popołudniu."),
    mic(27460, 27860, "piątek"),
    mic(31700, 36020, "5 rano mi pasuje. Wyślę zaproszenie do całego zespołu."),
    mic(41860, 43620, "notatkę dla jakiejś doświadczeń."),
    mic(49780, 51460, "Dzięki, do usłyszenia."),
  ];
  const score = scoreMeeting(turns, routeAsSpeakers);
  assert.deepEqual(score.userWords, { kept: 23, total: 35 });
  assert.deepEqual(score.doubleTalkWords, { kept: 2, total: 13 });
  assert.deepEqual(score.echoKept, systemTexts(7));
  assert.equal(score.echoWords, 2);
  assert.equal(score.strayWords, 11);
});

test("words the user and the other side both said go to the user", () => {
  const tie = afterFix.with(3, mic(40420, 43860, "Zapisuje, notatka dla klienta do środy."));
  const score = scoreMeeting(turns, tie);
  assert.deepEqual(score.echoKept, []);
  assert.equal(score.echoWords, 0);
  assert.deepEqual(score.userWords, { kept: 32, total: 35 });
});

test("system lines are not scored", () => {
  const systemLines = [
    system(
      500,
      8100,
      "Dobra, to lecimy. Pierwsze pytanie dotyczy wdrożenia nowej wersji aplikacji. Czy zespół testowy skończył już",
    ),
    system(8100, 10180, "sprawdzać aplikację mobilną?"),
    system(
      17380,
      24340,
      "Świetnie, to super, szybko poszło. W takim razie wypuszczamy nową wersję w czwartek po południu.",
    ),
    system(25140, 30820, "Dobrze, to przesuńmy wydanie na 5 rano, czyli o 9 czasu polskiego."),
    system(
      36900,
      43780,
      "Jeszcze jedno, marketing prosi o krótko notatkę dla klientów przed wydaniem, najlepiej do środy.",
    ),
    system(44740, 49060, "Dzięki to wszystko z mojej strony. Do usłyszenia w piątek."),
  ];
  assert.deepEqual(
    scoreMeeting(turns, [...afterFix, ...systemLines]),
    scoreMeeting(turns, afterFix),
  );
});

test("echo that runs on in the user's own line counts as echo and stray", () => {
  const merged = afterFix.with(0, mic(11300, 24100, `${turns[2]?.text} ${turns[3]?.text}`));
  const score = scoreMeeting(turns, merged);
  assert.deepEqual(score.echoKept, systemTexts(3));
  assert.equal(score.echoWords, 15);
  assert.equal(score.strayWords, 15);
  assert.deepEqual(score.userTurnsLost, []);
});

test("echo that leads into the user's line counts as echo and keeps the user's words", () => {
  const lead = afterFix.with(
    0,
    mic(500, 16100, `${turns[0]?.text} ${turns[1]?.text} ${turns[2]?.text}`),
  );
  const score = scoreMeeting(turns, lead);
  assert.deepEqual(score.echoKept, systemTexts(0, 1));
  assert.equal(score.echoWords, 18);
  assert.deepEqual(score.userWords, { kept: 34, total: 35 });
});

test("a lost repeat-back turn stays lost when the echo it repeats is kept", () => {
  const echoInstead = afterFix.with(3, mic(37217, 43703, turns[7]?.text ?? ""));
  const score = scoreMeeting(turns, echoInstead);
  assert.deepEqual(score.userTurnsLost, [turns[8]?.text]);
  assert.deepEqual(score.doubleTalkWords, { kept: 6, total: 13 });
  assert.deepEqual(score.echoKept, systemTexts(7));
});

test("a user turn heard twice counts once", () => {
  const twice = [...afterFix, mic(50500, 52000, "Dzięki, do usłyszenia.")];
  const score = scoreMeeting(turns, twice);
  assert.deepEqual(score.userWords, { kept: 34, total: 35 });
  assert.equal(score.strayWords, 3);
});

test("one word the user shares with the other side is not echo", () => {
  const repeatBack = [
    turn("system", 500, 2752, "Can we move the launch to March 12th?"),
    turn("mic", 3252, 5479, "March 12th works for me."),
  ];
  const score = scoreMeeting(repeatBack, [mic(3200, 5520, "The 12th of March works for me.")]);
  assert.deepEqual(score.echoKept, []);
  assert.equal(score.strayWords, 2);
  assert.deepEqual(score.userWords, { kept: 5, total: 5 });
});

const said = (speaker, source, startMs, endMs) => ({ speaker, source, startMs, endMs, text: "" });
const heard = (speakerId, startMs, endMs, text) => ({
  source: "system",
  speakerId,
  startMs,
  endMs,
  text,
});

const callTurns = [
  said("You", "mic", 0, 1000),
  said("Anna", "system", 1000, 5000),
  said("Speaker 2", "system", 5000, 9000),
  said("Anna", "system", 9000, 12000),
];
const cleanCall = [
  { source: "mic", speakerId: "you", startMs: 0, endMs: 1000, text: "Hello there." },
  heard("s1", 1000, 4500, "We ship the hotfix today."),
  heard("s2", 4500, 9000, "Fine by me."),
  heard("s1", 9000, 12000, "And the notes go out."),
];

test("a clean two-speaker run keeps every word in its speaker's cluster", () => {
  assert.deepEqual(scoreSpeakers(callTurns, cleanCall, []), {
    expected: 2,
    found: 2,
    rightClusterWords: { kept: 13, total: 13 },
    clusters: {
      s1: { speaker: "Anna", words: { Anna: 10 } },
      s2: { speaker: "Speaker 2", words: { "Speaker 2": 3 } },
    },
    names: { right: [], wrong: [], missing: [] },
  });
});

test("one speaker split across two clusters finds an extra speaker and keeps every word", () => {
  const split = cleanCall.with(3, heard("s3", 9000, 12000, "And the notes go out."));
  const score = scoreSpeakers(callTurns, split, []);
  assert.equal(score.expected, 2);
  assert.equal(score.found, 3);
  assert.deepEqual(score.rightClusterWords, { kept: 13, total: 13 });
  assert.equal(score.clusters.s3?.speaker, "Anna");
});

test("two voices merged into one cluster lose the minority voice's words", () => {
  const merged = cleanCall.with(2, heard("s1", 4500, 9000, "Fine by me."));
  const score = scoreSpeakers(callTurns, merged, []);
  assert.equal(score.found, 1);
  assert.deepEqual(score.rightClusterWords, { kept: 10, total: 13 });
  assert.deepEqual(score.clusters, {
    s1: { speaker: "Anna", words: { Anna: 10, "Speaker 2": 3 } },
  });
});

test("a segment with no speaker forms no cluster but its words count", () => {
  const unassigned = cleanCall.with(2, heard(null, 4500, 9000, "Fine by me."));
  const score = scoreSpeakers(callTurns, unassigned, []);
  assert.equal(score.found, 1);
  assert.deepEqual(score.rightClusterWords, { kept: 10, total: 13 });
});

test("mic segments are not scored", () => {
  const echo = { source: "mic", speakerId: "s2", startMs: 1000, endMs: 5000, text: "We ship it." };
  assert.deepEqual(
    scoreSpeakers(callTurns, [...cleanCall, echo], []),
    scoreSpeakers(callTurns, cleanCall, []),
  );
});

const namedTurns = [
  said("Anna", "system", 0, 1000),
  said("Łucja Wójcik", "system", 1000, 2000),
  said("Speaker 3", "system", 2000, 3000),
  said("Anna", "system", 3000, 4000),
];
const namedSegments = [
  heard("s1", 0, 1000, "one"),
  heard("s2", 1000, 2000, "two"),
  heard("s3", 2000, 3000, "three"),
  heard("s4", 3000, 4000, "four"),
];
const naming = (name) =>
  name === null ? { kind: "unnamed" } : { kind: "auto", name, personId: null, reasons: [] };
const named = (names) =>
  scoreSpeakers(
    namedTurns,
    namedSegments,
    Object.entries(names).map(
      ([id, name]) => /** @type {Speaker} */ ({ id, label: id, naming: naming(name) }),
    ),
  ).names;

test("a suggested, automatic or confirmed name is scored, and a suggested one is marked", () => {
  const speakers = /** @type {Speaker[]} */ ([
    {
      id: "s1",
      label: "Speaker 1",
      naming: { kind: "suggested", name: "Anna", personId: null, reasons: [] },
    },
    {
      id: "s2",
      label: "Speaker 2",
      naming: { kind: "auto", name: "Łucja Wójcik", personId: "p1", reasons: [] },
    },
    {
      id: "s3",
      label: "Speaker 3",
      naming: { kind: "suggested", name: "Bob", personId: null, reasons: [] },
    },
    { id: "s4", label: "Speaker 4", naming: { kind: "confirmed", name: "Anna", personId: "p2" } },
  ]);
  assert.deepEqual(scoreSpeakers(namedTurns, namedSegments, speakers).names, {
    right: ["s1: Anna (suggested)", "s2: Łucja Wójcik", "s4: Anna"],
    wrong: ["s3: Bob (suggested), expected none"],
    missing: [],
  });
});

const line = (given) =>
  speakerLine(/** @type {Speaker} */ ({ id: "s1", label: "Speaker 1", naming: given }));

test("a speaker's line shows its name, marks a suggested one, and falls back to the label", () => {
  assert.equal(line({ kind: "unnamed" }), "s1: Speaker 1");
  assert.equal(line(naming("Anna")), "s1: Anna");
  assert.equal(line({ kind: "confirmed", name: " Anna ", personId: null }), "s1: Anna");
  assert.equal(
    line({ kind: "suggested", name: "Anna", personId: null, reasons: [] }),
    "s1: Anna (suggested)",
  );
});

test("a name matching the cluster's speaker is right, ignoring case, accents and spaces", () => {
  assert.deepEqual(named({ s1: "Anna", s2: " łucja wojcik " }), {
    right: ["s1: Anna", "s2: łucja wojcik"],
    wrong: [],
    missing: [],
  });
});

test("a name that differs, or one where none was expected, is wrong", () => {
  assert.deepEqual(named({ s3: "Bob", s4: "Kate", s9: "Zed" }), {
    right: [],
    wrong: ["s3: Bob, expected none", "s4: Kate, expected Anna", "s9: Zed, expected none"],
    missing: [],
  });
});

test("an unnamed speaker or a blank name is missing only where a name was expected", () => {
  assert.deepEqual(named({ s1: null, s2: "  ", s3: "", s9: null }), {
    right: [],
    wrong: [],
    missing: ["s1: expected Anna", "s2: expected Łucja Wójcik"],
  });
});

const key = {
  decisions: [
    { id: "d1", mustMention: [["4.12.1", "hotfix"], ["today"]] },
    { id: "d2", mustMention: [["quot"], ["bom", "utf-8"]] },
    { id: "d3", mustMention: [["wdrożenie"], ["piątek"]] },
  ],
  actions: [
    { id: "a1", owner: "Anna", mustMention: [["test"], ["by 2", "2 pm"]] },
    { id: "a2", owner: "You", mustMention: [["deploy"]] },
    { id: "a3", owner: "Speaker 1", mustMention: [["marta", "support"]] },
    { id: "a4", owner: "Unassigned", mustMention: [["łukasz"]] },
  ],
};
const summary = `Overview of the call.

### Decisions
- Ship the hotfix today.
- Quote CSV fields again.
- Wdrozenie przesuniete na piatek.

### Next Steps
**{{speaker:s1}}**
- Add a regression test and open the PR by 2 pm.
**{{speaker:you}}**
- Tell Marta in support the fix ships today.
**Unassigned**
- Zadzwonic do Lukasza.
- Ask support about Marta's tickets.
`;
const speakerOf = (id) => ({ you: "You", s1: "Anna" })[id];

test("a summary scores decisions, actions and owners against the key", () => {
  assert.deepEqual(scoreSummary(key, summary, speakerOf), {
    decisions: { kept: 2, total: 3 },
    actions: { kept: 3, total: 4 },
    owners: { kept: 2, total: 4 },
    missed: ["d2", "a2"],
    wrongOwner: ["a3: You|Unassigned"],
  });
});

test("an action under a speaker token's heading is owned by that token's speaker", () => {
  const score = scoreSummary({ decisions: [], actions: [key.actions[0]] }, summary, speakerOf);
  assert.deepEqual(score.owners, { kept: 1, total: 1 });
  const unmapped = scoreSummary({ decisions: [], actions: [key.actions[0]] }, summary, () => "Bob");
  assert.deepEqual(unmapped.wrongOwner, ["a1: Bob"]);
});

test("a heading with more than one speaker token stays as written", () => {
  const shared = "### Next Steps\n**{{speaker:s1}} and {{speaker:you}}**\n- Deploy it.\n";
  assert.deepEqual(scoreSummary(key, shared, speakerOf).wrongOwner, [
    "a2: {{speaker:s1}} and {{speaker:you}}",
  ]);
});

test("a structured summary scores as its markdown did", () => {
  /** @type {import("../../../../packages/cleanup/src/summary/provider.ts").MeetingSummaryV2} */
  const structured = {
    version: 2,
    language: "en",
    title: null,
    tldr: "Speaker 1 ships the hotfix today.",
    decisions: [
      { evidence: [1], atMs: 0, text: "ship the hotfix today" },
      { evidence: [4], atMs: 61_000, text: "Wdrożenie przesunięte na piątek." },
    ],
    actionItems: [
      { evidence: [2], atMs: 5000, owner: "s1", task: "add a regression test", due: "by 2 pm" },
      { evidence: [3], atMs: 9000, owner: "you", task: "Tell Speaker 2 in support.", due: '""' },
      { evidence: [5], atMs: 725_000, owner: null, task: "Order the cables.", due: null },
      { evidence: [6], atMs: 3_725_000, owner: "s2", task: "Zadzwonić do Łukasza.", due: null },
    ],
    openQuestions: [{ evidence: [1], atMs: 0, text: "Does the export need a migration?" }],
    topics: [{ title: "The hotfix", start: 1, atMs: 0, points: [] }],
    dropped: 0,
    partial: true,
  };
  const speakers = [
    { id: "you", label: "You" },
    { id: "s1", label: "Speaker 1" },
    { id: "s2", label: "Speaker 2" },
  ];
  const scored = {
    decisions: [
      { id: "d1", mustMention: [["hotfix"], ["today"]] },
      { id: "d2", mustMention: [["wdrożenie"], ["piątek"]] },
      { id: "d3", mustMention: [["migration"]] },
    ],
    actions: [
      { id: "a1", owner: "Anna", mustMention: [["test"], ["by 2", "2 pm"]] },
      { id: "a2", owner: "Anna", mustMention: [["support"]] },
      // Matched only by the time the action was said, 12:05.
      { id: "a3", owner: "Unassigned", mustMention: [["cables"], ["12"]] },
      { id: "a4", owner: "Unassigned", mustMention: [["łukasz"]] },
      { id: "a5", owner: "You", mustMention: [["deploy"]] },
    ],
  };
  const fromMarkdown = scoreSummary(scored, renderSummaryMarkdown(structured, speakers), speakerOf);

  assert.deepEqual(fromMarkdown, {
    decisions: { kept: 2, total: 3 },
    actions: { kept: 4, total: 5 },
    owners: { kept: 2, total: 5 },
    missed: ["d3", "a5"],
    wrongOwner: ["a2: You", "a4: {{speaker:s2}}"],
  });
  assert.deepEqual(
    scoreSummary(scored, storedSummary(structured, speakers), speakerOf),
    fromMarkdown,
  );
});
