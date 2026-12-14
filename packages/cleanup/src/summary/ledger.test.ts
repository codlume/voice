import { describe, expect, test } from "vite-plus/test";

import {
  addDecisions,
  applyPart,
  candidatePairs,
  type Checked,
  describeLedger,
  dropChanged,
  dropConfirmed,
  dropHandedOver,
  handOver,
  dropRecapped,
  dropMoved,
  dropRevised,
  dropPutBackOn,
  dropRestated,
  dropSettledQuestions,
  keepOpen,
  emptyLedger,
  type Found,
  type FoundTask,
  sameItem,
  sections,
  type Ledger,
} from "./ledger.ts";
import type { NumberedLine } from "./lines.ts";

let line = 0;
/** Each item cites a line of its own unless told otherwise. */
const found = (text: string, ...evidence: number[]): Found => ({
  text,
  evidence: evidence.length > 0 ? (evidence as [number, ...number[]]) : [++line],
});
const task = (owner: string | null, text: string, ...evidence: number[]): FoundTask => ({
  ...found(text, ...evidence),
  owner,
  due: null,
});

const part = (fields: Partial<Checked>): Checked => ({
  decisions: [],
  tasks: [],
  questions: [],
  ...fields,
});

const after = (...parts: Checked[]): Ledger =>
  parts.reduce<Ledger>((ledger, next, index) => applyPart(ledger, index + 1, next), emptyLedger);

/** Lines a second apart, with a longer pause before the lines given. */
const spoken = (count: number, pauses: Record<number, number> = {}): NumberedLine[] => {
  let startMs = 0;
  return Array.from({ length: count }, (_, index) => {
    startMs += pauses[index + 1] ?? 1_000;
    return { ref: index + 1, speaker: "s1", label: "Speaker 1", startMs, text: "Right." };
  });
};

const label = (owner: string | null) =>
  owner === "s1" ? "Speaker 1" : owner ? "You" : "Unassigned";

describe("applyPart", () => {
  test("a task repeated under another owner stays until the hand-over rule, and is never a pair", () => {
    const ledger = after(
      part({ tasks: [task("s1", "Send the press kit to Emberfield.")] }),
      part({ tasks: [task("you", "Send the press kit to Emberfield today.")] }),
    );

    expect(ledger.tasks).toHaveLength(2);
    expect(candidatePairs(ledger)).toEqual([]);
    expect(dropHandedOver(ledger).tasks.map(({ owner }) => owner)).toEqual(["you"]);
  });

  test("an item is under the stretch it was first said in, and a stretch with none is left out", () => {
    const ledger = after(
      part({
        decisions: [found("Hosting moves to Brookfield.", 64)],
        tasks: [task("s1", "Send the contract to the lawyer.", 30)],
      }),
      part({ questions: [found("Is the add-on paid?", 61)] }),
    );

    expect(sections(ledger, spoken(80), [24, 44, 59])).toEqual([
      { start: 25, decisions: [], others: ["Send the contract to the lawyer."] },
      { start: 60, decisions: ["Hosting moves to Brookfield."], others: ["Is the add-on paid?"] },
    ]);
  });

  test("a stretch with more decisions than a heading names is cut at the longest pause between two of them", () => {
    const ledger = after(
      part({
        decisions: [
          found("Hosting moves to Brookfield.", 10),
          found("The contract is two years.", 30),
          found("The offsite is in Tamsford.", 50),
        ],
        tasks: [task("s1", "Book the offsite venue.", 45)],
      }),
    );

    expect(sections(ledger, spoken(60, { 5: 9_000, 40: 6_000, 48: 3_000 }), [])).toEqual([
      {
        start: 1,
        decisions: ["Hosting moves to Brookfield.", "The contract is two years."],
        others: [],
      },
      {
        start: 40,
        decisions: ["The offsite is in Tamsford."],
        others: ["Book the offsite venue."],
      },
    ]);
  });

  test("a ruling found after the parts were read does not cut its stretch", () => {
    const ledger = addDecisions(
      after(
        part({
          decisions: [
            found("Hosting moves to Brookfield.", 10),
            found("The contract is two years.", 30),
          ],
        }),
      ),
      [{ ...found("The old host gets notice in March.", 50), ruling: true }],
    );

    expect(sections(ledger, spoken(60, { 40: 6_000 }), [])).toEqual([
      {
        start: 1,
        decisions: [
          "Hosting moves to Brookfield.",
          "The contract is two years.",
          "The old host gets notice in March.",
        ],
        others: [],
      },
    ]);
  });
});

describe("items that cite a common line", () => {
  test("are one item when half of the shorter one's words are in the other, and keep the fuller text", () => {
    const ledger = after(
      part({ decisions: [found("Hosting moves to Wrzos.", 12)] }),
      part({
        decisions: [
          found("We sign a two-year hosting contract with Wrzos for 6400 a month.", 12, 14),
        ],
        questions: [
          found("Is the add-on paid?", 40),
          found("Will the add-on be paid or free?", 40, 41),
        ],
      }),
    );

    expect(ledger.decisions.map(({ text, evidence }) => [text, evidence])).toEqual([
      ["We sign a two-year hosting contract with Wrzos for 6400 a month.", [12, 14]],
    ]);
    expect(ledger.questions).toHaveLength(1);
  });

  test("stay apart when they say different things: one recap line names several tasks", () => {
    const ledger = after(
      part({
        tasks: [
          task("s1", "Collect five pilot clinics for the beta.", 80),
          task("s1", "Send the email about the end of desktop support.", 80),
          task("you", "Collect five pilot clinics for the beta.", 80),
        ],
      }),
    );

    expect(ledger.tasks).toHaveLength(3);
  });

  test("a merged task keeps the deadline either mention gave, and the earliest lines", () => {
    const ledger = after(
      part({ tasks: [{ ...task("you", "Send the SMS migration plan.", 7), due: "by Friday" }] }),
      part({ tasks: [task("you", "Send the SMS migration plan to Mirka.", 7, 90, 91, 92)] }),
    );

    expect(ledger.tasks.map(({ text, due, evidence }) => [text, due, evidence])).toEqual([
      ["Send the SMS migration plan to Mirka.", "by Friday", [7, 90, 91]],
    ]);
  });
});

test("a question the meeting went on to decide is not open", () => {
  const ledger = dropSettledQuestions(
    after(
      part({
        questions: [found("Does hosting move to Wrzos?"), found("Is the add-on paid?")],
      }),
      part({ decisions: [found("Hosting does move to Wrzos on a two-year contract.")] }),
    ),
  );

  expect(ledger.questions.map(({ text }) => text)).toEqual(["Is the add-on paid?"]);
});

test("the notes for the TL;DR name owners by label and carry deadlines", () => {
  const ledger = after(
    part({
      decisions: [found("Hosting moves to Wrzos.")],
      tasks: [
        { ...task("s1", "Send the contract to the lawyer."), due: "by Wednesday" },
        task(null, "Book a room."),
      ],
      questions: [found("Is the add-on paid?")],
    }),
  );

  expect(describeLedger(ledger, label)).toBe(
    [
      "Decisions:",
      "- Hosting moves to Wrzos.",
      "Tasks:",
      "- Speaker 1: Send the contract to the lawyer. (by Wednesday)",
      "- Unassigned: Book a room.",
      "Open questions:",
      "- Is the add-on paid?",
    ].join("\n"),
  );
});

test("two decisions read from the same single line are one decision in two sentences", () => {
  const ledger = after(
    part({
      decisions: [
        found("Hosting moves to Northpeak for two years.", 7),
        found("The Cloudbase contract is not renewed.", 7),
        found("The launch is on March 16.", 7, 9),
      ],
    }),
  );
  expect(ledger.decisions.map(({ text, evidence }) => ({ text, evidence }))).toEqual([
    {
      text: "Hosting moves to Northpeak for two years. The Cloudbase contract is not renewed.",
      evidence: [7],
    },
    { text: "The launch is on March 16.", evidence: [7, 9] },
  ]);
});

const unparked = () => false;

describe("a matter the meeting leaves open", () => {
  const venue = {
    text: "Let's leave the venue open and come back to it next week.",
    subject: "venue",
    evidence: [20] as [number],
  };
  test("is an open question, and what was filed as decided around it is not a decision", () => {
    const ledger = keepOpen(
      after(
        part({
          decisions: [
            found("We book the venue by the river.", 14),
            found("The catering is booked for Thursday.", 15),
            found("The venue gets a coffee cart.", 80),
          ],
        }),
      ),
      [venue],
      unparked,
    );
    expect(ledger.decisions.map(({ text }) => text)).toEqual([
      "The catering is booked for Thursday.",
      "The venue gets a coffee cart.",
    ]);
    expect(ledger.questions.map(({ text, evidence }) => ({ text, evidence }))).toEqual([
      { text: venue.text, evidence: [20] },
    ]);
  });

  test("a question already written on the subject stands for it", () => {
    const ledger = keepOpen(
      after(part({ questions: [found("Which venue do we book?", 21)] })),
      [venue],
      () => true,
    );
    expect(ledger.questions.map(({ text }) => text)).toEqual(["Which venue do we book?"]);
  });

  test("a question asked elsewhere stands for it only when it names the whole subject", () => {
    const vendor = {
      text: "Print vendor, waiting for the quote.",
      subject: "vendor print",
      evidence: [90] as [number],
    };
    const kept = (question: string) =>
      keepOpen(
        after(part({ questions: [found(question, 12)] })),
        [vendor],
        () => true,
      ).questions.map(({ text }) => text);
    expect(kept("Does the print shop open on Saturdays?")).toEqual([
      "Does the print shop open on Saturdays?",
      vendor.text,
    ]);
    expect(kept("Which print vendor do we use?")).toEqual(["Which print vendor do we use?"]);
  });

  test("any other question stays only where the meeting parked it", () => {
    const ledger = keepOpen(
      after(
        part({
          questions: [
            found("How many tickets came in last month?", 5),
            found("Who signs off the catering budget?", 40),
          ],
        }),
      ),
      [venue],
      ({ evidence }) => evidence.includes(40),
    );
    expect(ledger.questions.map(({ text }) => text)).toEqual([
      "Who signs off the catering budget?",
      venue.text,
    ]);
  });

  test("a question on its subject the meeting answered does not stand for it", () => {
    const ledger = keepOpen(
      after(part({ questions: [found("How far along is the venue search?", 12)] })),
      [venue],
      unparked,
    );
    expect(ledger.questions.map(({ text }) => text)).toEqual([venue.text]);
  });
});

test("words that differ only in their ending are one word", () => {
  expect(sameItem("Wyślę umowę w piątek.", "Wysłać umowy do piątku do prawnika.")).toBe(true);
  expect(sameItem("Sign the contract.", "Sign the contact form.")).toBe(false);
});

describe("sameItem", () => {
  test.each([
    ["Send the SMS migration plan to Mirka.", "Send the SMS migration plan to Mirka by Friday."],
    ["Ship the hotfix today.", "We will ship the hotfix today"],
    [
      "Wyślij dokumenty do Wplatomat24.",
      "Wyślij wszystkie dokumenty do Wplatomat24 do poniedziałku.",
    ],
  ])("%j repeats %j", (a, b) => {
    expect(sameItem(a, b)).toBe(true);
  });

  test.each([
    ["Send the contract to Ansel by Friday.", "Send the invoice to Mirka by Friday."],
    ["The iOS app ships on Thursday.", "The Android app ships on Thursday."],
    ["We will use Coinbridge for EU payments.", "We will use Zenpay for Polish payments."],
    ["Hire two backend engineers in Q3.", "Hire two frontend engineers in Q3."],
    [
      "Review the design doc for onboarding by Friday.",
      "Review the design doc for checkout by Friday.",
    ],
    ["Call Quillmark on Monday.", "Call Quillmark on Friday."],
    ["Ship the hotfix today.", "Write the hotfix release notes."],
  ])("%j is not %j", (a, b) => {
    expect(sameItem(a, b)).toBe(false);
  });
});

describe("applyPart near misses", () => {
  test("distinct decisions and tasks in one part all stay, owners included", () => {
    const ledger = after(
      part({
        decisions: [
          found("The iOS app ships on Thursday."),
          found("The Android app ships on Thursday."),
        ],
        tasks: [
          task("you", "Send the contract to Ansel by Friday."),
          task("you", "Send the invoice to Mirka by Friday."),
          task("s1", "Review the design doc for onboarding by Friday."),
          task("you", "Review the design doc for onboarding by Friday."),
        ],
      }),
    );

    expect(ledger.decisions).toHaveLength(2);
    expect(ledger.tasks.map(({ owner, text }) => [owner, text])).toEqual([
      ["you", "Send the contract to Ansel by Friday."],
      ["you", "Send the invoice to Mirka by Friday."],
      ["s1", "Review the design doc for onboarding by Friday."],
      ["you", "Review the design doc for onboarding by Friday."],
    ]);
  });

  test("a repeat keeps its fuller wording wherever it was said", () => {
    const ledger = after(
      part({ tasks: [task("you", "Send the SMS migration plan by Friday.")] }),
      part({
        decisions: [found("Quillmark replaces Textaro.")],
        tasks: [task("you", "Send the SMS migration plan.")],
      }),
      part({ decisions: [found("Quillmark replaces Textaro for SMS.")] }),
    );

    expect(ledger.tasks.map((item) => [item.part, item.text])).toEqual([
      [2, "Send the SMS migration plan by Friday."],
    ]);
    expect(ledger.decisions.map((decision) => [decision.part, decision.text])).toEqual([
      [3, "Quillmark replaces Textaro for SMS."],
    ]);
  });
});

describe("reconcile", () => {
  const ledger = after(
    part({
      decisions: [
        found("No FleetCon booth this year."),
        found("Quillmark Messaging replaces Textaro."),
      ],
    }),
    part({
      decisions: [
        found("A small FleetCon booth, capped at eighteen thousand."),
        found("Annual plans stay two months free."),
      ],
    }),
  );

  test("pairs only same-kind items from different parts that share two subject words", () => {
    const pairs = candidatePairs(ledger);

    expect(pairs.map(({ id, earlier, later }) => [id, earlier.text, later.text])).toEqual([
      [
        "P1",
        "No FleetCon booth this year.",
        "A small FleetCon booth, capped at eighteen thousand.",
      ],
    ]);
  });

  test("drops only the earlier item of a confirmed pair", () => {
    const pairs = candidatePairs(ledger);

    expect(dropConfirmed(ledger, pairs, new Set()).decisions).toHaveLength(4);
    expect(dropConfirmed(ledger, pairs, new Set(["P1"])).decisions.map(({ text }) => text)).toEqual(
      [
        "Quillmark Messaging replaces Textaro.",
        "A small FleetCon booth, capped at eighteen thousand.",
        "Annual plans stay two months free.",
      ],
    );
  });
});

test("an item kept by one yes is not dropped by another, so a wrong yes cannot remove both wordings", () => {
  const ledger = after(
    part({
      decisions: [
        found("We move hosting to Wrzos on a two-year contract.", 10),
        found(
          "Paying Serwonet double for two months until March is acceptable while the migration of every customer database runs.",
          20,
        ),
      ],
    }),
    part({
      decisions: [found("Hosting: Wrzos, two-year contract, Serwonet ends in March.", 90)],
    }),
  );
  const pairs = candidatePairs(ledger);
  expect(
    pairs.map(({ earlier, later, dropOnYes }) => [earlier.ref, later.ref, dropOnYes.ref]),
  ).toEqual([
    ["D1", "D3", "D1"],
    ["D2", "D3", "D3"],
  ]);

  const texts = dropConfirmed(ledger, pairs, new Set(["P1", "P2"])).decisions.map(
    ({ text }) => text,
  );

  expect(texts).toEqual([
    "Paying Serwonet double for two months until March is acceptable while the migration of every customer database runs.",
    "Hosting: Wrzos, two-year contract, Serwonet ends in March.",
  ]);
});

const sevenDecisions = (variant: string) =>
  Array.from({ length: 7 }, (_, index) => found(`Budget line ${index} for Quillmark ${variant}.`));

test("pairs are asked about up to the limit", () => {
  const ledger = after(
    part({ decisions: [...sevenDecisions("held"), found("Quillmark budget line 0 is held.")] }),
    part({ decisions: sevenDecisions("raised") }),
  );

  const pairs = candidatePairs(ledger);

  expect(pairs).toHaveLength(10);
  expect(candidatePairs(ledger, [], 4)).toHaveLength(6);
});

test("a repeat is asked about and a yes drops the shorter; two owners' tasks are not asked about", () => {
  const ledger = after(
    part({
      decisions: [
        found("Move SMS to Quillmark Messaging on a one-year contract at 0.6 cents."),
        found("Quillmark Messaging is used for SMS."),
      ],
      tasks: [
        task("s1", "Draft the Quillmark migration plan."),
        task("you", "Review the Quillmark migration plan."),
      ],
    }),
  );

  const pairs = candidatePairs(ledger);

  expect(pairs.map(({ dropOnYes }) => dropOnYes.text)).toEqual([
    "Quillmark Messaging is used for SMS.",
  ]);
  expect(dropConfirmed(ledger, pairs, new Set(["P1"])).decisions.map(({ text }) => text)).toEqual([
    "Move SMS to Quillmark Messaging on a one-year contract at 0.6 cents.",
  ]);
  expect(dropHandedOver(ledger).tasks).toHaveLength(2);
});

test("the telling that stays after a merge is cited from where the item was first said", () => {
  const ledger = after(
    part({
      decisions: [
        found("Parkside Payments is used for the shop.", 12),
        found("Move the shop to Parkside Payments on a two-year contract from March.", 80),
      ],
    }),
  );
  const pairs = candidatePairs(ledger);

  expect(ledger.decisions).toHaveLength(2);
  expect(dropConfirmed(ledger, pairs, new Set(["P1"])).decisions).toMatchObject([
    {
      text: "Move the shop to Parkside Payments on a two-year contract from March.",
      evidence: [12, 80],
    },
  ]);
});

test("a task someone else says they take over is theirs; a different task of the first owner stays", () => {
  const ledger = after(
    part({
      tasks: [
        task("s1", "Call Odeta to hear what she needs.", 10),
        task("s1", "Send Odeta the repair plan on Friday.", 12),
      ],
    }),
    part({ tasks: [task("you", "Call Odeta tomorrow morning about the repair plan.", 90)] }),
  );
  const names = ({ tasks }: typeof ledger) => tasks.map(({ owner, text }) => [owner, text]);

  // Without a line that says so, two calls to one person are two tasks.
  expect(dropHandedOver(ledger).tasks).toHaveLength(3);
  // Another verb on the same name is another task for that client.
  expect(names(dropHandedOver(ledger, (later) => (later.owner === "you" ? "" : null)))).toEqual([
    ["s1", "Send Odeta the repair plan on Friday."],
    ["you", "Call Odeta tomorrow morning about the repair plan."],
  ]);
});

test("a hand-over that names the work drops the first owner's task on it, and no other", () => {
  const ledger = after(
    part({
      tasks: [
        task("s2", "Do the leaflet copy and photo captions for the concert programme.", 10),
        task("s1", "Do the stage plan and send it to the concert hall.", 40),
      ],
    }),
    part({ tasks: [task("you", "Do the concert programme text and the photo captions.", 90)] }),
  );

  expect(
    dropHandedOver(ledger, (later) =>
      later.owner === "you" ? "the leaflet then" : null,
    ).tasks.map(({ owner }) => owner),
  ).toEqual(["s1", "you"]);
  expect(dropHandedOver(ledger, (later) => (later.owner === "you" ? "" : null)).tasks).toHaveLength(
    3,
  );
});

test("of one task told twice, the telling with the deadline stays", () => {
  const dated = { ...task("s1", "Set up the booking plugin on staging.", 10), due: "Thursday" };
  const ledger = after(
    part({
      tasks: [
        dated,
        task("s1", "Order something through the booking plugin on staging to try it.", 30),
      ],
    }),
  );

  expect(candidatePairs(ledger).map(({ dropOnYes }) => dropOnYes.text)).toEqual([
    "Order something through the booking plugin on staging to try it.",
  ]);
});

const moves = (earlier: string, later: string) =>
  earlier.includes("November 10") && later.includes("November 17");

test("a decision whose date a later decision on the same subject moved is dropped", () => {
  const ledger = after(
    part({
      decisions: [
        found("The store launch is on Tuesday, November 10.", 5),
        found("The store banners are ready by November 6.", 8),
      ],
    }),
    part({ decisions: [found("The store launch moves to Tuesday, November 17.", 90)] }),
  );
  expect(dropMoved(ledger, moves).decisions.map(({ text }) => text)).toEqual([
    "The store banners are ready by November 6.",
    "The store launch moves to Tuesday, November 17.",
  ]);
});

test("two decisions read from the closing recap do not move each other's dates", () => {
  const recap = { at: 90, sentences: [] };
  const ledger = after(
    part({
      decisions: [
        { ...found("The store launch sale runs until November 10.", 90), recap },
        { ...found("The store launch banners are ready by November 17.", 91), recap },
      ],
    }),
  );
  expect(dropMoved(ledger, moves).decisions).toHaveLength(2);
});

const isNovember = (word: string) => word === "november";

test("a month two decisions both name is no subject they share", () => {
  const ledger = after(
    part({ decisions: [found("The winter contract starts on November 10.", 5)] }),
    part({ decisions: [found("The contract for the lifts is signed by November 17.", 90)] }),
  );

  expect(dropMoved(ledger, moves).decisions).toHaveLength(1);
  expect(dropMoved(ledger, moves, [], isNovember).decisions).toHaveLength(2);
});

const told = (...decisions: Found[]) =>
  after(...decisions.map((decision) => part({ decisions: [decision] })));
const afterRevision = (ledger: Ledger, revises: (later: Found) => boolean) =>
  dropRevised(ledger, revises).decisions.map(({ text }) => text);

describe("a plan decided again", () => {
  const first = found("Stage one covers the north block and the east block.", 5);
  const again = found("Stage one covers the south block and the north block.", 90);

  test("is the later telling when that one says it revises", () => {
    expect(afterRevision(told(first, again), ({ text }) => text === again.text)).toEqual([
      again.text,
    ]);
    expect(afterRevision(told(first, again), () => false)).toEqual([first.text, again.text]);
  });

  test("stays beside a later decision on another subject, a terse ruling or a recap line", () => {
    const other = found("Finally the car park is repainted in stage two.", 90);
    const recap = { at: 90, sentences: [] };

    expect(afterRevision(told(first, other), () => true)).toHaveLength(2);
    expect(afterRevision(told(first, { ...again, ruling: true }), () => true)).toHaveLength(2);
    expect(afterRevision(told({ ...first, recap }, { ...again, recap }), () => true)).toHaveLength(
      2,
    );
  });
});

const changed = (text: string, ...evidence: number[]): Found => ({
  ...found(text, ...evidence),
  changed: true,
});

describe("a decision the model marks as changed", () => {
  test("goes when another decision on its subject is cited at the same line or later", () => {
    const ledger = after(
      part({
        decisions: [
          changed("The store launch is on Tuesday, November 10.", 20),
          found("The beta is capped at five hundred testers.", 30),
        ],
      }),
      part({ decisions: [found("The store launch moves to November 17.", 90)] }),
    );

    expect(dropChanged(ledger).decisions.map(({ text }) => text)).toEqual([
      "The beta is capped at five hundred testers.",
      "The store launch moves to November 17.",
    ]);
  });

  test("stays when it is the last decision on its subject: it is the change itself", () => {
    const ledger = after(
      part({ decisions: [found("The beta is capped at five hundred testers.", 30)] }),
      part({ decisions: [changed("The store launch moves to November 17, not the tenth.", 90)] }),
    );

    expect(dropChanged(ledger).decisions).toHaveLength(2);
  });
});

const backOn = (earlier: Found, later: Found) =>
  earlier.text.startsWith("No ") && later.text.includes("Tallinn");

test("a decision to call something off is dropped when a later one on the subject puts it back on", () => {
  const ledger = after(
    part({
      decisions: [
        found("No offsite this year; the money goes to the designer hire.", 30),
        found("The designer hire starts in January.", 31),
      ],
    }),
    part({ decisions: [found("The offsite is in Tallinn in March.", 90)] }),
  );
  expect(dropPutBackOn(ledger, backOn).decisions.map(({ text }) => text)).toEqual([
    "The designer hire starts in January.",
    "The offsite is in Tallinn in March.",
  ]);
  // Without a shared subject, what the lines say is not about this decision.
  const elsewhere = after(
    part({ decisions: [found("No booth this year.", 30)] }),
    part({ decisions: [found("The offsite is in Tallinn in March.", 90)] }),
  );
  expect(dropPutBackOn(elsewhere, backOn).decisions).toHaveLength(2);
});

const recap = (at: number, ...sentences: [string, ...number[]][]): Found => ({
  text: sentences.map(([text]) => text).join(" "),
  evidence: [sentences.flatMap(([, ...evidence]) => evidence).toSorted((a, b) => a - b)[0] ?? at],
  recap: { at, sentences: sentences.map(([text, ...evidence]) => ({ text, evidence })) },
});
const sameNumbers = (decision: string, sentence: string) =>
  (sentence.match(/\d+/g) ?? []).every((number) => decision.includes(number));
const texts = (ledger: Ledger) => ledger.decisions.map(({ text, evidence }) => [text, evidence]);
const turnsDown = (sentence: string) => sentence.includes("not going with");

describe("a decision read from the closing recap", () => {
  test("loses the sentences an earlier decision states and keeps what only the recap says", () => {
    const ledger = after(
      part({ decisions: [found("We move hosting to Quillmark on a two-year contract.", 12)] }),
      part({
        decisions: [
          recap(
            90,
            ["Hosting.", 90],
            ["Quillmark, two-year contract.", 12],
            ["The old servers go off in March.", 30],
          ),
        ],
      }),
    );

    expect(texts(dropRestated(ledger, sameNumbers))).toEqual([
      ["We move hosting to Quillmark on a two-year contract.", [12]],
      ["Hosting. The old servers go off in March.", [30]],
    ]);
  });

  test("goes when every sentence is a repeat, and the earlier decisions keep their lines", () => {
    const ledger = after(
      part({
        decisions: [
          found("We move hosting to Quillmark on a two-year contract.", 12),
          found("Support for the desktop version ends in June.", 40),
        ],
      }),
      part({
        decisions: [
          recap(
            90,
            ["Hosting.", 90],
            ["Quillmark, two-year contract.", 12],
            ["Desktop version support ends in June.", 40],
          ),
        ],
      }),
    );

    expect(texts(dropRestated(ledger, sameNumbers))).toEqual([
      ["We move hosting to Quillmark on a two-year contract.", [12]],
      ["Support for the desktop version ends in June.", [40]],
    ]);
  });

  test("keeps a sentence that moves a number the earlier decision states", () => {
    const ledger = after(
      part({ decisions: [found("The release is on March 2.", 20)] }),
      part({ decisions: [recap(90, ["The release is on March 16, not the second.", 90])] }),
    );

    expect(dropRestated(ledger, sameNumbers).decisions).toHaveLength(2);
  });

  test("goes when what is left only names what the meeting turned down", () => {
    const ledger = after(
      part({
        decisions: [found("We hire a mobile developer and a tester in the first quarter.", 8)],
      }),
      part({
        decisions: [
          recap(
            90,
            ["Hiring.", 90],
            ["Mobile developer and tester in the first quarter.", 8],
            ["We are not going with the agency.", 15],
          ),
        ],
      }),
    );
    expect(dropRestated(ledger, sameNumbers, turnsDown).decisions).toHaveLength(1);
    expect(dropRestated(ledger, sameNumbers).decisions).toHaveLength(2);
  });

  test("is not merged with an earlier decision or paired with one for the model", () => {
    const ledger = after(
      part({ decisions: [found("We move hosting to Quillmark on a two-year contract.", 12)] }),
      part({
        decisions: [
          recap(
            90,
            ["Hosting moves to Quillmark on a two-year contract.", 12],
            ["Annual plans stay two months free.", 50],
          ),
        ],
      }),
    );

    expect(ledger.decisions).toHaveLength(2);
    expect(candidatePairs(ledger)).toEqual([]);
  });
});

const closingRecap = (due: string | null) =>
  after(
    part({
      tasks: [
        task("s1", "Fix the banner and the flyers by two."),
        task("you", "Check the proofs and print them this afternoon."),
        task("you", "Ring Odeta about the delivery."),
        { ...task("you", "Handle banner and flyers, check and print, and ring Odeta."), due },
      ],
    }),
  );
const taskTexts = (kept: Ledger) => kept.tasks.map(({ text }) => text);

test("a closing line that promises again what earlier tasks hold is not one more task", () => {
  expect(taskTexts(dropRecapped(closingRecap(null), () => true))).toEqual([
    "Fix the banner and the flyers by two.",
    "Check the proofs and print them this afternoon.",
    "Ring Odeta about the delivery.",
  ]);
  expect(taskTexts(dropRecapped(closingRecap(null), () => false))).toHaveLength(4);
  expect(taskTexts(dropRecapped(closingRecap("Friday"), () => true))).toHaveLength(4);
});

const moveTiming = {
  text: "Move timing versus the rent change, open.",
  subject: "versus timing",
  evidence: [90] as [number],
};
const openAfter = (question: string) =>
  keepOpen(
    after(part({ questions: [found(question, 12)] })),
    [moveTiming],
    () => true,
  ).questions.map(({ text }) => text);

test("a question that already asks what the close leaves open stands for it", () => {
  expect(openAfter("Does the move come before or after the rent change?")).toEqual([
    "Does the move come before or after the rent change?",
  ]);
  expect(openAfter("Who packs the boxes for the move?")).toEqual([
    "Who packs the boxes for the move?",
    moveTiming.text,
  ]);
});

const questionsOf = (...asked: Found[]) =>
  after(part({ questions: asked })).questions.map(({ text }) => text);

test("two questions read from lines that follow each other on one subject are one question", () => {
  expect(
    questionsOf(
      found("Is there enough data to decide whether the kiosk gets a card reader?", 40),
      found("Is the card reader still open?", 41),
    ),
  ).toEqual(["Is there enough data to decide whether the kiosk gets a card reader?"]);
  expect(
    questionsOf(
      found("Is there enough data to decide whether the kiosk gets a card reader?", 40),
      found("Is the card reader still open?", 60),
    ),
  ).toHaveLength(2);
  expect(
    questionsOf(found("Who orders the awning?", 40), found("Is the card reader still open?", 41)),
  ).toHaveLength(2);
});

describe("a task taken over in a line no task was read from", () => {
  const ledger = after(
    part({
      tasks: [
        task("s1", "Check the ledgers for the kiln supplier.", 2),
        task("you", "Book the surveyor.", 5),
      ],
    }),
  );

  test("goes to the one who took it, and cites that line too", () => {
    const handed = handOver(ledger, ({ owner }) =>
      owner === "s1" ? { ref: 9, owner: "you" } : null,
    );

    expect(handed.tasks.map(({ owner, evidence }) => [owner, [...evidence]])).toEqual([
      ["you", [2, 9]],
      ["you", [5]],
    ]);
  });

  test("stays as read when a task was read from that line", () => {
    const handed = handOver(ledger, ({ owner }) =>
      owner === "s1" ? { ref: 5, owner: "you" } : null,
    );

    expect(handed.tasks.map(({ owner }) => owner)).toEqual(["s1", "you"]);
  });
});
