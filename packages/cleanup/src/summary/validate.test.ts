import { describe, expect, test } from "vite-plus/test";

import { applyPart, dropHandedOver, emptyLedger } from "./ledger.ts";
import { numberLines } from "./lines.ts";
import type { Speaker, TranscriptLine } from "./provider.ts";
import {
  beforeRecap,
  checkPart,
  deadlinesIn,
  dueOf,
  givesTask,
  heardOwner,
  movesDate,
  namesItems,
  numbersHold,
  onlyHeard,
  parkedNear,
  putsBackOn,
  ownerOf,
  quantities,
  rulingHolds,
  revisedAt,
  revisesPlan,
  rulingsIn,
  statesCorrected,
  stepsInFor,
  supersededBy,
  type RawPart,
  takenOver,
  takenOverAt,
  takesOver,
  takesTask,
  titleIn,
  transcriptOf,
  withCorrection,
  wordsHold,
} from "./validate.ts";

const speakers: Speaker[] = [
  { id: "you", label: "You" },
  { id: "s1", label: "Speaker 1" },
  { id: "s2", label: "Speaker 2" },
];

/** `"s1: text"` per line, ten seconds apart. */
const meeting = (said: readonly string[], language: "en" | "pl" = "en", notes = "") => {
  const lines = said.map((line, index): TranscriptLine => {
    const [speaker, text] = line.split(/: (.*)/s);
    return { speaker: speaker!, startMs: index * 10_000, text: text! };
  });
  return transcriptOf(numberLines(lines, speakers), language, notes);
};

const filler = (count: number, speaker = "s2") =>
  Array.from(
    { length: count },
    (_, index) => `${speaker}: Nothing about the work in sentence ${index}.`,
  );

const part = (fields: Partial<RawPart>): RawPart => ({
  topics: [],
  decisions: [],
  actions: [],
  questions: [],
  ...fields,
});

describe("the status filter", () => {
  const transcript = meeting([
    "you: We launch the store on November 17, not on the tenth.",
    "s1: I'll write the listing copy for the store launch.",
    "s2: Maybe we could look at an Android version of the store.",
    "s1: Whether the store price changes stays open until the beta results.",
  ]);

  test("final decisions, agreed tasks and open questions stay; a changed decision is marked, an open one is a question", () => {
    const checked = checkPart(
      part({
        decisions: [
          { evidence: [1], text: "The store launches on November 17.", status: "final" },
          { evidence: [1], text: "The store launches on the tenth.", status: "changed" },
          { evidence: [3], text: "Build an Android version of the store.", status: "rejected" },
          {
            evidence: [4],
            text: "Whether the store price changes after the beta.",
            status: "open",
          },
        ],
        actions: [
          {
            evidence: [2],
            owner: "Speaker 1",
            task: "Write the listing copy.",
            due: "",
            status: "agreed",
          },
          {
            evidence: [3],
            owner: "Speaker 2",
            task: "Look at an Android version.",
            due: "",
            status: "idea",
          },
          {
            evidence: [2],
            owner: "Speaker 1",
            task: "Write the store copy.",
            due: "",
            status: "done",
          },
        ],
        questions: [
          { evidence: [4], text: "Does the store price change?", status: "open" },
          { evidence: [1], text: "When does the store launch?", status: "answered" },
        ],
      }),
      transcript,
      speakers,
    );

    expect(checked.decisions).toEqual([
      { text: "The store launches on November 17.", evidence: [1] },
      { text: "The store launches on the tenth.", evidence: [1], changed: true },
    ]);
    expect(checked.tasks.map(({ text }) => text)).toEqual(["Write the listing copy."]);
    expect(checked.questions.map(({ text }) => text)).toEqual([
      "Whether the store price changes after the beta.",
      "Does the store price change?",
    ]);
    expect(checked.dropped.map(({ rule }) => rule)).toEqual([
      "status",
      "status",
      "status",
      "status",
    ]);
  });

  test("a task of two words is a fragment", () => {
    const checked = checkPart(
      part({
        actions: [
          { evidence: [2], owner: "Speaker 1", task: "@Write copy", due: "", status: "agreed" },
        ],
      }),
      transcript,
      speakers,
    );

    expect(checked.tasks).toEqual([]);
    expect(checked.dropped).toEqual([{ rule: "fragment", text: "Write copy" }]);
  });
});

describe("a decision cited to the line that opens its topic", () => {
  const transcript = meeting([
    "you: Next, the ticket prices for the autumn concert.",
    ...filler(12),
    "s1: The proposal was forty for adults and fifteen for students.",
    "s2: I would still like a family ticket.",
    "you: So, final. Forty for adults, fifteen for students, no family ticket for now.",
  ]);
  const decided = (text: string) =>
    checkPart(part({ decisions: [{ evidence: [1], text, status: "final" }] }), transcript, speakers)
      .decisions;

  test("is cited to the line that says its amounts", () => {
    expect(
      decided("Tickets are forty for adults and fifteen for students, no family ticket for now."),
    ).toEqual([
      {
        text: "Tickets are forty for adults and fifteen for students, no family ticket for now.",
        evidence: [16],
      },
    ]);
  });

  test("is dropped when no line says its amounts", () => {
    expect(decided("Tickets are forty for adults and twelve for students.")).toEqual([]);
  });
});

test("a decision worded with an amount from a later line stays cited where it was decided", () => {
  const transcript = meeting([
    "you: Okay. Then we print the autumn programme with the Riverside press, in colour.",
    ...filler(12),
    "you: To sum up: the autumn programme goes to the Riverside press in colour, four hundred copies by Sunday night.",
  ]);

  const checked = checkPart(
    part({
      decisions: [
        {
          evidence: [1],
          text: "The autumn programme is printed by the Riverside press in colour, four hundred copies by Sunday night.",
          status: "final",
        },
      ],
    }),
    transcript,
    speakers,
  );

  expect(checked.decisions.map(({ evidence }) => evidence)).toEqual([[1, 14]]);
});

const openQuestions = (said: string[], language: "en" | "pl", items: [number, string][]) => {
  const checked = checkPart(
    part({
      decisions: items
        .slice(0, 1)
        .map(([line, text]) => ({ evidence: [line], text, status: "open" as const })),
      questions: items
        .slice(1)
        .map(([line, text]) => ({ evidence: [line], text, status: "open" as const })),
    }),
    meeting(said, language),
    speakers,
  );
  return checked.questions.map(({ text }) => text);
};

describe("an open question reads as a question", () => {
  test("a remark, a speaker's narration and the list of open matters are dropped", () => {
    expect(
      openQuestions(
        [
          "you: Open items, then. The venue, the catering and the printed programme.",
          "s1: Let's keep the river venue as an idea for now, nothing more.",
          "s2: I'm writing down the catering budget as a question for the board.",
          "s1: Does the printed programme go out before the venue is booked or after?",
          "s2: Nobody knows whether the catering budget covers the evening.",
        ],
        "en",
        [
          [2, "Let's keep the river venue as an idea for now."],
          [1, "What are the open items regarding the venue, the catering and the programme."],
          [3, "I'm writing down the catering budget as a question for the board."],
          [3, "Why am I writing down the catering budget for the board?"],
          [4, "Does the printed programme go out before the venue is booked?"],
          [5, "Whether the catering budget covers the evening."],
        ],
      ),
    ).toEqual([
      "Does the printed programme go out before the venue is booked?",
      "Whether the catering budget covers the evening.",
    ]);
  });

  test("in Polish", () => {
    expect(
      openQuestions(
        [
          "you: Program drukowany zostaje u nas w biurze do czwartku rano.",
          "s1: Zapisuję budżet na catering jako pytanie do zarządu.",
          "s2: Nie wiemy, czy budżet na catering obejmuje wieczór.",
          "s1: Kto podpisuje umowę z drukarnią, tego jeszcze nie wiemy.",
        ],
        "pl",
        [
          [1, "Program drukowany zostaje w biurze do czwartku."],
          [2, "Zapisałem budżet na catering jako pytanie do zarządu."],
          [3, "Czy budżet na catering obejmuje wieczór."],
          [4, "Kto podpisuje umowę z drukarnią?"],
        ],
      ),
    ).toEqual(["Czy budżet na catering obejmuje wieczór.", "Kto podpisuje umowę z drukarnią?"]);
  });
});

describe("the owner check", () => {
  test.each([
    "I'll send the contract to the lawyer.",
    "Okay, let me draft the migration plan.",
    "To ja napiszę oba ogłoszenia.",
    "Dobra, ja to ogarnę do piątku.",
    "Wyślę wypowiedzenie w przyszłym tygodniu.",
    "Ja. Z Dobrawą od marketingu.",
  ])("%j takes a task", (line) => {
    expect(takesTask(line)).toBe(true);
  });

  test.each([
    "Ja myślę, że umowę trzeba jeszcze przejrzeć.",
    "We should send the contract at some point.",
    "Wysłał umowę w środę.",
    "Will the lawyer read it?",
  ])("%j takes none", (line) => {
    expect(takesTask(line)).toBe(false);
  });

  test("a task belongs to the speaker who took it on the cited line, whoever the model named", () => {
    const transcript = meeting(
      [
        "s1: Ktoś musi wysłać dokumenty do weryfikacji.",
        "you: To ja to zrobię, wyślę dokumenty do weryfikacji w poniedziałek.",
        "s1: Super.",
      ],
      "pl",
    );

    expect(
      ownerOf({ owner: "s1", text: "Wysłać dokumenty do weryfikacji.", evidence: [2] }, transcript),
    ).toBe("you");
  });

  test("when two cited lines take work, the one that says more of the task wins, then the later one", () => {
    const transcript = meeting([
      "s1: I'll call Odeta at the clinic tomorrow.",
      "s2: Fine.",
      "you: Change of plan, I'll call Odeta myself, not you.",
      "s2: And I'll book the room.",
    ]);

    expect(ownerOf({ owner: "s1", text: "Call Odeta.", evidence: [1, 3] }, transcript)).toBe("you");
    expect(ownerOf({ owner: "s1", text: "Book the room.", evidence: [3, 4] }, transcript)).toBe(
      "s2",
    );
  });

  test("a task the model gave to the speaker who asked for it goes to the one who answered", () => {
    const transcript = meeting([
      "you: Can you put the new search behind a feature flag?",
      "s1: Sure, by Thursday.",
    ]);

    expect(givesTask("Can you put the new search behind a feature flag?")).toBe(true);
    expect(
      ownerOf(
        { owner: "you", text: "Put the search behind a feature flag.", evidence: [1] },
        transcript,
      ),
    ).toBe("s1");
    expect(
      ownerOf(
        { owner: "s1", text: "Put the search behind a feature flag.", evidence: [1] },
        transcript,
      ),
    ).toBe("s1");
  });

  test("an owner who says nothing near the cited lines is unassigned, unless a cited line names them", () => {
    const said = [
      "you: Someone has to order the new coffee machine this week.",
      "s1: Yes, the old one is done for.",
      ...filler(4, "you"),
    ];

    expect(
      ownerOf({ owner: "s2", text: "Order the coffee machine.", evidence: [1] }, meeting(said)),
    ).toBeNull();
    expect(
      ownerOf({ owner: "s1", text: "Order the coffee machine.", evidence: [1] }, meeting(said)),
    ).toBe("s1");
    const named = meeting(["you: Mirka orders the new coffee machine this week.", ...filler(5)]);
    expect(
      ownerOf({ owner: "s1", text: "Order the coffee machine.", evidence: [1] }, named, [
        { id: "s1", label: "Mirka" },
      ]),
    ).toBe("s1");
  });
});

describe("an owner the label may get wrong", () => {
  // The recogniser put both sides of lines 2 and 3 under s1, and line 4 too.
  const merged = [
    "s1: They want codes. Can you generate twenty?",
    "s1: Sure, that's two minutes.",
    "s1: Okay, so I'll put the press kit together and send it to the agency.",
  ];
  const press = { owner: "s1", text: "Put the press kit together for the agency.", evidence: [5] };

  test("a label that asks and says yes to itself is doubted, and a one-person recap names the owner", () => {
    const transcript = meeting([
      ...merged,
      ...filler(6, "you"),
      "you: You send the press kit to the agency by Monday.",
      "s2: Yes.",
    ]);

    expect(heardOwner({ ...press, evidence: [3] }, transcript)).toBe("s2");
  });

  test("the speaker who lists the work as their own owns it", () => {
    const transcript = meeting([
      ...merged,
      ...filler(6, "you"),
      "s2: Looking at my list: the press kit for the agency, the creators.",
    ]);

    expect(heardOwner({ ...press, evidence: [3] }, transcript)).toBe("s2");
  });

  test("a recap line that speaks to several people names no one", () => {
    const transcript = meeting([
      ...merged,
      ...filler(6, "you"),
      "you: The press kit for the agency is you, the creators you, the ads you too.",
      "s2: Yes.",
    ]);

    expect(heardOwner({ ...press, evidence: [3] }, transcript)).toBe("s1");
  });

  test("a label nobody doubts stands, whatever the recap says", () => {
    const transcript = meeting([
      "s1: Okay, so I'll put the press kit together and send it to the agency.",
      ...filler(6, "you"),
      "you: You send the press kit to the agency by Monday.",
      "s2: Yes.",
    ]);

    expect(heardOwner({ ...press, evidence: [1] }, transcript)).toBe("s1");
  });
});

describe("the number check", () => {
  const polish = meeting(["you: x"], "pl");

  test.each([
    ["Premiera 16 marca.", "Premiera w poniedziałek szesnastego marca."],
    ["Umowa za 6400 zł netto.", "sześć tysięcy czterysta netto miesięcznie"],
    ["Umowa za 6 400 zł netto.", "sześć tysięcy czterysta netto miesięcznie"],
    ["Widełki do 21 tys. zł.", "maksymalnie dwadzieścia jeden tysięcy na B2B"],
    ["Budżet 1500 zł.", "półtora tysiąca złotych na reklamy"],
    ["Black Week od 23 do 30 listopada.", "od dwudziestego trzeciego do trzydziestego listopada"],
    ["Do piątku.", "Super, w piątek."],
    ["Przechodzimy na Wplatomat24 w Q3.", "to bierzemy Wplatomat w trzecim kwartale"],
    ["Widełki do 21k.", "dwadzieścia jeden tysięcy"],
    ["Start 23 listopada.", "start 20 trzeciego listopada rano"],
    ["The first one to arrive opens the office.", "Whoever arrives opens the office."],
    ["Cap the booth at 18,000 dollars.", "capped at eighteen thousand"],
  ])("%j is backed by %j", (text, said) => {
    expect(numbersHold(text, said, polish)).toBe(true);
  });

  test.each([
    ["Premiera 2 marca.", "Premiera w poniedziałek szesnastego marca."],
    ["Umowa za 8400 zł netto.", "sześć tysięcy czterysta netto miesięcznie"],
    ["Do środy.", "Super, w piątek."],
    ["Send it by Friday.", "I'll send it this week."],
    ["Rabat czterdzieści procent.", "rabat dwadzieścia procent"],
  ])("%j is not backed by %j", (text, said) => {
    expect(numbersHold(text, said, polish)).toBe(false);
  });

  test("number words next to each other are one number", () => {
    expect(
      quantities("sześć tysięcy czterysta", polish.numberWords).map(({ total }) => total),
    ).toEqual([6400]);
    expect(quantities("two hundred and 4.1", polish.numberWords).map(({ total }) => total)).toEqual(
      [200, 4, 1],
    );
  });

  const transcript = meeting(
    [
      "you: The budget for the Vidora campaign is fifteen hundred, remarketing only.",
      ...filler(8),
      "s1: The landing page goes live on Friday.",
    ],
    "en",
    "newsletter 20.11",
  );

  test("an item whose amount is not said near its evidence is dropped; the user's notes count as said", () => {
    const checked = checkPart(
      part({
        decisions: [
          { evidence: [1], text: "The Vidora campaign budget is 1500.", status: "final" },
          { evidence: [1], text: "The Vidora campaign budget is 2500.", status: "final" },
          { evidence: [10], text: "The landing page goes live on Friday.", status: "final" },
          { evidence: [1], text: "The Vidora campaign starts on Friday.", status: "final" },
          {
            evidence: [10],
            text: "The landing page newsletter goes out on the 20th.",
            status: "final",
          },
        ],
      }),
      transcript,
      speakers,
    );

    expect(checked.decisions.map(({ text }) => text)).toEqual([
      "The Vidora campaign budget is 1500.",
      "The landing page goes live on Friday.",
      "The landing page newsletter goes out on the 20th.",
    ]);
    expect(checked.dropped.map(({ rule }) => rule)).toEqual(["number", "number"]);
  });

  test("a deadline that was not said is removed and the task stays", () => {
    const checked = checkPart(
      part({
        actions: [
          {
            evidence: [10],
            owner: "Speaker 1",
            task: "Put the landing page live.",
            due: "Friday",
            status: "agreed",
          },
          {
            evidence: [1],
            owner: "You",
            task: "Set the Vidora campaign budget.",
            due: "by Monday",
            status: "agreed",
          },
        ],
      }),
      transcript,
      speakers,
    );

    expect(checked.tasks.map(({ text, due }) => [text, due])).toEqual([
      ["Put the landing page live.", "Friday"],
      ["Set the Vidora campaign budget.", null],
    ]);
  });
});

describe("lexical support", () => {
  test.each([
    ["Ship the hotfix today.", "we agreed to ship the hotfix today"],
    ["Wysłać umowę do prawnika.", "To ja wyślę umowę od Wrzosa do Olka, naszego prawnika."],
    ["Renew.", "we renew it"],
  ])("%j is said in %j", (text, said) => {
    expect(wordsHold(text, said)).toBe(true);
  });

  test.each([
    ["Hire a designer for the mobile app.", "we agreed to ship the hotfix today"],
    ["Ship the mobile redesign before the conference.", "we agreed to ship the hotfix today"],
  ])("%j is not said in %j", (text, said) => {
    expect(wordsHold(text, said)).toBe(false);
  });

  test("an item its cited lines do not talk about is dropped", () => {
    const transcript = meeting([
      "you: We agreed to ship the hotfix today.",
      ...filler(8),
      "s1: The offsite is in Bergen at the end of January.",
    ]);

    const checked = checkPart(
      part({
        decisions: [
          { evidence: [1], text: "The offsite is in Bergen.", status: "final" },
          { evidence: [10], text: "The offsite is in Bergen.", status: "final" },
        ],
      }),
      transcript,
      speakers,
    );

    expect(checked.decisions).toMatchObject([
      { text: "The offsite is in Bergen.", evidence: [10] },
    ]);
    expect(checked.decisions).toHaveLength(1);
    expect(checked.dropped).toEqual([{ rule: "support", text: "The offsite is in Bergen." }]);
  });
});

describe("what the meeting leaves open", () => {
  test("is the sentence that says so, once per subject, with the lines that say it", () => {
    const transcript = meeting([
      "you: The hall is not free yet. Let's, let's leave the venue open and come back to it next week.",
      "s1: Fine. It's still open then.",
      ...filler(6),
      "you: So, open stuff. Caterer, waiting for legal. And the venue is still open.",
      "s1: The tablet staff keep it open all day.",
    ]);
    expect(transcript.leftOpen).toEqual([
      {
        text: "Let's leave the venue open and come back to it next week.",
        subject: "venue venue",
        evidence: [1, 9],
      },
      { text: "Caterer, waiting for legal.", subject: "caterer", evidence: [9] },
    ]);
  });
});

const parkedAfter = (said: readonly string[], language: "en" | "pl" = "en") =>
  parkedNear({ text: "Which question?", evidence: [1] }, meeting(said, language));

describe("a question the meeting parks", () => {
  test("is parked on its line or one of the next three", () => {
    expect(
      parkedAfter([
        "s1: Who signs off the catering budget?",
        "s2: Good point.",
        "you: Hm.",
        "you: Okay, I'm writing that down as an open question.",
      ]),
    ).toBe(true);
    expect(parkedAfter(["s1: Do we keep the old price for current members? Nobody knows."])).toBe(
      true,
    );
    expect(
      parkedAfter(["s1: Ile zgłoszeń przyszło w marcu?", "s2: Szczerze, jeszcze nie wiemy."], "pl"),
    ).toBe(true);
  });

  test("is not one the meeting answers or parks too late", () => {
    expect(
      parkedAfter([
        "s1: How many tickets came in last month?",
        "s2: About three hundred, most of them how-to questions.",
      ]),
    ).toBe(false);
    expect(
      parkedAfter([
        "s1: Who signs off the catering budget?",
        ...filler(4),
        "you: That one is still an open question.",
      ]),
    ).toBe(false);
  });
});

test("a Polish topic title says czy where Gemma wrote vs; an English one keeps it", () => {
  expect(titleIn("pl", "Premiera w marcu vs czerwcu")).toBe("Premiera w marcu czy czerwcu");
  expect(titleIn("en", "Launch in March vs June")).toBe("Launch in March vs June");
});

describe("a topic title", () => {
  const items = [
    "The Team plan goes from twelve to fifteen dollars per seat for new customers.",
    "Draft the customer email announcing the price change.",
  ];

  test("names its part when it says what the part's items say", () => {
    expect(namesItems("Team plan price change", items, "en")).toBe(true);
    expect(namesItems("Pricing update and rollout", items, "en")).toBe(true);
    expect(
      namesItems(
        "Przeprowadzka biura",
        ["Od marca przenosimy biuro do Starej Tkalni.", "Zbierz wyceny przeprowadzki."],
        "pl",
      ),
    ).toBe(true);
  });

  test("taken from an aside, small talk or another language does not", () => {
    expect(namesItems("Bergen travel discussion", items, "en")).toBe(false);
    expect(namesItems("Price change and the customer email", items, "pl")).toBe(false);
    expect(namesItems("", items, "en")).toBe(false);
  });
});

test("a matter a guest leaves open in another language is named in the meeting's language", () => {
  const { leftOpen } = meeting(
    [
      "you: Rachunek za serwery znowu wzrósł, prawie dwa tysiące dolarów w lutym.",
      "s1: Myślałem o migracji do Cloudbase, ale to nie jest praca na jeden weekend.",
      "s2: We're not deciding on Cloudbase today, we'll come back to it in two weeks.",
    ],
    "pl",
  );

  expect(leftOpen.map(({ text, evidence }) => [text, evidence])).toEqual([
    ["Do ustalenia: Cloudbase.", [3]],
  ]);
});

describe("a line copied as an item", () => {
  const transcript = meeting([
    "you: Okay, so the launch moves to March 16.",
    "s1: How did you get here today? The tram stood for twenty minutes.",
    "s2: Treat it as, you know, a fallback plan for the launch.",
  ]);

  test("loses the way the line opens, and is dropped when it asks or says a filler", () => {
    const checked = checkPart(
      part({
        decisions: [
          { evidence: [1], text: "Okay, so the launch moves to March 16.", status: "final" },
          { evidence: [2], text: "How did you get here today? The tram stood.", status: "final" },
          { evidence: [3], text: "Treat it as, you know, a fallback plan.", status: "final" },
        ],
      }),
      transcript,
      speakers,
    );

    expect(checked.decisions).toEqual([{ text: "The launch moves to March 16.", evidence: [1] }]);
    expect(checked.dropped.map(({ rule }) => rule)).toEqual(["speech", "speech"]);
  });

  test("a decision that says I is one speaker's remark, in the meeting's own language", () => {
    const english = checkPart(
      part({
        decisions: [
          { evidence: [1], text: "I accept, but I note that I proposed March 9.", status: "final" },
        ],
      }),
      transcript,
      speakers,
    );
    const polish = meeting(
      [
        "s1: Okej. Przyjmuję. Ale zapisuję sobie, że proponowałem inną agencję.",
        "you: Premiera i beta ruszają szesnastego marca.",
      ],
      "pl",
    );
    const checked = checkPart(
      part({
        decisions: [
          { evidence: [1], text: "Przyjmuję, ale proponowałem inną agencję.", status: "final" },
          { evidence: [2], text: "Premiera i beta ruszają szesnastego marca.", status: "final" },
        ],
      }),
      polish,
      speakers,
    );

    expect(english.dropped).toEqual([
      { rule: "speech", text: "I accept, but I note that I proposed March 9." },
    ]);
    expect(checked.decisions.map(({ text }) => text)).toEqual([
      "Premiera i beta ruszają szesnastego marca.",
    ]);
  });

  test("an English item that opens with No keeps it", () => {
    const said = meeting(["you: No, we do not discount the grinders."]);
    const checked = checkPart(
      part({
        decisions: [
          { evidence: [1], text: "No, we do not discount the grinders.", status: "final" },
        ],
      }),
      said,
      speakers,
    );
    expect(checked.decisions[0]?.text).toBe("No, we do not discount the grinders.");
  });
});

const switched = (decision: string) =>
  beforeRecap(
    {
      text: "We switch to Varrowby, the switch is on Monday the sixteenth, not the ninth.",
      evidence: [46],
    },
    meeting([
      "s1: I compared Varrowby and Quillmark for the card payments.",
      "s2: Varrowby gave us the better rate.",
      decision,
      "s1: Then the question is when.",
      "you: Fine, we move it. Not the ninth, Monday the sixteenth.",
      ...filler(40),
      "you: To recap. We switch to Varrowby, the switch is on Monday the sixteenth, not the ninth.",
    ]),
  );

describe("a closing recap", () => {
  const said = [
    "you: Decision: we move hosting to Wrzos on a two-year contract.",
    "s1: I'll send the Wrzos contract to the lawyer by Wednesday.",
    "s2: And the release is on March 2.",
    ...filler(40),
    "you: To recap. Hosting moves to Wrzos on a two-year contract.",
    "you: Speaker 1 sends the Wrzos contract to the lawyer by Wednesday.",
    "you: And we are changing the release, it is March 16 now.",
    "s2: And I'll write the release notes this week.",
  ];
  const transcript = meeting(said);

  test("an item that cites only the recap moves to the earlier line that says the most of it", () => {
    expect(
      beforeRecap(
        { text: "Hosting moves to Wrzos on a two-year contract.", evidence: [44] },
        transcript,
      ),
    ).toEqual([1]);
    expect(
      beforeRecap(
        { text: "Send the Wrzos contract to the lawyer.", evidence: [45], due: "by Wednesday" },
        transcript,
      ),
    ).toEqual([2]);
  });

  test("a decision read from the recap carries its sentences, each with the line that first said it", () => {
    const checked = checkPart(
      part({
        decisions: [
          {
            evidence: [44],
            text: "Hosting moves to Wrzos on a two-year contract. The release is on March 16.",
            status: "final",
          },
        ],
      }),
      transcript,
      speakers,
    );

    expect(checked.decisions[0]?.recap).toEqual({
      at: 44,
      sentences: [
        { text: "Hosting moves to Wrzos on a two-year contract.", evidence: [1] },
        { text: "The release is on March 16.", evidence: [44] },
      ],
    });
  });

  test("a recap line written as one sentence with commas is read through the line's own sentences", () => {
    const joined = meeting([
      "you: We decide it now: the search ships behind a feature flag, off by default.",
      "s1: And every pull request to main needs two approvals from today.",
      "s2: The deploy goes out on Wednesday morning at nine, not on Friday.",
      ...filler(40),
      "you: Recap. Search ships behind a feature flag, off by default. Two approvals on every pull request to main. Deploy on Wednesday morning at nine. Lunch is on me.",
    ]);
    const checked = checkPart(
      part({
        decisions: [
          {
            evidence: [44],
            text: "Search ships behind a feature flag, off by default, two approvals on every pull request to main, deploy on Wednesday morning at nine.",
            status: "final",
          },
        ],
      }),
      joined,
      speakers,
    );

    expect(checked.decisions).toMatchObject([
      {
        text: "Search ships behind a feature flag, off by default. Two approvals on every pull request to main. Deploy on Wednesday morning at nine.",
        evidence: [1, 2, 3],
      },
    ]);
  });

  test("each sentence of a recap item finds its own earlier line", () => {
    expect(
      beforeRecap(
        {
          text: "Hosting moves to Wrzos on a two-year contract. Speaker 1 sends the Wrzos contract to the lawyer.",
          evidence: [44],
        },
        transcript,
      ),
    ).toEqual([1, 2]);
  });

  test("of two earlier lines the one sharing the rarer words is the source", () => {
    const rare = meeting([
      "you: The contract for the office is on the table again.",
      "s1: The office lease goes to Quillmark, contract or not.",
      ...filler(40),
      "you: To recap. The office contract goes to Quillmark.",
    ]);
    expect(
      beforeRecap({ text: "The office contract goes to Quillmark.", evidence: [43] }, rare),
    ).toEqual([2]);
  });

  test("a clause that shares only a name with earlier lines is cited where the name was decided on", () => {
    expect(switched("you: Okay, let's go with Varrowby.")).toEqual([3, 5]);
    expect(switched("you: Okay, Varrowby it is.")).toEqual([5]);
  });

  test("a change made in the recap stays there: no earlier line states its number", () => {
    expect(
      beforeRecap({ text: "The release is on March 16.", evidence: [46] }, transcript),
    ).toEqual([46]);
  });

  test("a task taken in the recap stays there, and so does an item that also cites an earlier line", () => {
    expect(beforeRecap({ text: "Write the release notes.", evidence: [47] }, transcript)).toEqual([
      47,
    ]);
    expect(
      beforeRecap(
        { text: "Hosting moves to Wrzos on a two-year contract.", evidence: [3, 44] },
        transcript,
      ),
    ).toEqual([3, 44]);
  });

  test("the moved task takes its owner from the line it moved to", () => {
    const checked = checkPart(
      part({
        actions: [
          {
            evidence: [45],
            owner: "You",
            task: "Send the Wrzos contract to the lawyer.",
            due: "by Wednesday",
            status: "agreed",
          },
        ],
      }),
      transcript,
      speakers,
    );

    expect(checked.tasks).toEqual([
      {
        text: "Send the Wrzos contract to the lawyer.",
        evidence: [2],
        owner: "s1",
        due: "by Wednesday",
      },
    ]);
  });
});

describe("commitment lines", () => {
  const transcript = meeting([
    "you: The Quillmark contract needs a second pair of eyes.",
    "s1: I'll send the Quillmark contract to the lawyer.",
    "you: By when?",
    "s1: I'll send it once the pricing page is in. By Wednesday.",
    ...filler(4),
    "you: Can you book the Bergen venue for the offsite?",
    "s2: Sure.",
    ...filler(4),
    "s2: I think the venue is too small anyway.",
    "you: I'll write the offsite agenda and the travel notes.",
  ]);

  test("a speaker's first-person lines close together are one commitment, and a request belongs to the one who answers", () => {
    expect(transcript.commitments).toEqual([
      { ref: 2, evidence: [2, 4], speaker: "s1", dues: ["By Wednesday"] },
      { ref: 9, evidence: [9, 10], speaker: "s2", dues: [] },
      { ref: 16, evidence: [16], speaker: "you", dues: [] },
    ]);
  });

  test("without a deadline, a line that names no work is no commitment, and a task of under four content words is dropped", () => {
    const answers = meeting([
      "you: Who admits to writing the last job ad?",
      "s1: Me.",
      ...filler(4),
      "you: Who takes the Bergen venue?",
      "s2: Me. By Friday.",
      ...filler(4),
      "s1: I'll step out to the balcony for a minute.",
    ]);
    expect(answers.commitments.map(({ ref }) => ref)).toEqual([8, 13]);

    const checked = checkPart(
      part({
        commitments: {
          8: { status: "agreed", task: "Take the venue.", due: "" },
          13: { status: "agreed", task: "Step out to the balcony.", due: "" },
        },
      }),
      answers,
      speakers,
    );

    expect(checked.tasks.map(({ text }) => text)).toEqual(["Take the venue."]);
    expect(checked.dropped).toEqual([{ rule: "fragment", text: "Step out to the balcony." }]);
  });

  test("an option the cited line lets go is no decision, and one the line also settles is", () => {
    const weighed = meeting([
      "you: My first idea was to move the whole archive to the old cluster.",
      "s1: Moving the archive isn't worth it. Let's not touch the old cluster.",
      "s2: Sure.",
      ...filler(4),
      "you: No printed catalogue this spring, the money goes to the online catalogue.",
      "s1: Okay.",
    ]);

    const checked = checkPart(
      part({
        decisions: [
          {
            evidence: [2],
            text: "Moving the archive to the old cluster is not worth it, so the archive stays.",
            status: "final",
          },
          {
            evidence: [8],
            text: "No printed catalogue this spring, the money goes to the online catalogue.",
            status: "final",
          },
        ],
      }),
      weighed,
      speakers,
    );

    expect(checked.decisions.map(({ evidence }) => evidence)).toEqual([[8]]);
    expect(checked.dropped.map(({ rule }) => rule)).toEqual(["status"]);
  });

  test("a decision that opens with one speaker and carries a deadline is that speaker's task", () => {
    const planned = meeting([
      "you: When can the venue shortlist be ready?",
      "s1: The shortlist by, um, Tuesday? That leaves a week to compare.",
      ...filler(4),
      "you: Speaker 1 and Speaker 2 share the venue budget from now on.",
    ]);

    const checked = checkPart(
      part({
        decisions: [
          {
            evidence: [2],
            text: "Speaker 1 will have the venue shortlist ready by Tuesday.",
            status: "final",
          },
          {
            evidence: [7],
            text: "Speaker 1 and Speaker 2 share the venue budget from now on.",
            status: "final",
          },
        ],
      }),
      planned,
      speakers,
    );

    expect(checked.decisions.map(({ evidence }) => evidence)).toEqual([[7]]);
  });

  test("a decision copied as one short sentence takes the sentence before it, which names its subject", () => {
    const kept = meeting([
      "s1: Right now the yearly plan comes with a free onboarding session.",
      "you: I agree. Let's not touch the yearly plan this quarter. The free session stays.",
      "s1: Okay.",
      ...filler(4),
      "you: We cancel.",
    ]);

    const checked = checkPart(
      part({
        decisions: [
          { evidence: [2], text: "The free session stays.", status: "final" },
          { evidence: [8], text: "We cancel.", status: "final" },
        ],
      }),
      kept,
      speakers,
    );

    expect(checked.decisions.map(({ text }) => text)).toEqual([
      "Let's not touch the yearly plan this quarter. The free session stays.",
      "We cancel.",
    ]);
  });

  test("a line that turns one thing down and settles another in one sentence is a decision", () => {
    const settled = meeting([
      "you: So the proposal is: we don't renew with the old printer, we move the catalogue to the new printer for one year.",
      "s1: Agreed.",
    ]);

    const checked = checkPart(
      part({
        decisions: [
          {
            evidence: [1],
            text: "We do not renew with the old printer and move the catalogue to the new printer for one year.",
            status: "final",
          },
          {
            evidence: [1],
            text: "Speaker 1 will look after the new printer.",
            status: "final",
          },
        ],
      }),
      settled,
      speakers,
    );

    expect(checked.decisions.map(({ evidence }) => evidence)).toEqual([[1]]);
    expect(checked.dropped.map(({ text }) => text)).toEqual([
      "Speaker 1 will look after the new printer.",
    ]);
  });

  test("the task names what the question it answers asked about", () => {
    const asked = meeting([
      "you: So the first batch. Who sends the invites? I have the list already.",
      "s2: Please, yes.",
      "you: Okay, I'll send batch one, the first two hundred, on Monday morning.",
      ...filler(4),
      "s1: Who writes the release notes?",
      "s2: I'll write the release notes for the partners by Friday.",
    ]);

    const checked = checkPart(
      part({
        commitments: {
          3: {
            status: "agreed",
            task: "Send batch one of two hundred on Monday morning.",
            due: "",
          },
          9: { status: "agreed", task: "Write the release notes for the partners.", due: "" },
        },
      }),
      asked,
      speakers,
    );

    expect(checked.tasks.map(({ text }) => text)).toEqual([
      "Send the invites, batch one of two hundred on Monday morning.",
      "Write the release notes for the partners.",
    ]);
  });

  test("the task names what a Polish question asked about", () => {
    const asked = meeting(
      [
        "you: Dobra, pierwsza tura. Kto wyśle zaproszenia?",
        "s1: Ja wyślę pierwszą turę, pierwsze dwieście osób, w poniedziałek rano.",
        ...filler(4, "s2"),
        "you: Kto wyśle umowę do drukarni?",
        "s2: Ja wyślę umowę do drukarni jutro.",
      ],
      "pl",
    );

    const checked = checkPart(
      part({
        commitments: {
          2: {
            status: "agreed",
            task: "Wysłać pierwszą turę dwustu osób w poniedziałek rano.",
            due: "",
          },
          8: { status: "agreed", task: "Wysłać umowę do drukarni.", due: "" },
        },
      }),
      asked,
      speakers,
    );

    expect(checked.tasks.map(({ text }) => text)).toEqual([
      "Wysłać zaproszenia, pierwszą turę dwustu osób w poniedziałek rano.",
      "Wysłać umowę do drukarni.",
    ]);
  });

  test("a request answered at length, or one to hear or see, gives no task", () => {
    const asked = meeting([
      "you: Can you hear me okay?",
      "s1: Yeah, loud and clear.",
      ...filler(4),
      "you: Can you remind me of the Quillmark numbers?",
      "s1: Yeah. So Quillmark came in at point six cents per message on our current volume, which is roughly four million messages a month.",
      ...filler(4),
      "you: Can you generate twenty promo codes for the press?",
      "s1: Sure, that's two minutes in the console.",
    ]);
    expect(asked.commitments.map(({ evidence }) => evidence)).toEqual([[13, 14]]);
  });

  test("a promise said twice over is read once, and one that explains is none", () => {
    const said = meeting([
      "s1: Just that I'll, I'll need the final volume numbers for the Quillmark contract.",
      ...filler(4),
      "you: That's exactly why I'll cut the roadmap tangents today.",
      ...filler(4),
      "s2: I'll, uh, I'll draft the Quillmark migration plan by Friday.",
    ]);
    expect(said.commitments.map(({ ref, dues }) => [ref, dues])).toEqual([[11, ["by Friday"]]]);
  });

  test("muting and sharing a screen run the call and are no task", () => {
    const said = meeting([
      "s1: Sorry, I'm eating, I'll mute when I'm not talking to you all.",
      ...filler(4),
      "s2: Sure. Let me share my screen with the timeline doc.",
      ...filler(4),
      "s2: Wyciszę się na chwilę, bo sąsiad wierci ścianę.",
      ...filler(4),
      "s1: I'll share the Quillmark timeline doc with legal.",
    ]);
    expect(said.commitments.map(({ ref }) => ref)).toEqual([16]);
  });

  test("without a deadline, a line that names under three words of the work is no commitment", () => {
    const said = meeting([
      "you: The partners moved offices last year.",
      "s1: I'll send it to you.",
      ...filler(4),
      "s2: Okej, dopytam.",
      ...filler(4),
      "s1: Then I'll redesign the pricing page.",
      ...filler(4),
      "s2: I'll ping you. By Friday.",
    ]);
    expect(said.commitments.map(({ ref }) => ref)).toEqual([12, 17]);
  });

  test("the task takes its owner and lines from the commitment, and a commitment marked none adds nothing", () => {
    const checked = checkPart(
      part({
        commitments: {
          2: { status: "agreed", task: "Send the Quillmark contract to the lawyer.", due: "" },
          9: { status: "agreed", task: "Book the Bergen venue for the offsite.", due: "" },
          16: { status: "none" },
        },
      }),
      transcript,
      speakers,
    );

    expect(checked.tasks).toEqual([
      {
        text: "Send the Quillmark contract to the lawyer.",
        evidence: [2, 4],
        owner: "s1",
        due: "By Wednesday",
      },
      {
        text: "Book the Bergen venue for the offsite.",
        evidence: [9, 10],
        owner: "s2",
        due: null,
      },
    ]);
  });

  test("a dated promise whose number got another commitment's task is told in the speaker's words", () => {
    const promises = meeting([
      "s1: Okay, so I'll sort the January invoice out with accounting so it never goes out. By the end of December.",
      ...filler(3),
      "s2: I'll set up alerts on the calendar loading time by Friday.",
    ]);

    const checked = checkPart(
      part({
        commitments: {
          1: { status: "agreed", task: "Set up alerts on the calendar loading time.", due: "" },
          5: { status: "agreed", task: "Set up alerts on the calendar loading time.", due: "" },
        },
      }),
      promises,
      speakers,
    );

    expect(checked.tasks.map(({ text, owner, due }) => [text, owner, due])).toEqual([
      ["Set up alerts on the calendar loading time.", "s2", "by Friday"],
      [
        "Sort the January invoice out with accounting so it never goes out.",
        "s1",
        "By the end of December",
      ],
    ]);
  });

  test("a task that mixes its promise with another one's is dropped when that one has its own task", () => {
    const promises = meeting([
      "you: I'll draft the offsite agenda with one full customer day and send it around by January tenth.",
      ...filler(4),
      "s1: Can sales bring the customers? I'd like to pick who comes.",
      "you: Yes, you pick. I'll make sure the agenda gives the guests real time on stage.",
    ]);

    const checked = checkPart(
      part({
        commitments: {
          1: {
            status: "agreed",
            task: "Draft the offsite agenda with one full customer day and send it around.",
            due: "January tenth",
          },
          7: { status: "agreed", task: "Pick who brings the customers for the offsite.", due: "" },
        },
      }),
      promises,
      speakers,
    );

    expect(checked.tasks.map(({ text, due }) => [text, due])).toEqual([
      ["Draft the offsite agenda with one full customer day and send it around.", "January 10"],
    ]);
    expect(checked.dropped).toEqual([
      { rule: "support", text: "Pick who brings the customers for the offsite." },
    ]);
  });

  test("a task that names its own speaker as the one it is for goes to the one spoken to", () => {
    const promises = meeting([
      "you: I'll have the listing draft ready for a brand voice pass.",
      "s2: Deal. I'll send you the brand voice document and the screenshot templates.",
      ...filler(4, "s1"),
      "you: The designer mails twenty ideas a night to Speaker 1.",
      "s2: I'll forward all twenty of those emails to you then.",
    ]);
    const told = (ref: number, task: string) =>
      checkPart(
        part({ commitments: { [ref]: { status: "agreed", task, due: "" } } }),
        promises,
        speakers,
      ).tasks.map(({ text, owner }) => [text, owner]);

    expect(
      told(2, "Send the brand voice document and the screenshot templates to Speaker 2."),
    ).toEqual([["Send the brand voice document and the screenshot templates to You.", "s2"]]);
    expect(told(8, "Forward all twenty emails from Speaker 1 to Speaker 2.")).toEqual([]);
  });

  test("an empty deadline the model wrote into a task is cut off", () => {
    const promises = meeting([
      "you: I'll send the Corvane contract to Halina once we have a draft.",
    ]);

    const checked = checkPart(
      part({
        commitments: {
          1: {
            status: "agreed",
            task: 'Send the Corvane contract to Halina once a draft is ready by "".',
            due: '""',
          },
        },
      }),
      promises,
      speakers,
    );

    expect(checked.tasks.map(({ text, due }) => [text, due])).toEqual([
      ["Send the Corvane contract to Halina once a draft is ready.", null],
    ]);
  });

  test("a promise that only says when dates the task it follows and is no task of its own", () => {
    const tasks = (first: string, due: string) =>
      checkPart(
        part({
          commitments: {
            1: {
              status: "agreed",
              task: "Open a pull request for the Corvane export quotes.",
              due,
            },
            3: { status: "agreed", task: "Fix it today.", due: "today" },
          },
        }),
        meeting([
          `s1: ${first}`,
          "s2: Is that the Corvane export?",
          "s1: Yes, the missing quotes. I'll fix it today.",
        ]),
        speakers,
      ).tasks.map((task) => [task.text, task.due]);

    // The same when the model wrote another promise's task there and code tells it instead.
    expect(
      checkPart(
        part({
          commitments: {
            1: {
              status: "agreed",
              task: "Open a pull request for the Corvane export quotes.",
              due: "",
            },
            3: { status: "agreed", task: "Open a pull request for the Corvane export.", due: "" },
          },
        }),
        meeting([
          "s1: I'll open a pull request for the Corvane export quotes.",
          "s2: Is that the Corvane export?",
          "s1: Yes, the missing quotes. I'll fix it today.",
        ]),
        speakers,
      ).tasks.map((task) => [task.text, task.due]),
    ).toEqual([["Open a pull request for the Corvane export quotes.", "today"]]);
    expect(tasks("I'll open a pull request for the Corvane export quotes.", "")).toEqual([
      ["Open a pull request for the Corvane export quotes.", "today"],
    ]);
    expect(
      tasks("I'll open a pull request for the Corvane export quotes by Thursday.", "by Thursday"),
    ).toEqual([["Open a pull request for the Corvane export quotes.", "by Thursday"]]);
  });

  test("work that goes into the sprint has no deadline", () => {
    const promises = meeting(
      [
        "s1: Eksport faktur Corvane czeka od miesiąca.",
        "s2: To ja to wrzucę do sprintu od razu po spotkaniu.",
      ],
      "pl",
    );

    const checked = checkPart(
      part({
        commitments: {
          2: {
            status: "agreed",
            task: "Wrzucić eksport faktur Corvane do sprintu od razu po spotkaniu.",
            due: "",
          },
        },
      }),
      promises,
      speakers,
    );

    expect(checked.tasks.map(({ due }) => due)).toEqual([null]);
  });

  test("of two dates in a promise the one said as the deadline is the due, whichever the model took", () => {
    const promises = meeting([
      "you: I'll send the vendor the non-renewal notice. I'll do it well before July first, probably next week.",
    ]);

    const checked = checkPart(
      part({
        commitments: {
          1: {
            status: "agreed",
            task: "Send the vendor the non-renewal notice well before July first.",
            due: "next week",
          },
        },
      }),
      promises,
      speakers,
    );

    expect(checked.tasks.map(({ due }) => due)).toEqual(["before July first"]);
  });

  test("a Polish promise told in the speaker's words starts at its verb", () => {
    const promises = meeting(
      [
        "s1: Dobra, to ja to załatwię z księgowością, żeby faktura za styczeń nie poszła. Do końca grudnia.",
        ...filler(3),
        "s2: Ustawię alerty na czas ładowania kalendarza do piątku.",
      ],
      "pl",
    );

    const checked = checkPart(
      part({
        commitments: {
          1: { status: "agreed", task: "Ustawić alerty na czas ładowania kalendarza.", due: "" },
          5: { status: "none" },
        },
      }),
      promises,
      speakers,
    );

    expect(checked.tasks.map(({ text, owner }) => [text, owner])).toEqual([
      ["Ustawić alerty na czas ładowania kalendarza.", "s2"],
      ["Załatwię z księgowością, żeby faktura za styczeń nie poszła.", "s1"],
    ]);
  });

  test("a due that names no time is no due", () => {
    const checked = checkPart(
      part({
        actions: [
          {
            evidence: [1],
            task: "Sort the January invoice out with accounting.",
            owner: "Speaker 1",
            due: "not specified",
            status: "agreed",
          },
        ],
      }),
      meeting(["s1: Someone has to sort the January invoice out with accounting.", ...filler(2)]),
      speakers,
    );

    expect(checked.tasks.map(({ due }) => due)).toEqual([null]);
  });

  test("a task written under the wrong line number goes to the commitment that says it", () => {
    const checked = checkPart(
      part({
        commitments: {
          2: { status: "agreed", task: "Write the offsite agenda and travel notes.", due: "" },
          16: { status: "none" },
        },
      }),
      transcript,
      speakers,
    );

    expect(checked.tasks.map(({ owner, evidence }) => [owner, evidence])).toEqual([
      ["you", [16]],
      ["s1", [2, 4]],
    ]);
  });

  test("an idea, a finished task and a task the lines do not say are dropped", () => {
    const checked = checkPart(
      part({
        commitments: {
          2: { status: "done", task: "Send the Quillmark contract to the lawyer.", due: "" },
          9: { status: "agreed", task: "Order new laptops for the design team.", due: "" },
          16: { status: "idea", task: "Write the offsite agenda.", due: "" },
        },
      }),
      transcript,
      speakers,
    );

    expect(checked.tasks).toEqual([]);
    expect(checked.dropped.map(({ rule }) => rule)).toEqual(["status", "support", "status"]);
  });

  test("a decision that only restates a speaker's commitment is that speaker's task, not a decision", () => {
    const checked = checkPart(
      part({
        decisions: [
          { evidence: [2], text: "Speaker 1 sends the Quillmark contract.", status: "final" },
          { evidence: [16], text: "I'll write the offsite agenda.", status: "final" },
          { evidence: [16], text: "Speaker 2 writes the offsite agenda.", status: "final" },
          { evidence: [2], text: "The Quillmark contract goes to the lawyer.", status: "final" },
        ],
      }),
      transcript,
      speakers,
    );

    expect(checked.decisions.map(({ text }) => text)).toEqual([
      "The Quillmark contract goes to the lawyer.",
    ]);
  });
});

test("a decision that only says someone agreed is the line copied, and is dropped", () => {
  const checked = checkPart(
    part({
      decisions: [
        { evidence: [2], text: "Agreed, with the exit clause.", status: "final" },
        { evidence: [3], text: "Yep.", status: "final" },
        { evidence: [1], text: "Quillmark is renewed with the exit clause.", status: "final" },
      ],
    }),
    meeting([
      "you: We renew Quillmark for two years, with the exit clause.",
      "s1: Agreed, with the exit clause.",
      "s2: Yep.",
    ]),
    speakers,
  );

  expect(checked.decisions.map(({ text }) => text)).toEqual([
    "Quillmark is renewed with the exit clause.",
  ]);
  expect(checked.dropped).toEqual([
    { rule: "speech", text: "Agreed, with the exit clause." },
    { rule: "fragment", text: "Yep." },
  ]);
});

test("a decision read from the agenda or the lines that settle it is dropped", () => {
  const transcript = meeting([
    "you: So, agenda. Budget first, then hiring, then the Quillmark renewal.",
    "s1: Can the renewal not be last?",
    "you: It goes before hiring. And I'm keeping ten minutes for it.",
    ...filler(8),
    "you: We renew Quillmark for one year and put it on the board agenda.",
  ]);
  const checked = checkPart(
    part({
      decisions: [
        {
          evidence: [1, 2],
          text: "The order is budget, hiring, then the Quillmark renewal.",
          status: "final",
        },
        {
          evidence: [3],
          text: "The renewal goes before hiring, with ten minutes kept for it.",
          status: "final",
        },
        { evidence: [12], text: "Quillmark is renewed for one year.", status: "final" },
      ],
    }),
    transcript,
    speakers,
  );

  expect(checked.decisions.map(({ text }) => text)).toEqual(["Quillmark is renewed for one year."]);
  expect(checked.dropped).toEqual([
    { rule: "status", text: "The order is budget, hiring, then the Quillmark renewal." },
    { rule: "status", text: "The renewal goes before hiring, with ten minutes kept for it." },
  ]);
});

test("a placeholder item is left out and not counted as dropped", () => {
  const checked = checkPart(
    part({
      decisions: [{ evidence: [1], text: "How did you get here today?", status: "none" }],
      actions: [{ evidence: [1], owner: "You", task: "", due: "", status: "none" }],
      questions: [{ evidence: [1], text: "", status: "none" }],
    }),
    meeting(["you: How did you get here today? My tram stood for twenty minutes."]),
    speakers,
  );

  expect(checked).toMatchObject({ decisions: [], tasks: [], questions: [], dropped: [] });
});

test("a later line takes a task over when it says so to the first owner", () => {
  const transcript = meeting([
    "s1: I'll call Odeta about the repair plan.",
    ...filler(6, "s2"),
    "s1: She will want numbers.",
    "you: So I'm changing that. I'll call her, not you.",
    ...filler(6, "s2"),
    "you: To ja to wezmę, zadzwonię też do właściciela.",
  ]);

  expect(takesOver({ evidence: [9] }, { owner: "s1" }, transcript)).toBe(true);
  expect(takesOver({ evidence: [9] }, { owner: "s3" }, transcript)).toBe(false);
  expect(takesOver({ evidence: [16] }, { owner: "s1" }, transcript)).toBe(false);
  expect(takesOver({ evidence: [16] }, { owner: "s2" }, transcript)).toBe(false);
});

test("a task that answers a request to take the work over takes it from the one who had it", () => {
  const transcript = meeting([
    "s3: The billing docs are out of date.",
    "s2: I'll update the billing docs for the new endpoint.",
    ...filler(6, "s1"),
    "s2: I won't get to the billing docs before the release.",
    "you: Would you be able to take over the billing docs?",
    "s1: Yes, I'll update the billing docs by Tuesday.",
  ]);

  expect(takesOver({ evidence: [11] }, { owner: "s2" }, transcript)).toBe(true);
  expect(takesOver({ evidence: [11] }, { owner: "s3" }, transcript)).toBe(false);
});

test("a promise said again with twice as much in it is keyed by the fuller line, and a promise of other work stands alone", () => {
  const { commitments } = meeting([
    "you: The price list and the delivery threshold both change for the sale.",
    "s1: I'll set the threshold with the discount.",
    "you: And who builds the sale page and the banners?",
    "s1: Me. I'll build the sale page, set the discount without the grinders, and the delivery threshold.",
    ...filler(8),
    "s1: I'll order the beans from the roastery on Friday.",
    "s2: They were two days late last time.",
    "s1: I'll call them about the pallet as well.",
  ]);

  expect(commitments.map(({ ref, evidence }) => [ref, evidence])).toEqual([
    [4, [2, 4]],
    [13, [13]],
    [15, [15]],
  ]);
});

test("a second promise of other work is its own commitment, and one that dates the first goes on with it", () => {
  const { commitments } = meeting([
    "s1: I'll set up a call with the venue to negotiate the catering price.",
    "you: Great.",
    "s1: And I'll send the insurance form to Ilse in legal once the draft is in.",
    ...filler(8),
    "you: I'll do the store description, the subtitle and the keywords.",
    "s2: Are you sure?",
    "you: Yeah. I'll have a draft by Wednesday the fourth.",
  ]);

  expect(commitments.map(({ ref, evidence, dues }) => [ref, evidence, dues])).toEqual([
    [1, [1], []],
    [3, [3], []],
    [12, [12, 14], ["by Wednesday the fourth"]],
  ]);
});

test('a yes that follows the asker\'s own next promise takes nothing, and neither does a bare "would you?"', () => {
  const { commitments } = meeting([
    "s1: I'll update the pricing model with the new seat price.",
    "s2: Can you share that model with me for the account calls?",
    "s2: And I'll draft the price announcement email for the customers.",
    "you: Yep.",
    ...filler(8),
    "s1: I can take the security questionnaire for the scanning vendor.",
    "you: Would you? The technical parts I can answer in ten minutes.",
    "s1: Deal.",
  ]);

  expect(commitments.map(({ ref, speaker }) => [ref, speaker])).toEqual([
    [1, "s1"],
    [3, "s2"],
    [13, "s1"],
  ]);
});

test("the owner who asks someone to take the job hands it over, and a request for other work does not", () => {
  const transcript = meeting([
    "s1: I'll set up a call with the venue to negotiate the catering price.",
    ...filler(4, "s2"),
    "s1: So can you take the venue call? The catering negotiation?",
    "you: Yeah, I'll take it. I'll do the venue call and push on the catering price.",
    ...filler(4, "s2"),
    "s1: Can you review the venue contract when it comes in?",
    "you: Sure, I'll review the venue contract.",
  ]);

  expect(takesOver({ evidence: [7] }, { owner: "s1" }, transcript)).toBe(true);
  expect(takenOver({ evidence: [7] }, transcript)).toContain("the venue call?");
  expect(takesOver({ evidence: [7] }, { owner: "s2" }, transcript)).toBe(false);
  expect(takesOver({ evidence: [13] }, { owner: "s1" }, transcript)).toBe(false);
});

test("a speaker who says the job is theirs now takes what they go on to promise", () => {
  const transcript = meeting([
    "s2: I'll run the Corvane audit checklist before the tenth.",
    ...filler(4, "s3"),
    "s2: I won't get the audit checklist done in time.",
    "s1: Okay, so that's mine now. I'll run the Corvane audit checklist by the tenth.",
  ]);

  expect(takesOver({ evidence: [7] }, { owner: "s2" }, transcript)).toBe(true);
  expect(takenOver({ evidence: [7] }, transcript)).toContain("Corvane audit checklist");
  expect(takenOver({ evidence: [7] }, transcript)).not.toContain("tenth");
});

test("a request to handle work nobody had hands nothing over", () => {
  const transcript = meeting([
    "s1: I'll book the venue flights for the whole team.",
    ...filler(4, "s2"),
    "s1: Can you handle the visa letters for the two contractors?",
    "you: Sure, I'll handle the visa letters this week.",
  ]);
  const ledger = applyPart(emptyLedger, 1, {
    decisions: [],
    questions: [],
    tasks: [
      { text: "Book the venue flights for the whole team.", evidence: [1], owner: "s1", due: null },
      {
        text: "Handle the visa letters for the two contractors.",
        evidence: [7],
        owner: "you",
        due: null,
      },
    ],
  });

  const kept = dropHandedOver(ledger, (later, earlier) =>
    takesOver(later, earlier, transcript) ? takenOver(later, transcript) : null,
  );

  expect(kept.tasks.map(({ owner }) => owner)).toEqual(["s1", "you"]);
});

test("a hand-over names what is taken", () => {
  const transcript = meeting([
    "s2: The programme leaflet and the posters, I can do those too.",
    ...filler(4, "s1"),
    "you: Let me take the leaflet then. I'll write the programme text and the captions.",
    "s2: Are you sure?",
  ]);

  expect(takesOver({ evidence: [6] }, { owner: "s2" }, transcript)).toBe(true);
  expect(takenOver({ evidence: [6] }, transcript).trim()).toBe("the leaflet then.");
  expect(takenOver({ evidence: [1] }, transcript)).toBe("");
});

describe("a line that takes no task", () => {
  test("is one the speaker negates, hedges, quotes or says about the meeting itself", () => {
    expect(takesTask("I won't send the contract before Monday.")).toBe(false);
    expect(takesTask("If they call, I'll answer.")).toBe(false);
    expect(
      takesTask("Um, just that I'll, I'll need the final volume numbers for the contract."),
    ).toBe(false);
    expect(takesTask("I'll need to check the volume numbers with finance.")).toBe(true);
    expect(takesTask('He wrote "I\'ll send the contract" in the chat.')).toBe(false);
    expect(takesTask("Ja bym wysłała tę umowę.")).toBe(false);
    expect(takesTask("Ja tylko jeszcze zapytam, czy to coś kosztuje.")).toBe(false);
    expect(takesTask("Powiedziałam, że to przekażę.")).toBe(false);
    expect(takesTask("Ja widzę, że wszyscy się skłaniamy do Garbarni.")).toBe(false);
    expect(takesTask("I can't join, but I'll send the notes after.")).toBe(false);
    expect(takesTask("Okay, let me ask you. Can you move the export behind a flag?")).toBe(false);
  });

  test('leaves a request opened with "let me ask you" to the one who says yes', () => {
    const { commitments } = meeting([
      "you: Okay, let me ask you. Can you move the export behind a flag?",
      "s2: Sure, that's easy.",
    ]);

    expect(commitments.map(({ speaker }) => speaker)).toEqual(["s2"]);
  });

  test("is one that says how things are and not what the speaker will do", () => {
    expect(takesTask("And I'll be honest, I don't think the ads are worth it.")).toBe(false);
    expect(takesTask("I'll know more about the notification bug by then.")).toBe(false);
    expect(takesTask("I'm going to need the final volume numbers.")).toBe(false);
    expect(takesTask("Okay. I'll stop asking.")).toBe(false);
    expect(takesTask("Bo ja w tej chwili połowę dnia odpisuję na tickety.")).toBe(false);
  });

  test("does not hide the task taken in the next sentence", () => {
    expect(takesTask("I won't be there on Monday. I'll send the notes after.")).toBe(true);
    expect(takesTask("To ja w takim razie przeprowadzę testy regresyjne.")).toBe(true);
    expect(takesTask("Okej. To ja złożę zamówienie u dostawcy do piątku.")).toBe(true);
    expect(takesTask("To ja skonfiguruję powiadomienia w panelu.")).toBe(true);
  });
});

const lastDeadline = (text: string, language: "en" | "pl" = "en") =>
  deadlinesIn(text, meeting([`you: ${text}`], language)).at(-1) ?? null;

/** The due of the first commitment in a meeting of these lines. */
const due = (said: readonly string[], language: "en" | "pl" = "en", stated = "", text = "") => {
  const transcript = meeting(said, language);
  const [first] = transcript.commitments;
  return first ? dueOf(first, { text, due: stated }, said.join("\n"), transcript) : null;
};

describe("the deadline said with a commitment", () => {
  test("is read as it was said, and the last one wins", () => {
    expect(lastDeadline("I'll have it in before wave one, so, uh, by Sunday night.")).toBe(
      "by Sunday night",
    );
    expect(
      lastDeadline("I'll submit it for review by Friday the sixth, with manual release on."),
    ).toBe("by Friday the sixth");
    expect(
      lastDeadline("Załatwię to przed fakturami za styczeń, czyli do końca grudnia.", "pl"),
    ).toBe("przed fakturami za styczeń, czyli do końca grudnia");
    expect(lastDeadline("Wyślę to do Wplatomatu24 do poniedziałku.", "pl")).toBe("do poniedziałku");
    expect(lastDeadline("Ja do niej zadzwonię. Jutro przed południem.", "pl")).toBe(
      "Jutro przed południem",
    );
  });

  test('is also read from the speaker\'s answer to "by when?"', () => {
    const transcript = meeting([
      "s1: I'll build the Black Week landing page and set the discount.",
      "you: By when?",
      "s1: By the twentieth, so there is a weekend to check it.",
    ]);

    expect(transcript.commitments).toEqual([
      { ref: 1, evidence: [1], speaker: "s1", dues: ["By the twentieth"] },
    ]);
  });

  test("is not read from words that only look like one", () => {
    expect(lastDeadline("I'll do it, this is on me.")).toBeNull();
    expect(lastDeadline("I'll do ten of them.")).toBeNull();
    expect(lastDeadline("I'll do the build by Friday the sixth.")).toBe("by Friday the sixth");
    expect(lastDeadline("W środę do niej dzwonię i to ustalę.", "pl")).toBe("W środę");
    expect(lastDeadline("Wyślę umowę do Olka.", "pl")).toBeNull();
  });

  test("is the one said with the promise, with a spelled day in digits", () => {
    expect(
      due([
        "you: I'll order the beans from the roaster by Friday.",
        "s1: Will they arrive in time?",
        "you: Yes, if I order on Friday, they're here before the twenty-third.",
      ]),
    ).toBe("by Friday");
    expect(
      due(
        [
          "s2: Dobra, ja to ogarnę. Zbiorę oferty od drukarni i wybiorę termin na koniec maja. Do końca tygodnia będę miała oferty.",
        ],
        "pl",
      ),
    ).toBe("Do końca tygodnia");
    expect(
      due(
        [
          "s2: Tak, ja to zrobię. Przygotuję ulotki, plakaty do drukarni do dwunastego, a ulotki pójdą dwudziestego czwartego.",
        ],
        "pl",
      ),
    ).toBe("do 12");
    expect(
      due(["s2: Ja ustawię kampanię w wyszukiwarce, start dwudziestego czwartego."], "pl"),
    ).toBe("24");
    expect(
      due(
        [
          "s1: Ja przetestuję płatności na kopii sklepu.",
          "you: Kiedy dasz radę?",
          "s1: Do środy, siódmego.",
        ],
        "pl",
      ),
    ).toBe("Do środy, 7");
    expect(
      due([
        "s1: I'll write the onboarding guide.",
        "you: When can you have a draft?",
        "s1: A draft by, um, Wednesday the fourteenth?",
      ]),
    ).toBe("by Wednesday the 14");
    expect(due(["s1: I'll write the onboarding guide for the new hires."], "en", "by Monday")).toBe(
      null,
    );
    expect(
      due(["s1: I'll write the onboarding guide for the new hires by Monday."], "en", "Friday"),
    ).toBe("by Monday");
  });

  test("stays the model's when the task or its lines say it", () => {
    const fix = [
      "s1: Okej. To ja skonfiguruję alert w panelu i automatyczne cofanie. Do poniedziałku, żeby było gotowe przed wdrożeniem.",
      "you: Super.",
      "s1: Dzięki. Może w ogóle zrobimy to razem, w czwartek.",
    ];

    expect(due(fix, "pl", "w czwartek", "Zrobić to razem w czwartek")).toBe("w czwartek");
    expect(due(fix, "pl")).toBe("Do poniedziałku");
    expect(due(fix, "pl", "do środy", "Skonfigurować alert w panelu")).toBe("Do poniedziałku");
  });

  test("is replaced when the lines say other days than the model's", () => {
    const webinar = [
      "s1: Ja. Przygotuję szkolenie dla klientów, scenariusz i zaproszenia. Tydzień przed premierą, czyli w okolicach dziewiątego, dziesiątego marca.",
    ];

    expect(due(webinar, "pl", "19 marca")).toBe("9, 10 marca");
    expect(due(webinar, "pl", "10 marca")).toBe("10 marca");
  });

  test("is the one nearest the promise, never two from different sentences", () => {
    const venue = [
      "s1: I need to book things fast, because the group rate is only held until the end of next week.",
      ...filler(3),
      "s1: I'll book the venue and the hotel block. Before Christmas. Most of the hotel can be cancelled for free until February, so nothing is lost.",
    ];

    expect(due(venue, "en", "end of next week")).toBe("Before Christmas");
    expect(due(venue)).toBe("Before Christmas");
    expect(
      due([
        "s1: I'll apply the credits in billing before the July invoice run. The run is on the first, so I'll have them in by the twenty-ninth to be safe.",
      ]),
    ).toBe("by the 29");
  });

  test("is not read from a sentence about something else", () => {
    expect(
      meeting([
        "you: For you, two things. The release, and then planning for the next sprint. I'll switch to English when it concerns the release notes, okay?",
      ]).commitments.map(({ dues }) => dues),
    ).toEqual([[]]);
    expect(
      meeting(
        [
          "s1: Umowa kończy się sama dwudziestego ósmego. Trzeba tylko napisać właścicielowi, że nie przyjmujemy nowej umowy. To jest jedno zdanie, napiszę maila do właściciela przy okazji.",
        ],
        "pl",
      ).commitments.map(({ dues }) => dues),
    ).toEqual([[]]);
  });

  test("is read around the promise", () => {
    expect(
      due(
        [
          "s2: No to ja przygotuję raport z obu awarii. Co się stało, ile trwało i dlaczego. I do tego krótki opis problemu. Po polsku, bez żargonu. Do piątku.",
        ],
        "pl",
      ),
    ).toBe("Do piątku");
    expect(
      due(
        [
          "you: Wiesz co, ja i tak w środę dzwonię do niej w sprawie faktur. To ja to z nią ustalę.",
        ],
        "pl",
      ),
    ).toBe("w środę");
  });

  test("moves when a later line moves the task", () => {
    const transcript = meeting([
      "s1: I'll send the brochure to the printer by the third.",
      ...filler(6),
      "s2: Can the brochure go to the printer on the ninth instead?",
    ]);

    expect(transcript.commitments[0]?.dues).toEqual(["on the ninth"]);
  });

  test("moves when a recogniser ran the promise into its opening words", () => {
    const transcript = meeting([
      "s1: Okay so I'll put the brochure together and send it to the printer",
      ...filler(6),
      "s2: So the brochure can go to the printer on the ninth instead",
    ]);

    expect(dueOf(transcript.commitments[0]!, { text: "", due: "" }, "", transcript)).toBe(
      "on the 9",
    );
  });

  test("of a promise made in the meeting's other language stays as it was said", () => {
    const transcript = meeting(
      [
        "you: Kiedy możemy się spodziewać nowego cennika na stronie?",
        "s1: I can finish the price list and publish the page by this Friday.",
      ],
      "pl",
    );

    expect(
      dueOf(
        transcript.commitments[0]!,
        { text: "Dokończyć cennik i opublikować stronę do piątku.", due: "do piątku" },
        "",
        transcript,
      ),
    ).toBe("by this Friday");
  });

  test("is taken from the request when the promise names none", () => {
    const transcript = meeting([
      "s1: The supplier can only meet the week of the twenty-second, and I'm away then.",
      "s1: So can you take the supplier meeting?",
      "you: Sure, I'll take the supplier meeting and push on the price.",
    ]);
    const [commitment] = transcript.commitments;

    expect(commitment?.dues).toEqual([]);
    expect(dueOf(commitment!, { text: "", due: "" }, "", transcript)).toBe("the week of the 22");
  });

  test("is written as said, not as the model translated it", () => {
    const transcript = meeting(
      [
        "s1: Dostawca może się spotkać tylko do końca miesiąca, a mnie wtedy nie będzie.",
        "s1: Możesz wziąć spotkanie z dostawcą?",
        "you: Jasne, wezmę spotkanie z dostawcą.",
      ],
      "pl",
    );
    const [commitment] = transcript.commitments;

    expect(dueOf(commitment!, { text: "", due: "by the end of the month" }, "", transcript)).toBe(
      "do końca miesiąca",
    );
  });

  test("said in both languages of the meeting is the one in the meeting's language", () => {
    expect(
      due(
        [
          "s1: Dobra, to ja założę tickety na płatności, zrobię to do jutra.",
          "s1: I'll create the payment tickets by tomorrow, okay? Can you review them after?",
        ],
        "pl",
      ),
    ).toBe("do jutra");
  });

  test("of a task the model found alone is the line's when the model reworded it", () => {
    const transcript = meeting(
      ["you: Kto ma dyżur?", "s1: Mirka ma dyżur cały tydzień po release, do środy."],
      "pl",
    );
    const task = (stated: string) =>
      checkPart(
        part({
          actions: [
            {
              evidence: [2],
              owner: "Speaker 1",
              task: "Wziąć dyżur po release.",
              due: stated,
              status: "agreed",
            },
          ],
        }),
        transcript,
        speakers,
      ).tasks.map((found) => found.due);

    expect(task("whole week after the release")).toEqual(["do środy"]);
    expect(task("w środę")).toEqual(["w środę"]);
  });
});

const deadlines = (text: string, language: "en" | "pl" = "en") =>
  deadlinesIn(text, meeting([], language));

test("a weekday said alone is the deadline where its clause ends, and names something else before a noun", () => {
  const { commitments } = meeting([
    "s1: I'll send the notice text to support Friday so they have time to read it.",
    ...filler(8),
    "s1: I'll rewrite the agenda for the Monday planning call with the vendors.",
  ]);

  expect(commitments.map(({ ref, dues }) => [ref, dues])).toEqual([
    [1, ["Friday"]],
    [10, []],
  ]);
});

describe("a date said in a line", () => {
  test("is read without a word before it when it can only be a date", () => {
    expect(deadlines("Kampania rusza dwudziestego czwartego.", "pl")).toEqual([
      "dwudziestego czwartego",
    ]);
    expect(deadlines("Webinar zrobimy w okolicach piątego, szóstego kwietnia.", "pl")).toEqual([
      "piątego, szóstego kwietnia",
    ]);
    expect(deadlines("Then June 3 for the review, and Tuesday the twelfth for the demo.")).toEqual([
      "June 3",
      "Tuesday the twelfth",
    ]);
    expect(deadlines("Mail pójdzie 20 czwartego.", "pl")).toEqual(["20 czwartego"]);
  });

  test("is not a number that only looks like a day", () => {
    expect(deadlines("Trzeciego pomysłu nie mamy, drugiego też nie.", "pl")).toEqual([]);
    expect(deadlines("We need two of them on the second floor.")).toEqual([]);
    expect(deadlines("I'll make it recurring, 30 minutes.")).toEqual([]);
  });

  test("reads the weekday, the month and the relative day in their Polish forms", () => {
    expect(deadlines("Zrobię to w przyszły czwartek.", "pl")).toEqual(["w przyszły czwartek"]);
    expect(deadlines("Odeślę to na poniedziałek.", "pl")).toEqual(["na poniedziałek"]);
    expect(deadlines("Będzie gotowe pojutrze.", "pl")).toEqual(["pojutrze"]);
    expect(deadlines("Zamknę to do końca miesiąca.", "pl")).toEqual(["do końca miesiąca"]);
    expect(deadlines("Wyślę raport do 15:00.", "pl")).toEqual(["do 15:00"]);
    expect(deadlines("Dam znać w ciągu tygodnia.", "pl")).toEqual(["w ciągu tygodnia"]);
    expect(deadlines("Odpiszę jutro albo w środę.", "pl")).toEqual(["jutro albo w środę"]);
    expect(deadlines("I'll have it by the end of next week.")).toEqual(["by the end of next week"]);
  });

  test("keeps the hour said with it", () => {
    expect(deadlines("Sure. Four o'clock tomorrow should work, it's a small change.")).toEqual([
      "Four o'clock tomorrow",
    ]);
    expect(deadlines("I'll send the slides by 3 pm.")).toEqual(["by 3 pm"]);
    expect(deadlines("I'll send the slides by Monday I am sure.")).toEqual(["by Monday"]);
  });

  test("reads a holiday as a date", () => {
    expect(deadlines("I'll order the badges. Before Easter, ideally.")).toEqual(["Before Easter"]);
    expect(deadlines("Zamówię identyfikatory przed świętami.", "pl")).toEqual(["przed świętami"]);
  });

  test("ends where the date ends, and one said twice is one", () => {
    expect(deadlines("Złożę zamówienie do piątku na jakieś dwanaście tysięcy.", "pl")).toEqual([
      "do piątku",
    ]);
    expect(deadlines("Do dwudziestego, do piątku.", "pl")).toEqual(["Do dwudziestego, do piątku"]);
    expect(deadlines("Myślę, że do czwartku, dwunastego.", "pl")).toEqual([
      "do czwartku, dwunastego",
    ]);
  });

  test("is not one said in a condition or a reason", () => {
    expect(deadlines("If we launch on the tenth, then, uh, by the third?")).toEqual([
      "by the third",
    ]);
    expect(deadlines("Do piątku, żeby był weekend, zanim w poniedziałek ruszymy.", "pl")).toEqual([
      "Do piątku",
    ]);
  });
});

const moved = (earlier: string, later: string, language: "en" | "pl" = "en") =>
  movesDate(earlier, later, meeting([], language));

describe("a moved date", () => {
  test("is another day in the same month, written in digits or words", () => {
    expect(moved("We launch on Tuesday, November 10.", "The launch moves to November 17.")).toBe(
      true,
    );
    expect(moved("Launch on the 10th of November.", "Launch is November seventeenth.")).toBe(true);
    expect(
      moved("Premiera w poniedziałek drugiego marca.", "Premiera szesnastego marca.", "pl"),
    ).toBe(true);
  });

  test("is not a second date that the later item repeats, or a date in another month", () => {
    expect(
      moved("Banners by November 18, launch mail on November 23.", "The sale starts November 23."),
    ).toBe(false);
    expect(moved("The plan is due January 15.", "The switch is on February 1.")).toBe(false);
  });
});

describe("a proposal two others accept", () => {
  test("is found with the proposal and the first acceptance as its lines", () => {
    const transcript = meeting([
      "s2: Which days do we keep for the new office?",
      "you: I'd go with Tuesday and Thursday in the new office.",
      "s1: Tuesday and Thursday works for me.",
      "s2: Me too.",
    ]);

    expect(transcript.agreed).toEqual([{ evidence: [2, 3], from: 2, to: 4 }]);
  });

  test.each([
    [
      "one acceptance",
      ["you: I'd go with Tuesday and Thursday in the new office.", "s1: Works for me."],
    ],
    [
      "the proposer agreeing with the one who accepted",
      [
        "you: I'd go with Tuesday and Thursday in the new office.",
        "s1: Works for me.",
        "you: Agreed.",
      ],
    ],
    [
      "a refusal",
      [
        "you: I'd go with Tuesday and Thursday in the new office.",
        "s1: Works for me.",
        "s2: Not agreed, Thursday is bad for me.",
      ],
    ],
    [
      "a second acceptance long after the first",
      [
        "you: I'd go with Tuesday and Thursday in the new office.",
        "s1: Works for me.",
        ...filler(6, "you"),
        "s2: Sounds good.",
      ],
    ],
  ])("%s is not enough", (_, said) => {
    expect(meeting(said).agreed).toEqual([]);
  });

  test("Polish acceptances count, and a refusal does not", () => {
    const proposal = "you: Ja bym dał wtorek i czwartek jako dni biurowe.";

    expect(
      meeting([proposal, "s1: Wtorek i czwartek mi pasuje.", "s2: Mi też."], "pl").agreed,
    ).toEqual([{ evidence: [1, 2], from: 1, to: 3 }]);
    expect(
      meeting([proposal, "s1: Wtorek i czwartek mi pasuje.", "s2: Mi nie pasuje."], "pl").agreed,
    ).toEqual([]);
  });
});

describe("a decision to call something off that a later one puts back on", () => {
  const transcript = meeting([
    "you: So, okay. No offsite this year. We cancel it and hire the designer with the money.",
    "s1: We renew the hosting contract for one more year.",
    ...filler(8),
    "s1: Two things changed since the morning, the hotel is cheaper now.",
    "you: Okay. The offsite is back on, in Tallinn, capped at forty thousand.",
    "s2: Tallinn in March it is.",
  ]);
  const cancelled = {
    text: "No offsite this year; the money goes to the designer.",
    evidence: [1],
  } as const;
  const renewed = { text: "The hosting contract is renewed for one year.", evidence: [2] } as const;
  const porto = {
    text: "The offsite is in Tallinn, capped at forty thousand.",
    evidence: [12],
  } as const;

  test("is read from the lines: the earlier one calls off, the later one is said near 'back on'", () => {
    expect(putsBackOn(cancelled, porto, transcript)).toBe(true);
  });

  test("a decision that calls nothing off is not put back on, and a cancellation is not one", () => {
    expect(putsBackOn(renewed, porto, transcript)).toBe(false);
    expect(putsBackOn(renewed, cancelled, transcript)).toBe(false);
  });
});

test("a reply of one word is not a decision, and a decision of two words is", () => {
  const transcript = meeting(
    [
      "you: To co, bierzemy Lipnika, tak jak mówiliśmy, od września?",
      "s1: Zgoda.",
      "s2: Jasne.",
      "you: Bierzemy Lipnika.",
    ],
    "pl",
  );
  const checked = checkPart(
    part({
      decisions: [
        { evidence: [2], text: "Zgoda.", status: "final" },
        { evidence: [3], text: "Jasne.", status: "final" },
        { evidence: [4], text: "Bierzemy Lipnika.", status: "final" },
      ],
    }),
    transcript,
    speakers,
  );

  expect(checked.decisions.map(({ text }) => text)).toEqual(["Bierzemy Lipnika."]);
  expect(checked.dropped.map(({ rule }) => rule)).toEqual(["speech", "fragment"]);
});

const decided = (said: readonly string[], text: string, evidence: number[], language?: "pl") =>
  checkPart(
    part({ decisions: [{ evidence, text, status: "final" }] }),
    meeting(said, language),
    speakers,
  ).decisions.map((decision) => decision.text);

describe("a decision that changes nothing from now on", () => {
  test("what a speaker will tell others is no decision", () => {
    const said = [
      "s1: Can I tell Fernhill anything about the outage?",
      "you: You can tell them we found a routing issue and it is fixed.",
      "s2: I'll say we're moving the queue to a host with two regions. I won't promise a date.",
    ];
    expect(decided(said, "You can tell Fernhill a routing issue was found.", [2])).toEqual([]);
    expect(decided(said, "The queue moves to a host with two regions.", [3])).toEqual([]);
    expect(
      decided(
        ["you: Nie tłumaczymy się. Ale możemy powiedzieć, że zmieniamy hosting na Granit."],
        "Zmieniamy hosting na Granit.",
        [1],
        "pl",
      ),
    ).toEqual([]);
  });

  test("work done before the meeting is no decision", () => {
    const said = [
      "s1: The mail records were broken. That's fixed, I finished it this morning.",
      "s2: We move the reminders to the new pool from Monday.",
    ];
    expect(decided(said, "The mail records were fixed.", [1])).toEqual([]);
    expect(decided(said, "The reminders move to the new pool from Monday.", [2])).toEqual([
      "The reminders move to the new pool from Monday.",
    ]);
  });

  test("an instruction not to act is no decision", () => {
    const said = [
      "s2: If delivery drops we might keep the old vendor as a fallback.",
      "you: Let's not plan for that now. We'll talk about it then.",
    ];
    expect(decided(said, "Do not plan for keeping the old vendor as a fallback.", [1])).toEqual([]);
  });

  test("a proposal asked as a question decides only when someone accepts it", () => {
    const asked = [
      "s1: Can we just have a rule? Any outage, the status page is updated within an hour.",
      "s2: Right.",
      "you: Who writes it though?",
    ];
    expect(decided(asked, "The status page is updated within an hour of any outage.", [1])).toEqual(
      [],
    );
    const accepted = [
      "s1: Can we just have a rule? Any outage, the status page is updated within an hour.",
      "s2: Works for me.",
    ];
    expect(
      decided(accepted, "The status page is updated within an hour of any outage.", [1]),
    ).toEqual(["The status page is updated within an hour of any outage."]);
  });

  test("a reply that accepts, copied, is no decision", () => {
    expect(
      decided(
        [
          "s1: We pay both hosts in February.",
          "you: Okej, to akceptowalne. Lepiej podwójnie przez miesiąc niż wcale.",
        ],
        "Okej, to akceptowalne. Lepiej podwójnie przez miesiąc niż wcale.",
        [2],
        "pl",
      ),
    ).toEqual([]);
  });
});

const tasks = (said: readonly string[], fields: Partial<RawPart>) =>
  checkPart(part(fields), meeting(said), speakers).tasks.map(({ text }) => text);
const action = (evidence: number[], task: string) => ({
  evidence,
  owner: "You",
  task,
  due: "",
  status: "agreed" as const,
});

describe("a task that asks for no work", () => {
  test("is a promise that says nothing once its hesitations are gone or runs the turn", () => {
    const said = [
      "s1: Works for me, I'll, um, know more about the printer bug by then.",
      ...filler(3),
      "s2: Yeah, let me, uh, let me share. Can you see the board?",
      ...filler(3),
      "s1: So, I'll keep the timeline short because the write-up has all of it.",
      ...filler(3),
      "s2: I'll send the printer report to the vendor tomorrow.",
    ];
    const transcript = meeting(said);
    const commitments = Object.fromEntries(
      transcript.commitments.map(({ ref }) => [
        String(ref),
        { status: "agreed" as const, task: transcript.lines[ref - 1]!.text, due: "" },
      ]),
    );

    expect(Object.keys(commitments)).toEqual(["1", "5", "9", "13"]);
    expect(tasks(said, { commitments })).toEqual([
      "I'll send the printer report to the vendor tomorrow.",
    ]);
  });

  test("is one Gemma found itself in lines that hand work to nobody", () => {
    const said = [
      "s2: The tablet on the counter is our whole market.",
      "you: Somebody should put that in the slides.",
      "s1: To ja jeszcze dorzucę jedną rzecz, zanim zdecydujemy.",
      "s2: Ilse sends the market slides on Friday.",
    ];
    expect(
      tasks(said, {
        actions: [
          action([2], "Put the tablet on the counter in the slides."),
          action([3], "Dorzucić jedną rzecz przed decyzją."),
          action([4], "Send the market slides on Friday."),
        ],
      }),
    ).toEqual(["Send the market slides on Friday."]);
  });

  test("is an instruction not to act", () => {
    const said = ["s1: With that clause I can do two years, and I'll start the review."];

    expect(
      tasks(said, {
        commitments: {
          1: { status: "agreed", task: "Do not start the review of the exit clause.", due: "" },
        },
      }),
    ).toEqual([]);
  });
});

const tasksUnder = (
  said: readonly string[],
  commitments: Record<number, string>,
  language: "en" | "pl" = "en",
) =>
  checkPart(
    part({
      commitments: Object.fromEntries(
        Object.entries(commitments).map(([ref, task]) => [
          ref,
          { status: "agreed", task, due: "" },
        ]),
      ),
    }),
    meeting(said, language),
    speakers,
  ).tasks.map(({ text, evidence }) => [text, [...evidence]]);

const afterPriceSheet = (again: string) =>
  checkPart(
    part({
      commitments: {
        1: {
          status: "agreed",
          task: "Send the Dunmore price sheet to the caterer.",
          due: "Friday",
        },
        9: {
          status: "agreed",
          task: "Send the Dunmore price sheet to the caterer by Friday.",
          due: "Friday",
        },
      },
    }),
    meeting([
      "s1: I'll send the Dunmore price sheet to the caterer by Friday.",
      ...filler(6),
      "s2: Do you have the guest count as well?",
      `s1: ${again}`,
    ]),
    speakers,
  ).tasks.map((task) => task.text);

const afterCennik = (again: string) =>
  checkPart(
    part({
      commitments: {
        1: { status: "agreed", task: "Wysłać cennik Dunmore do cateringu.", due: "do piątku" },
        9: {
          status: "agreed",
          task: "Wysłać cennik Dunmore do cateringu do piątku.",
          due: "do piątku",
        },
      },
    }),
    meeting(
      [
        "s1: Wyślę cennik Dunmore do cateringu do piątku.",
        ...filler(6),
        "s2: A masz też liczbę gości?",
        `s1: ${again}`,
      ],
      "pl",
    ),
    speakers,
  ).tasks.map((task) => task.text);

const answeringFigure = (promise: string) => [
  "s2: I think it's closer to eighty.",
  `s1: ${promise}`,
];

describe("a task worded from other lines than its promise", () => {
  test("a promise that points back means the last lines, not a matter named before them", () => {
    const said = [
      "s2: What about the Vellomat stickers?",
      "s1: Only if the printer confirms. Call it a maybe.",
      "s2: Fine, a maybe.",
      "you: Got it.",
      "s1: And the banner? That is a small job.",
      "you: The banner we do for sure.",
      "s2: I'll put it on the order right after the call.",
    ];

    expect(
      tasksUnder(said, { 7: "Put the Vellomat stickers on the order right after the call." }),
    ).toEqual([]);
    expect(tasksUnder(said, { 7: "Put the banner on the order right after the call." })).toEqual([
      ["Put the banner on the order right after the call.", [7]],
    ]);
  });

  test("a task that says the rest of the line and nothing of its promise is dropped", () => {
    const said = [
      "you: On the list today are the spring fair and the budget for the stalls. I'll speak slowly whenever a topic concerns the guests, and they can wave if they get lost.",
    ];

    expect(tasksUnder(said, { 1: "Plan the spring fair and the budget for the stalls." })).toEqual(
      [],
    );
    expect(tasksUnder(said, { 1: "Speak slowly whenever the topic concerns the guests." })).toEqual(
      [["Speak slowly whenever the topic concerns the guests.", [1]]],
    );
  });

  test("a task stays under its own promise when only that one's lines say its names", () => {
    const said = [
      "you: Can you hide the new search behind a feature flag?",
      "s1: Sure, that's easy. The old list stays as the fallback.",
      ...filler(6),
      "you: And the Zorvek account goes into the first group of the flag.",
      "s1: Yes, I can add a rule for a list of account IDs.",
    ];

    expect(
      tasksUnder(said, {
        1: "Hide the new search behind a feature flag.",
        10: "Limit the feature flag to the Zorvek ID.",
      }).map(([, evidence]) => evidence),
    ).toEqual([[1, 2], [10]]);
  });

  test("a promise told in the speaker's words needs a word of what the work is", () => {
    expect(afterPriceSheet("It's in the folder, I'll send it today.")).toEqual([
      "Send the Dunmore price sheet to the caterer.",
    ]);
    expect(afterPriceSheet("I'll send the guest count today.")).toEqual([
      "Send the Dunmore price sheet to the caterer.",
      "Send the guest count today.",
    ]);
  });

  test("saying a promise again names no new work", () => {
    expect(afterCennik("Wyślę dzisiaj mówiłam")).toEqual(["Wysłać cennik Dunmore do cateringu."]);
    expect(afterCennik("Wyślę dzisiaj liczbę gości.")).toHaveLength(2);
  });

  test("settling on a figure once something happens is no task", () => {
    expect(
      tasksUnder(answeringFigure("I'll take eighty the day they sign."), {
        2: "Take eighty the day they sign.",
      }),
    ).toEqual([]);
    expect(
      tasksUnder(answeringFigure("I'll take the eighty chairs back the day they close."), {
        2: "Take the eighty chairs back the day they close.",
      }),
    ).toHaveLength(1);
  });
});

const dueStated = (said: string, task: string, stated: string, language: "en" | "pl") =>
  checkPart(
    part({ commitments: { 1: { status: "agreed", task, due: stated } } }),
    meeting([said], language),
    speakers,
  ).tasks.map((found) => found.due);

test("how long the work takes is not when it is due", () => {
  expect(
    dueStated(
      "s1: Sprawdzę licznik przy testach na próbnym serwerze. To jest, wiesz, pięć minut.",
      "Sprawdź licznik przy testach na próbnym serwerze w pięć minut.",
      "w pięć minut",
      "pl",
    ),
  ).toEqual([null]);
  expect(
    dueStated(
      "s1: I'll check the counter during the trial server tests. It's an hour, tops.",
      "Check the counter during the trial server tests.",
      "an hour",
      "en",
    ),
  ).toEqual([null]);
  expect(
    dueStated(
      "s1: I'll check the counter on the trial server by Friday.",
      "Check the counter on the trial server.",
      "Friday",
      "en",
    ),
  ).toEqual(["Friday"]);
});

const decisionsKept = (said: readonly string[], text: string) =>
  checkPart(
    part({ decisions: [{ text, status: "final", evidence: [1] }] }),
    meeting(said),
    speakers,
  ).decisions.map((decision) => decision.text);

describe("a decision told as something else", () => {
  test("who shared a view is not a decision", () => {
    expect(
      decisionsKept(
        ["s1: Half a stage is worse than no stage at all.", "s2: Agreed."],
        "Speaker 1 and Speaker 2 agreed that half a stage is worse than no stage.",
      ),
    ).toEqual([]);
  });

  test("a decision the meeting accepted is not told as a proposal", () => {
    expect(
      decisionsKept(
        [
          "you: The proposal is the blue tent first and the lights second.",
          "s1: Sounds right.",
          "s2: Agreed.",
        ],
        "The proposal is the blue tent first and the lights second.",
      ),
    ).toEqual(["The blue tent first and the lights second."]);
  });
});

describe("what one person did in the call", () => {
  test("is not a decision", () => {
    expect(
      decisionsKept(
        ["s1: I shared the chart with you, not the picture.", "s2: Fine by me."],
        "Speaker 1 shared the chart, not the picture.",
      ),
    ).toEqual([]);
  });

  test("is one when it carries an amount or a date", () => {
    expect(
      decisionsKept(
        ["you: I like the plan to buy 40 crates of glaze before March.", "s2: Fine by me."],
        "You liked the plan to buy 40 crates of glaze before March.",
      ),
    ).toEqual(["You liked the plan to buy 40 crates of glaze before March."]);
  });
});

test("a decision copied with its speaker's label in front loses the label", () => {
  expect(
    decisionsKept(
      ["you: Okay. We hire Leopold for ten days from the fourth of March.", "s2: Fine by me."],
      "You We hire Leopold for ten days from the fourth of March.",
    ),
  ).toEqual(["We hire Leopold for ten days from the fourth of March."]);
});

describe("a decision the rulings read found", () => {
  const said = [
    "s1: So the nonprofit discount is a percentage.",
    "you: Okay. Kiln pricing done. That is the first time in three seasons.",
    ...filler(4),
    "you: We have too many options here. We are not deciding the glaze supplier today.",
    "s1: Okay, but before the fair we must know what goes on the price list.",
    "you: I know. But not today.",
    ...filler(4),
    "you: Okay. Stocktake on Monday the twenty-eighth, the depot is shut that day.",
    ...filler(3),
  ];
  const holds = (text: string, ref: number) =>
    rulingHolds({ text, evidence: [ref] }, meeting(said));

  test("says more than that a matter is closed", () => {
    expect(holds("Kiln pricing done.", 2)).toBe(false);
    expect(holds("Okay, that's settled.", 2)).toBe(false);
  });

  test("is none beside a line that puts the matter off", () => {
    expect(holds("Before the fair we must know what goes on the price list.", 8)).toBe(false);
  });

  test("stands beside a line that puts off something else", () => {
    expect(
      rulingHolds(
        { text: "The depot is shut on Monday the twenty-eighth.", evidence: [2] },
        meeting([
          "s1: We'll send the price list later, the printer is still down.",
          "you: Okay. The depot is shut on Monday the twenty-eighth.",
          "s1: Fine, I will tell the drivers later.",
          ...filler(3),
        ]),
      ),
    ).toBe(true);
    expect(
      rulingHolds(
        { text: "The depot is shut on Monday the twenty-eighth.", evidence: [2] },
        meeting([
          "s1: Do we shut the depot for the stocktake?",
          "you: Okay. The depot is shut on Monday the twenty-eighth.",
          "s1: Let's come back to it later, the dates are not fixed.",
          ...filler(3),
        ]),
      ),
    ).toBe(false);
  });

  test("stands otherwise", () => {
    expect(holds("Stocktake on Monday the twenty-eighth, the depot is shut that day.", 14)).toBe(
      true,
    );
  });
});

describe("the lines where one speaker rules", () => {
  test("follow a closing word and say what we do, a date or an amount", () => {
    expect(
      rulingsIn(
        meeting([
          "s1: The van is in the shop for two more weeks.",
          "you: Okay. Stocktake on Monday the twenty-eighth, the depot is shut that day.",
          "you: Right, we hire a spare van from Kestrel for those weeks.",
          "s2: Yeah, okay, up to 40 crates at the old price then.",
          ...filler(3),
        ]),
      ),
    ).toEqual([2, 3, 4]);
    expect(
      rulingsIn(
        meeting(
          [
            "s1: Auto stoi w warsztacie jeszcze dwa tygodnie.",
            "you: No to nie ma o czym gadać. Naprawiamy auto i wynajmujemy zastępcze od Kestrela.",
            ...filler(3),
          ],
          "pl",
        ),
      ),
    ).toEqual([2]);
  });

  test("are not questions, promises, short turns or plain remarks", () => {
    expect(
      rulingsIn(
        meeting([
          "you: Okay, should we move the stocktake to the twenty-eighth?",
          "s1: Okay, I'll ring the landlord about the gate on Friday.",
          "you: Okay, next one, pricing.",
          "you: Okay, we move on.",
          "you: Okay, that was a long story about the neighbour and the fence.",
          "you: Stocktake on Monday the twenty-eighth, the depot is shut that day.",
          ...filler(3),
        ]),
      ),
    ).toEqual([]);
  });
});

describe("an amount said after a word that opens a deadline", () => {
  test("is not a deadline", () => {
    expect(deadlines("We trim the courier spend by 20 percent.")).toEqual([]);
    expect(deadlines("We can go up to forty licences.")).toEqual([]);
    expect(deadlines("Rabat do 20% na kurtki.", "pl")).toEqual([]);
    expect(deadlines("Podnosimy limit do 12 tysięcy złotych.", "pl")).toEqual([]);
    expect(deadlines("Zamówię do czterdziestu palet.", "pl")).toEqual([]);
  });

  test("a day of the month still is", () => {
    expect(deadlines("I'll pay it by the 20.")).toEqual(["by the 20"]);
    expect(deadlines("Zamknę to do 20.", "pl")).toEqual(["do 20"]);
    expect(deadlines("Wyślę to do dwudziestego.", "pl")).toEqual(["do dwudziestego"]);
  });

  test("is not the due of a task that cites it", () => {
    expect(
      dueStated(
        "s1: I'll trim the courier spend by 20 percent.",
        "Trim the courier spend by 20 percent.",
        "by 20",
        "en",
      ),
    ).toEqual([null]);
    expect(
      dueStated("s1: Zamówię do 40 palet folii.", "Zamów do 40 palet folii.", "do 40", "pl"),
    ).toEqual([null]);
    expect(
      dueStated(
        "s1: I'll pay the courier invoice by the 20.",
        "Pay the courier invoice.",
        "by the 20",
        "en",
      ),
    ).toEqual(["by the 20"]);
  });
});

test("a month the lines never say is taken out of a date they do say", () => {
  const said = ["you: Okay, the fair stand opens on the 14, that is settled.", ...filler(3)];
  expect(decisionsKept(said, "The fair stand opens on 14 June.")).toEqual([
    "The fair stand opens on 14.",
  ]);
  expect(
    decisionsKept(
      ["you: Okay, the fair stand opens on the 14 of June, that is settled.", ...filler(3)],
      "The fair stand opens on 14 June.",
    ),
  ).toEqual(["The fair stand opens on 14 June."]);
});

const corrections = (line: string, language: "en" | "pl" = "en") =>
  meeting([`you: ${line}`], language).corrections.map(({ old, fresh }) => [old, fresh]);

describe("a value a speaker corrects", () => {
  test("is read with the value that replaces it, in words or digits", () => {
    expect(corrections("Let's make it the fourteenth not the seventh.")).toEqual([[["7"], ["14"]]]);
    expect(corrections("The fair is on the 14, not the 7.")).toEqual([[["7"], ["14"]]]);
    expect(corrections("Nie siódmy, tylko poniedziałek, czternasty marca.", "pl")).toEqual([
      [["7"], ["14"]],
    ]);
    expect(corrections("Targi w poniedziałek 14 nie 7.", "pl")).toEqual([[["7"], ["14"]]]);
  });

  test("is not a number that is only denied", () => {
    expect(corrections("That is not 7 people, I counted them.")).toEqual([]);
    expect(corrections("To nie siedem osób, liczyłem.", "pl")).toEqual([]);
  });

  test("replaces an earlier item on the same matter that states the old value", () => {
    const transcript = meeting([
      "you: The fair stand opens on the seventh of March.",
      ...filler(8),
      "s1: The printer for the fair stand banners is away that week.",
      "you: Then the fair stand opens on the fourteenth not the seventh.",
    ]);
    const [correction] = transcript.corrections;
    const superseded = (text: string, ref: number) =>
      supersededBy({ text, evidence: [ref] }, correction!, transcript);

    expect(superseded("The fair stand opens on 7 March.", 1)).toBe(true);
    expect(superseded("The canteen orders 7 crates.", 1)).toBe(false);
    expect(superseded("The fair stand opens on 14 March.", 1)).toBe(false);
    expect(superseded("The fair stand opens on 7 March.", 11)).toBe(false);
    expect(
      statesCorrected(
        { text: "The fair stand opens on 14 March.", evidence: [11] },
        correction!,
        transcript,
      ),
    ).toBe(true);
  });
});

describe("a day a speaker corrects", () => {
  test("is read as a weekday when the old value is one", () => {
    expect(corrections("The rehearsal is on Thursday, not Tuesday.")).toEqual([
      [["day 1"], ["day 3"]],
    ]);
    expect(corrections("Próba w czwartek, nie we wtorek.", "pl")).toEqual([[["day 1"], ["day 3"]]]);
  });

  test("replaces the decision that names the old day", () => {
    const transcript = meeting([
      "you: The choir rehearsal moves to Tuesday.",
      ...filler(8),
      "s1: The choir hall is taken on Tuesday.",
      "you: Then the choir rehearsal is on Thursday, not Tuesday.",
    ]);
    const [correction] = transcript.corrections;
    expect(
      supersededBy(
        { text: "The choir rehearsal moves to Tuesday.", evidence: [1] },
        correction!,
        transcript,
      ),
    ).toBe(true);
    expect(
      statesCorrected(
        { text: "The choir rehearsal is on Thursday.", evidence: [11] },
        correction!,
        transcript,
      ),
    ).toBe(true);
  });
});

describe("a decision told by who made it", () => {
  test("is the decision itself", () => {
    expect(
      decisionsKept(
        [
          "you: Okay, the kiln fee goes up by four pounds from April, that is settled.",
          ...filler(3),
        ],
        "Speaker 1 and You decided that the kiln fee goes up by four pounds from April.",
      ),
    ).toEqual(["The kiln fee goes up by four pounds from April."]);
    expect(
      decisionsKept(
        ["you: Okay, the kiln will run twice a week from April, that is settled.", ...filler(3)],
        "You and Speaker 2 agreed that the kiln will run twice a week from April.",
      ),
    ).toEqual(["The kiln will run twice a week from April."]);
  });
});

describe("opening hours", () => {
  test("are not a matter left open", () => {
    const hours = meeting([
      "you: The pottery studio stays open all weekend.",
      "s1: The glaze room remains open during the fair.",
      "s2: Pracownia zostaje otwarta do dwudziestej.",
    ]);
    expect(hours.leftOpen).toEqual([]);
  });

  test("a matter that stays open still is", () => {
    const { leftOpen } = meeting(["you: The glaze supplier stays open, we come back to it."]);
    expect(leftOpen.map(({ evidence }) => evidence)).toEqual([[1]]);
  });
});

describe("a matter the meeting declines to decide", () => {
  test("is left open, once per line", () => {
    const { leftOpen } = meeting([
      "you: I don't want to decide kiln fees here in this meeting.",
      "s1: Fine.",
      "you: Honestly, I don't want to decide this today. Let's leave the glaze supplier open.",
    ]);
    const po = meeting(["s2: Nie chcę rozstrzygać cennika pieców na tym spotkaniu."], "pl");
    expect(leftOpen.map(({ text, evidence }) => [text, evidence])).toEqual([
      ["I don't want to decide kiln fees here in this meeting.", [1]],
      ["Let's leave the glaze supplier open.", [3]],
    ]);
    expect(po.leftOpen.map(({ text }) => text)).toEqual([
      "Nie chcę rozstrzygać cennika pieców na tym spotkaniu.",
    ]);
  });
});

const promised = (said: readonly string[], language: "en" | "pl" = "en") =>
  meeting(said, language).commitments.map(({ evidence, dues }) => [evidence, dues]);

describe("a Polish promise with a date", () => {
  test("is read from a verb that opens its clause or follows 'ja'", () => {
    expect(promised(["s1: Przejrzę wszystkie formy. Do czwartku."], "pl")).toEqual([
      [[1], ["Do czwartku"]],
    ]);
    expect(promised(["s1: To ja to jeszcze dziś wypalę."], "pl")).toEqual([[[1], ["dziś"]]]);
  });

  test("is not a view, something done, or a verb with no date", () => {
    expect(promised(["s1: Uważam, że do czwartku się nie da."], "pl")).toEqual([]);
    expect(promised(["s1: Przejrzałam wszystkie formy do czwartku."], "pl")).toEqual([]);
    expect(promised(["s1: Przejrzę to kiedyś."], "pl")).toEqual([]);
  });
});

describe("two promises by one speaker", () => {
  test("with different days are two tasks", () => {
    expect(
      promised([
        "s1: I'll get a quote from the glaze supplier by the end of next week.",
        "you: Good.",
        "s1: And I'll call the kiln engineer on Monday about the thermostat.",
      ]),
    ).toEqual([
      [[1], ["by the end of next week"]],
      [[3], ["on Monday"]],
    ]);
  });

  test("an offer to recap is not one of them", () => {
    expect(
      promised([
        "you: Let me run through it.",
        "you: I'll send the kiln rota to the tutors by Friday.",
      ]),
    ).toEqual([[[2], ["by Friday"]]]);
  });
});

test("a line that only lists the agenda hands out no tasks", () => {
  const said = [
    "you: So, agenda. Four things today: the kiln rota, the glaze order, the fair stand and the tutors' pay.",
    ...filler(6),
    "s1: Ilse sends the glaze order on Friday.",
  ];
  expect(
    tasks(said, {
      actions: [
        action([1], "Discuss the kiln rota and the glaze order."),
        action([8], "Send the glaze order on Friday."),
      ],
    }),
  ).toEqual(["Send the glaze order on Friday."]);
});

describe("a decision that also tells what was turned down", () => {
  const said = [
    "s1: We could rent a second kiln.",
    "you: No, we are not renting a second kiln. The old kiln gets a new thermostat, that is settled.",
    ...filler(3),
  ];

  test("keeps only what was decided", () => {
    expect(
      decisionsKept(said, "We are not renting a second kiln. The old kiln gets a new thermostat."),
    ).toEqual(["The old kiln gets a new thermostat."]);
  });

  test("a refusal that follows the choice stays", () => {
    expect(
      decisionsKept(
        [
          "you: Okay, decided. The old kiln gets a new thermostat. We are not renewing the rental.",
          ...filler(3),
        ],
        "The old kiln gets a new thermostat. We are not renewing the rental.",
      ),
    ).toEqual(["The old kiln gets a new thermostat. We are not renewing the rental."]);
  });

  test("a refusal that goes on to the choice stays whole", () => {
    expect(
      decisionsKept(
        said,
        "We are not renting a second kiln and the old kiln gets a new thermostat.",
      ),
    ).toEqual(["We are not renting a second kiln and the old kiln gets a new thermostat."]);
  });
});

test("the first owner's reply to someone who offers to do the work hands it over", () => {
  const transcript = meeting([
    "you: I'll fetch the studio keys after the new year and do the meter readings.",
    "s2: You have the fair all that week. I'll fetch the studio keys and do the meter readings on Monday.",
    "you: Oh, true. Right, you take the keys then, thanks.",
    ...filler(4),
    "s1: I'll order the glaze on Monday.",
    "s2: Nothing more from me.",
  ]);

  expect(takesOver({ evidence: [2] }, { owner: "you" }, transcript)).toBe(true);
  expect(takenOver({ evidence: [2] }, transcript)).toContain("you take the keys");
  expect(takesOver({ evidence: [2] }, { owner: "s1" }, transcript)).toBe(false);
  expect(takesOver({ evidence: [8] }, { owner: "s2" }, transcript)).toBe(false);
});

test("what is left open may be named after the words that leave it open", () => {
  const { leftOpen } = meeting(
    ["you: Nie decydujemy teraz o zastawie za formy.", "s1: Dobrze."],
    "pl",
  );
  expect(leftOpen.map(({ text, subject }) => [text, subject])).toEqual([
    ["Nie decydujemy teraz o zastawie za formy.", "zastawie formy"],
  ]);
});

describe("a decision with a corrected number", () => {
  const transcript = meeting([
    "you: The fair stand opens on Monday the 7.",
    ...filler(8),
    "s1: The printer for the fair stand banners is away that week.",
    "you: Then the fair stand opens on Monday the 14, not the 7.",
    "s2: The glaze order moves to Thursday the 17, not the 9.",
  ]);
  const [stand, glaze] = transcript.corrections;

  test("takes the new number in place of the old one", () => {
    expect(
      withCorrection("The fair stand opens on Monday 7 June with 24 tables.", stand!, transcript),
    ).toBe("The fair stand opens on Monday 14 June with 24 tables.");
  });

  test("is left to be written again when the number is in words, said twice, or its weekday changes", () => {
    expect(withCorrection("The fair stand opens on the seventh.", stand!, transcript)).toBeNull();
    expect(
      withCorrection("The stand opens on the 7 with 7 tables.", stand!, transcript),
    ).toBeNull();
    expect(
      withCorrection("The glaze order goes out on Tuesday the 9.", glaze!, transcript),
    ).toBeNull();
  });
});

const promisesAround = (before: number, after: number) =>
  promised(
    [
      "you: Zamówię kawę w palarni Wilga do piątku.",
      ...filler(before),
      "you: A ja zamawiam kawę w palarni Wilga do piątku. Coś pominąłem?",
      "s1: To ja do środy dociskam oba projekty.",
      ...filler(after),
    ],
    "pl",
  ).map(([evidence]) => evidence);

describe("a date-only promise that says an earlier promise of the speaker again", () => {
  test("is no new task in the closing recap", () => {
    expect(promisesAround(20, 0)).toEqual([[1], [23]]);
  });

  test("is a task of its own in the middle of the meeting", () => {
    expect(promisesAround(6, 14)).toEqual([[1], [8], [9]]);
  });
});

describe("a date said in place of another", () => {
  test("is read after 'instead of' and 'zamiast', in either order", () => {
    expect(
      corrections("The release is on Thursday the twenty-first instead of Tuesday the nineteenth."),
    ).toEqual([[["19"], ["21"]]]);
    expect(
      corrections("Instead of Tuesday the nineteenth, Thursday the twenty-first of June."),
    ).toEqual([[["19"], ["21"]]]);
    expect(
      corrections("Start będzie piętnastego czerwca zamiast pierwszego czerwca.", "pl"),
    ).toEqual([[["1"], ["15"]]]);
    expect(corrections("Zamiast pierwszego czerwca, piętnastego czerwca.", "pl")).toEqual([
      [["1"], ["15"]],
    ]);
  });

  test("may be the first of the month, and follow 'od'", () => {
    expect(corrections("We start on the fifteenth of June, not the first.")).toEqual([
      [["1"], ["15"]],
    ]);
    expect(corrections("Nie od pierwszego, tylko od piętnastego czerwca.", "pl")).toEqual([
      [["1"], ["15"]],
    ]);
  });

  test("is not two prices that are compared", () => {
    expect(corrections("Five nine hundred instead of six four hundred.")).toEqual([]);
    expect(corrections("The fair is on the 14 instead of the 7.")).toEqual([]);
  });
});

describe("a name said in place of another", () => {
  test("is read from the sentence after the one that rules the name out, or from before it", () => {
    for (const [line, language] of [
      ["Not Brightway. The printer is Coppergate.", "en"],
      ["The printer is Coppergate, not Brightway.", "en"],
      ["Nie Brightway. Drukarnią będzie Coppergate.", "pl"],
    ] as const) {
      expect(corrections(line, language)).toEqual([[["name brightway"], ["name coppergate"]]]);
    }
  });

  test("is not who does the work, or a name ruled out after the sentence that names another", () => {
    expect(corrections("I'll drive there myself, not Radomir.")).toEqual([]);
    expect(corrections("Sam pojadę, nie Radomir.", "pl")).toEqual([]);
    expect(corrections("Coppergate prints it. Not Brightway, sorry.")).toEqual([]);
    expect(corrections("So it is not Brightway. We give Radomir a call on Monday.")).toEqual([]);
  });

  test("replaces the decision made with the old name, in any of its endings", () => {
    const transcript = meeting([
      "you: The printer for the fair stand is Brightway.",
      ...filler(8),
      "s1: Not Brightway. The printer for the fair stand is Coppergate.",
    ]);
    const [correction] = transcript.corrections;
    const superseded = (text: string) =>
      supersededBy({ text, evidence: [1] }, correction!, transcript);

    expect(superseded("The fair stand is printed by Brightway.")).toBe(true);
    expect(superseded("Brightway's quote for the fair stand is taken.")).toBe(true);
    expect(superseded("The fair stand is printed by Coppergate.")).toBe(false);
    expect(
      statesCorrected(
        { text: "The fair stand printer is Coppergate.", evidence: [10] },
        correction!,
        transcript,
      ),
    ).toBe(true);
    expect(
      withCorrection("The fair stand is printed by Brightway.", correction!, transcript),
    ).toBeNull();
  });
});

test("a digit inside a word is not a value a correction replaces", () => {
  const transcript = meeting([
    "you: The B2B stand opens in June.",
    ...filler(8),
    "s1: The stand opens on the fourteenth, not the second.",
  ]);
  const [correction] = transcript.corrections;

  expect(correction).toMatchObject({ old: ["2"], fresh: ["14"] });
  expect(
    supersededBy({ text: "The B2B stand opens in June.", evidence: [1] }, correction!, transcript),
  ).toBe(false);
  expect(
    supersededBy({ text: "The stand opens on June 2.", evidence: [1] }, correction!, transcript),
  ).toBe(true);
});

describe("a job taken off someone", () => {
  const transcript = meeting([
    "s1: I'll count the ledgers every evening this week.",
    ...filler(4, "s2"),
    "you: Let me take the ledgers off your plate. I'll count them after closing.",
    "s2: A visit with the surveyor on Tuesday, that is yours.",
    "s1: I'm at the board on Tuesday.",
    "you: Then I'll go with the surveyor on the visit.",
    ...filler(4, "s2"),
    "you: Then I'll go with the surveyor on the visit.",
  ]);
  const visit = "Go on the visit with the surveyor on Tuesday.";

  test("is named between 'take' and 'off your plate'", () => {
    expect(takesOver({ evidence: [6] }, { owner: "s1" }, transcript)).toBe(true);
    expect(takenOver({ evidence: [6] }, transcript)).toContain("the ledgers");
  });

  test("is stepped into when its owner has just spoken about it", () => {
    expect(stepsInFor({ evidence: [9] }, { owner: "s1", text: visit }, transcript)).toBe(true);
  });

  test("is not stepped into for other work, for someone who was not there, or long after", () => {
    expect(
      stepsInFor(
        { evidence: [9] },
        { owner: "s1", text: "Count the ledgers every evening." },
        transcript,
      ),
    ).toBe(false);
    expect(stepsInFor({ evidence: [9] }, { owner: "s3", text: visit }, transcript)).toBe(false);
    expect(stepsInFor({ evidence: [14] }, { owner: "s1", text: visit }, transcript)).toBe(false);
    expect(stepsInFor({ evidence: [8] }, { owner: "s2", text: visit }, transcript)).toBe(false);
  });
});

test("a decision revises the plan when its lines say so", () => {
  const transcript = meeting(
    [
      "s2: Finally, the stand opens on Monday.",
      "s2: The stand opens on Monday.",
      "s1: Ostatecznie stoisko otwieramy w poniedziałek.",
    ],
    "pl",
  );

  expect([1, 2, 3].map((ref) => revisesPlan({ text: "", evidence: [ref] }, transcript))).toEqual([
    true,
    false,
    true,
  ]);
});

describe("a turn written without full stops", () => {
  test("holds a promise after a 'won't' about something else", () => {
    expect(
      promised([
        "s1: she won't love it but okay I'll get her to send the contract over and I'll get it signed by Friday for sure",
      ]),
    ).toEqual([[[1], ["by Friday"]]]);
  });

  test("holds none when the promise itself is taken back", () => {
    expect(
      promised([
        "s1: the courier is late again so honestly I don't think I'll get the contract signed by Friday this time around sorry",
      ]),
    ).toEqual([]);
  });
});

describe("a Polish promise whose day comes first", () => {
  test("is read from the verb after the day", () => {
    expect(promised(["s1: Do poniedziałku wam odeślę poprawiony cennik."], "pl")).toEqual([
      [[1], ["Do poniedziałku"]],
    ]);
    expect(promised(["s1: Pójdę tam jutro rano z notatkami."], "pl")).toEqual([
      [[1], ["jutro rano"]],
    ]);
  });

  test("is not a noun that ends like a verb before any day is said", () => {
    expect(promised(["s1: W szóstkę skończymy to do piątku."], "pl")).toEqual([]);
  });
});

test("saying where one starts is no promise", () => {
  expect(promised(["s1: I'll start with the glaze numbers."])).toEqual([]);
  expect(promised(["s1: I'll send the glaze numbers."])).toEqual([[[1], []]]);
});

describe("a decision told by those who accepted it", () => {
  const said = [
    "you: The proposal is the blue tent first and the lights second.",
    "s1: Sounds right.",
    "s2: Agreed.",
  ];
  const checked = (text: string) =>
    checkPart(
      part({ decisions: [{ text, status: "final", evidence: [1] }] }),
      meeting(said),
      speakers,
    ).decisions;

  test("is what follows the list of their labels", () => {
    expect(
      checked(
        "You, Speaker 1 and Speaker 2 accepted the proposal that the blue tent goes first and the lights second.",
      ),
    ).toEqual([{ text: "The blue tent goes first and the lights second.", evidence: [1] }]);
  });

  test("told as a proposal, stands only until a later decision on its subject", () => {
    expect(checked("It was proposed that the blue tent goes first and the lights second.")).toEqual(
      [
        {
          text: "It was proposed that the blue tent goes first and the lights second.",
          evidence: [1],
          changed: true,
        },
      ],
    );
    expect(checked("The blue tent goes first and the lights second.")).toEqual([
      { text: "The blue tent goes first and the lights second.", evidence: [1] },
    ]);
  });
});

describe("a promise whose task the model worded from other lines", () => {
  const before = [
    "s2: What about the Vellomat stickers?",
    "s1: Only if the printer confirms.",
    "s2: And the banner? That is a small job.",
    "you: The banner we do for sure.",
  ];
  const wrong = { 5: "Put the Vellomat stickers on the order." };

  test("is told in the speaker's words when it has a deadline", () => {
    expect(tasksUnder([...before, "s2: I'll put it on the order by Friday."], wrong)).toEqual([
      ["Put it on the order by Friday.", [5]],
    ]);
  });

  test("is left out when it has none", () => {
    expect(tasksUnder([...before, "s2: I'll put it on the order right after."], wrong)).toEqual([]);
  });
});

test("a promise worded with a number nobody said is not told again without a deadline", () => {
  const wrong = { 1: "Order 40 crates of glaze from the supplier." };

  expect(tasksUnder(["s1: I'll order crates of glaze from the supplier."], wrong)).toEqual([]);
  expect(
    tasksUnder(["s1: I'll order crates of glaze from the supplier by Friday."], wrong),
  ).toEqual([["Order crates of glaze from the supplier by Friday.", [1]]]);
});

test("a promise that names a sprint and no day is not told again", () => {
  expect(
    tasksUnder(
      ["s1: To ja wrzucę nowe naklejki do sprintu od razu po zebraniu."],
      { 1: "Wrzucić 40 naklejek do sprintu." },
      "pl",
    ),
  ).toEqual([]);
});

test("a decision that opens with the list of who made it keeps the whole list", () => {
  const text =
    "You, Speaker 1 and Speaker 2 chose the blue tent first and the lights second from the 14.";

  expect(
    decisionsKept(
      ["you: We run the blue tent first and the lights second from the 14.", "s2: Agreed."],
      text,
    ),
  ).toEqual([text]);
});

test("a task of two words stands when its promise has a deadline", () => {
  expect(tasksUnder(["s1: I'll call Odeta by Friday."], { 1: "Call Odeta" })).toEqual([
    ["Call Odeta", [1]],
  ]);
  expect(tasksUnder(["s1: I'll call Odeta."], { 1: "Call Odeta" })).toEqual([]);
});

describe('a date replaced with "instead of"', () => {
  test("is read from two ordinals with no weekday or month beside them", () => {
    expect(corrections("Let's do the twenty-first instead of the fourteenth.")).toEqual([
      [["14"], ["21"]],
    ]);
    expect(corrections("Zróbmy dwudziestego pierwszego zamiast czternastego.", "pl")).toEqual([
      [["14"], ["21"]],
    ]);
  });

  test("is not read from two prices, two counts or an order", () => {
    expect(corrections("Five nine hundred instead of six four hundred.")).toEqual([]);
    expect(corrections("We take 21 instead of 14 boxes.")).toEqual([]);
    expect(corrections("I'd pick the second glaze instead of the first.")).toEqual([]);
  });
});

describe("a date moved in a line that does not name the old one", () => {
  const firing = {
    text: "The kiln firing for the glaze batch is on the fourteenth.",
    evidence: [1] as const,
  };
  const movedBy = (...later: string[]) =>
    revisedAt(
      firing,
      meeting([
        "you: Okay, the kiln firing for the glaze batch is on the fourteenth.",
        ...filler(6),
        ...later,
        ...filler(3),
      ]),
    );

  test("is found with the old and the new day", () => {
    expect(
      movedBy(
        "s1: The glaze batch will not be dry by then.",
        "you: Then we push the kiln firing to the twenty-first.",
      ),
    ).toEqual({ ref: 9, old: ["14"], fresh: ["21"] });
  });

  test("is found in Polish", () => {
    const transcript = meeting(
      [
        "you: Dobra, wypał szkliwa w piecu robimy czternastego.",
        ...filler(6),
        "s1: Szkliwo nie wyschnie do tego czasu.",
        "you: To przesuwamy wypał szkliwa na dwudziestego pierwszego.",
      ],
      "pl",
    );

    expect(
      revisedAt({ text: "Wypał szkliwa w piecu jest czternastego.", evidence: [1] }, transcript),
    ).toEqual({ ref: 9, old: ["14"], fresh: ["21"] });
  });

  test("needs a word that moves it, in a sentence that is no question", () => {
    expect(
      movedBy("you: The kiln firing came up again, and Odeta is back on the twenty-first."),
    ).toBe(null);
    expect(movedBy("s1: Could we push the kiln firing to the twenty-first?")).toBe(null);
  });

  test("is not a recap that says the date again, nor another matter that moves", () => {
    expect(movedBy("you: So nothing has changed, the kiln firing stays on the fourteenth.")).toBe(
      null,
    );
    expect(
      movedBy(
        "s1: The surveyor cannot come on the ninth.",
        "you: Then we push the surveyor to the twenty-first.",
      ),
    ).toBe(null);
  });

  test("is not a date said before the move, nor a move to a value the decision holds", () => {
    expect(
      movedBy(
        "you: So the glaze batch keeps the kiln firing slot until the twenty-first, then moves to the big kiln.",
      ),
    ).toBe(null);
    expect(
      revisedAt(
        {
          text: "The kiln firing fee goes from twelve to fifteen pounds on the fourteenth.",
          evidence: [1],
        },
        meeting([
          "you: Okay, the kiln firing fee goes from twelve to fifteen pounds on the fourteenth.",
          ...filler(6),
          "you: Members keep the kiln firing fee at twelve until the twenty-first, then move to fifteen.",
        ]),
      ),
    ).toBe(null);
  });

  test("is not found for a decision that states no date", () => {
    expect(
      revisedAt(
        { text: "The kiln firing for the glaze batch uses the small kiln.", evidence: [1] },
        meeting([
          "you: Okay, the kiln firing for the glaze batch uses the small kiln.",
          "you: Then we push the kiln firing to the twenty-first.",
        ]),
      ),
    ).toBe(null);
  });
});

describe("a task taken over in what was said", () => {
  const ledgers = {
    text: "Check the ledgers for the kiln supplier.",
    evidence: [2],
    owner: "s1",
  } as const;
  const after = (...later: string[]) =>
    takenOverAt(
      ledgers,
      meeting([
        "you: Someone has to check the ledgers for the kiln supplier.",
        "s1: I'll check the ledgers for the kiln supplier.",
        ...later,
        ...filler(2, "you"),
      ]),
    );

  test("goes to the one who says so right after it", () => {
    expect(after("s2: Actually, let me do it, you have the fair.")).toEqual({
      ref: 3,
      owner: "s2",
    });
    expect(after("you: Good.", "s2: Actually, let me do it, you have the fair.")).toBe(null);
  });

  test("goes to the one who agrees to take it over, whoever asks", () => {
    expect(
      after(
        ...filler(5, "you"),
        "you: Leopold, would you be able to take over the ledgers?",
        "s2: Sure, that makes sense.",
      ),
    ).toEqual({ ref: 9, owner: "s2" });
  });

  test("is not taken by the line that asks, nor by a yes to new work", () => {
    expect(
      after(...filler(5, "you"), "you: Leopold, would you be able to take over the ledgers?"),
    ).toBe(null);
    expect(
      after(...filler(5, "you"), "you: Leopold, can you take the kiln stand?", "s2: Sure."),
    ).toBe(null);
  });

  test("goes to the one its owner asks, when the request names the work", () => {
    expect(
      after(
        ...filler(5, "you"),
        "s1: Can you take the ledgers for the kiln supplier?",
        "s2: Sure.",
      ),
    ).toEqual({ ref: 9, owner: "s2" });
    expect(after(...filler(5, "you"), "s1: Can you take the minutes?", "s2: Sure.")).toBe(null);
  });

  test("goes to the one who says they take it over and names the work, with the owner there", () => {
    expect(
      after(
        ...filler(5, "you"),
        "s1: I am away all of next week.",
        "s2: Then I'm taking over the ledgers for the kiln supplier.",
      ),
    ).toEqual({ ref: 9, owner: "s2" });
    expect(
      after(...filler(8, "you"), "s2: Then I'm taking over the ledgers for the kiln supplier."),
    ).toBe(null);
    expect(
      after(
        ...filler(5, "you"),
        "s1: I am away all of next week.",
        "s2: Then I'm taking over the stand.",
      ),
    ).toBe(null);
  });

  test("stays with its owner when the owner says it again", () => {
    expect(
      after(...filler(5, "you"), "s1: I'm taking over the ledgers for the kiln supplier."),
    ).toBe(null);
  });
});

describe("a promise kept by saying it in the meeting", () => {
  test("is no task", () => {
    expect(
      tasksUnder(["s1: I'll just remind you that the caretaker locks the kiln room at nine."], {
        1: "Remind everyone that the caretaker locks the kiln room at nine.",
      }),
    ).toEqual([]);
    expect(
      tasksUnder(
        ["s1: To ja wam przypomnę, że pracownię zamyka woźny o dziewiątej."],
        { 1: "Przypomnieć, że pracownię zamyka woźny o dziewiątej." },
        "pl",
      ),
    ).toEqual([]);
    expect(
      tasksUnder(
        ["s1: Napiszę: dziękujemy za cierpliwość przy wypale."],
        { 1: "Napisać: dziękujemy za cierpliwość przy wypale." },
        "pl",
      ),
    ).toEqual([]);
  });

  test("is one when it is told to someone outside", () => {
    expect(
      tasksUnder(["s1: I'll tell them that we slip the firing a week."], {
        1: "Tell them that we slip the firing a week.",
      }),
    ).toHaveLength(1);
    expect(
      tasksUnder(
        ["s1: Przypomnę im jutro, że pracownię zamyka woźny o dziewiątej."],
        { 1: "Przypomnieć im jutro, że pracownię zamyka woźny o dziewiątej." },
        "pl",
      ),
    ).toHaveLength(1);
  });
});

/** Each decision here is cited to the first line. */
const heard = (said: readonly string[], text: string, language?: "pl") =>
  onlyHeard({ text, evidence: [1] }, meeting(said, language));

describe("a decision the meeting only heard", () => {
  test("is a plan one speaker put forward that nobody took up", () => {
    const proposal =
      "s1: So my proposal is the evening class moves to the big kiln room on Thursdays.";
    const text = "The evening class moves to the big kiln room on Thursdays.";
    expect(heard([proposal, "s2: Do the tutors know the big room?", "you: Some."], text)).toBe(
      true,
    );
    expect(
      heard(
        [
          "s1: Moja propozycja jest taka, żeby zajęcia wieczorne przenieść do dużej pracowni w czwartki.",
          "s2: A woźny o tym wie?",
        ],
        "Zajęcia wieczorne przenosimy do dużej pracowni w czwartki.",
        "pl",
      ),
    ).toBe(true);
    expect(heard([proposal, "s2: Works for me.", "you: Fine by me."], text)).toBe(false);
  });

  test("is what someone outside the meeting says or wants", () => {
    expect(
      heard(
        ["s1: Okay, the supplier says that glaze orders close on the ninth, then only in March."],
        "Glaze orders close on the ninth, then only in March.",
      ),
    ).toBe(true);
    expect(
      heard(
        ["s1: Dobra, dostawca mówi, że zamówienia na szkliwo przyjmuje do dziewiątego."],
        "Zamówienia na szkliwo dostawca przyjmuje do dziewiątego.",
        "pl",
      ),
    ).toBe(true);
    expect(
      heard(["you: Then we order the glaze by the eighth."], "We order the glaze by the eighth."),
    ).toBe(false);
  });

  test("is a rule already written down, or work done before the meeting", () => {
    expect(
      heard(
        ["you: Double pay on bank holidays, that's the policy, it's in the handbook."],
        "Double pay on bank holidays is the policy in the handbook.",
      ),
    ).toBe(true);
    expect(
      heard(
        ["s2: Materiały kupuje uczestnik. To jest w regulaminie."],
        "Materiały kupuje uczestnik kursu.",
        "pl",
      ),
    ).toBe(true);
    expect(
      heard(
        ["s2: The clay for the new room is sorted, I did that last month."],
        "The clay for the new room is sorted.",
      ),
    ).toBe(true);
  });

  test("is one named person's promise", () => {
    expect(
      heard(
        ["s2: And I'll glaze the big bowls next week, that's tradition, Odeta."],
        "Odeta will glaze the big bowls next week.",
      ),
    ).toBe(true);
  });
});

describe("a promise that takes no work on", () => {
  test("is thinking aloud, or reading out what the speaker has to hand", () => {
    expect(
      tasksUnder(["s1: Hang on, let me think. At the new price I get eighteen percent."], {
        1: "Think about the eighteen percent.",
      }),
    ).toEqual([]);
    expect(
      tasksUnder(
        ["s1: Chwila, niech policzę. Przy tej cenie mam osiemnaście procent."],
        { 1: "Policzyć procent przy tej cenie." },
        "pl",
      ),
    ).toEqual([]);
    expect(
      tasksUnder(["s2: The kiln spend this year, I've got it here, is forty thousand."], {
        1: "Report the kiln spend for this year.",
      }),
    ).toEqual([]);
  });

  test("says again what the speaker promised before", () => {
    expect(
      tasksUnder(
        ["s2: Wyślę dzisiaj listę szkliw.", ...filler(3), "s2: Wyślę dzisiaj, mówiłam."],
        { 1: "Wysłać listę szkliw dzisiaj.", 5: "Wysłać listę dzisiaj." },
        "pl",
      ),
    ).toEqual([["Wysłać listę szkliw dzisiaj.", [1]]]);
  });

  test("is a hedge or an offer on a condition", () => {
    expect(
      tasksUnder(["s1: I can make the kiln report shorter, if that helps."], {
        1: "Make the kiln report shorter.",
      }),
    ).toEqual([]);
    expect(
      tasksUnder(["s1: Maybe I'll ring the clay supplier about the order."], {
        1: "Ring the clay supplier about the order.",
      }),
    ).toEqual([]);
    expect(
      tasksUnder(["s1: I'll ring the clay supplier about the order tomorrow."], {
        1: "Ring the clay supplier about the order tomorrow.",
      }),
    ).toHaveLength(1);
  });
});
