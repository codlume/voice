import { describe, expect, test } from "vite-plus/test";

import type {
  Attendee,
  PersonId,
  Segment,
  Speaker,
  SpeakerId,
  SpeakerName,
} from "../shared/meetings.ts";
import { type HeardVoice, nameSpeakers } from "./speaker-names.ts";

type Turn = [voice: "you" | number, text: string];

function name(
  turns: Turn[],
  attendees: Attendee[] = [],
  confirmed: Record<number, string> = {},
  heard: HeardVoice[] = [],
) {
  const segments = turns.map(([voice, text], index): Segment => {
    const base = {
      kind: "segment",
      id: `t${index}`,
      startMs: index * 3000,
      endMs: index * 3000 + 2000,
      text,
    } as const;
    return voice === "you"
      ? { ...base, source: "mic" }
      : { ...base, source: "system", speakerId: `s${voice}` as SpeakerId };
  });
  const clusters = [...new Set(turns.flatMap(([voice]) => (voice === "you" ? [] : [voice])))];
  const speakers = clusters.map((n): Speaker => ({
    id: `s${n}` as SpeakerId,
    label: `Speaker ${n}`,
    naming: confirmed[n]
      ? { kind: "confirmed", name: confirmed[n], personId: null }
      : { kind: "unnamed" },
  }));
  const names = nameSpeakers(segments, speakers, attendees, heard);
  return (n: number): SpeakerName => names.get(`s${n}` as SpeakerId)!;
}

/** Speaker `n` sounds like `person`, someone the user chose to remember. */
const voice = (
  n: number,
  person: string,
  { confident = true, aliases = [] as string[] } = {},
): HeardVoice => ({
  speakerId: `s${n}` as SpeakerId,
  person: { id: `person:${person}` as PersonId, name: person, aliases },
  confident,
});

const shown = (naming: SpeakerName) =>
  naming.kind === "unnamed" ? null : `${naming.kind}:${naming.name}`;

describe("naming speakers", () => {
  test("a speaker who introduces themselves and then answers to the name gets the attendee's name", () => {
    const tomasz = [{ name: "Tomasz Nowak", email: "t.nowak@firma.pl" }];
    const introduced: Turn[] = [[1, "Cześć, jestem Tomek."]];
    expect(shown(name(introduced, tomasz)(1))).toBe("suggested:Tomasz Nowak");
    const named = name([...introduced, ["you", "Tomku, zaczniesz?"], [1, "Jasne."]], tomasz);
    expect(named(1)).toEqual({
      kind: "auto",
      name: "Tomasz Nowak",
      personId: "email:t.nowak@firma.pl",
      reasons: [
        { kind: "introduced", atMs: 0 },
        { kind: "addressed", atMs: 3000 },
      ],
    });
  });

  test("answering when called only suggests a name, however many voices call it", () => {
    const people = [
      { name: "Marta Lewandowska", email: null },
      { name: "Piotr Wójcik", email: null },
    ];
    const asked: Turn[] = [
      ["you", "Marto, zaczniesz?"],
      [1, "Jasne."],
      ["you", "Marto, a budżet?"],
      [1, "Mamy."],
    ];
    expect(shown(name(asked, people)(1))).toBe("suggested:Marta Lewandowska");
    const thankedByAnother = name([...asked, [2, "Dzięki, Marto."]], people);
    expect(shown(thankedByAnother(1))).toBe("suggested:Marta Lewandowska");
    const halfIntroduced = name([[1, "Cześć, tu Marta."], ...asked], people);
    expect(shown(halfIntroduced(1))).toBe("auto:Marta Lewandowska");
  });

  test("a greeting meant for someone joining does not undo a speaker's own introduction", () => {
    const named = name(
      [
        [1, "I'm Anna, I'm running this one."],
        [2, "Hi Lisa, glad you could make it."],
        [3, "Thanks, happy to be here."],
        ["you", "Anna, can you share your screen?"],
        [1, "Sure."],
      ],
      [
        { name: "Anna Kim", email: null },
        { name: "Lisa Grant", email: null },
        { name: "Joe Park", email: null },
      ],
    );
    expect(shown(named(1))).toBe("auto:Anna Kim");
  });

  test.each([
    "I'm Nora, I lead product.",
    "Hi everyone. I'm Nora.",
    "Dzień dobry, tu Nora, z produktu.",
  ])("an introduction that opens the speaker's first turn, %j, can be answered to", (opening) => {
    const named = name(
      [
        [1, opening],
        ["you", "Nora, can you start?"],
        [1, "Sure."],
      ],
      [{ name: "Nora Berg", email: null }],
    );
    expect(shown(named(1))).toBe("auto:Nora Berg");
  });

  test("a greeting before the introduction does not count as having spoken first", () => {
    const named = name(
      [
        ["you", "Dzień dobry wszystkim."],
        [1, "Dzień dobry."],
        ["you", "Może się przedstawmy."],
        [1, "Nazywam się Dominik Kurek, jestem kierownikiem projektu."],
        ["you", "Dominiku, jaki mamy harmonogram?"],
        [1, "Start w styczniu."],
      ],
      [{ name: "Dominik Kurek", email: null }],
    );
    expect(shown(named(1))).toBe("auto:Dominik Kurek");
  });

  test("someone saying who they are again after dropping is recognised", () => {
    const named = name(
      [
        [1, "I'm Priya."],
        [2, "Sorry, I dropped. I'm Priya again."],
        ["you", "Priya, can you take the first item?"],
        [2, "Sure, starting now."],
      ],
      [{ name: "Priya Shah", email: "priya@example.com" }],
    );
    expect([named(1), named(2)]).toEqual([
      expect.objectContaining({ kind: "suggested", personId: "email:priya@example.com" }),
      expect.objectContaining({ kind: "auto", personId: "email:priya@example.com" }),
    ]);
  });

  test.each([
    ["Mostly. We still wait on the vendor.", "auto:Tom Becker"],
    ["On it.", "auto:Tom Becker"],
    ["Tak. On dziś nie może.", "suggested:Tom Becker"],
  ])('a reply %j to a call reads "on" as English or as Polish "he"', (reply, expected) => {
    const named = name(
      [
        [1, "Hey, this is Tom from engineering."],
        ["you", "Good. Tom, is the migration on track?"],
        [1, reply],
      ],
      [{ name: "Tom Becker", email: null }],
    );
    expect(shown(named(1))).toBe(expected);
  });

  describe("an introduction names the speaker only when the name ends what they say", () => {
    const people = [
      { name: "Anna Kim", email: null },
      { name: "Tom Becker", email: null },
      { name: "Katarzyna Lis", email: null },
      { name: "Tomasz Kowalski", email: null },
    ];
    test.each([
      [["Hi, I'm Anna Kim's manager, she asked me to sit in."]],
      [["Honestly I'm Tom-level busy this week, can we push it?"]],
      [["Hello, I'm Anna and Tom's manager, they will join in a minute."]],
      [["Sure, and I'm Tom Cruise."]],
      [["I'm Anna today, basically, I'm covering all her accounts."]],
      [["Okay, for this demo I'm Anna, the customer, and you're support."]],
      [["Let's say I'm Anna and I open the app for the first time."]],
      [["Powiedzmy, że jestem Kasią i klikam tutaj w fakturę."]],
      [["Everyone thinks I'm Anna, we're sisters."]],
      [["There's a message in the chat: hi, I'm Tom Becker and I can't unmute."]],
      [["So in the bot you type my name is Tom and it creates the ticket."]],
      [["And then on the call he literally said,", "I'm Tom Becker and I own billing."]],
      [["Let me play you the voicemail.", "Hi, my name is Tom Becker, please call me back."]],
      [["Jestem, Kasia. Przepraszam, miałam wyciszony mikrofon."]],
      [["I am, Anna. Sorry, I was on mute."]],
      [["Jestem Kasiu, przepraszam za spóźnienie."]],
      [["Jestem gotowa, możemy zaczynać. Tomasz Kowalski, zapraszam."]],
      [["Okay, I think that's everybody. Anna here."]],
    ])("%j names no one", (lines) => {
      expect(
        name(
          lines.map((text): Turn => [1, text]),
          people,
        )(1),
      ).toEqual({ kind: "unnamed" });
    });
    test.each([
      ["I'm Anna and I run design.", "suggested:Anna Kim"],
      ["Jestem Kasia i prowadzę finanse.", "suggested:Katarzyna Lis"],
      ["Yeah, and I'm the other one. Tomasz Kowalski, frontend.", "suggested:Tomasz Kowalski"],
      ["Hi everyone. Anna here.", "suggested:Anna Kim"],
    ])("%j still introduces", (line, expected) => {
      expect(shown(name([[1, line]], people)(1))).toBe(expected);
    });
  });

  test.each<[string, Turn[], string]>([
    ["a list of who is here", [[1, "Tu Ania, tu Tomek, a reszta dołączy."]], "Aniu"],
    [
      "a recording played",
      [
        [1, "Puszczę wam nagranie."],
        [1, "Cześć, tu Ania, oddzwońcie."],
      ],
      "Aniu",
    ],
    ["a product presented", [[1, "This is Ada. It schedules your shifts."]], "Ada"],
    ["a role-play", [[1, "Okay, for this demo I'm Anna, the customer."]], "Anna"],
    ["a scene", [[1, "Zagrajmy scenkę. Ja jestem Piotr, klient."]], "Piotrze"],
    ["a word that is no name", [[1, "I'm Canadian."]], "Canadian"],
  ])("%s is not named automatically, even when the speaker then answers to it", (_, said, call) => {
    const named = name(
      [...said, ["you", `${call}, what next?`], [1, "Sure."]],
      [
        { name: "Anna Kowalska", email: null },
        { name: "Tomasz Nowak", email: null },
        { name: "Ada Lee", email: null },
        { name: "Piotr Wójcik", email: null },
      ],
    );
    expect(named(1).kind).not.toBe("auto");
  });

  test("without a calendar, however clear the evidence, a name is only suggested", () => {
    const turns: Turn[] = [
      [1, "Hi, I'm Tom."],
      ["you", "Tom, where's the report?"],
      [1, "In the shared drive."],
    ];
    expect(shown(name(turns)(1))).toBe("suggested:Tom");
    expect(shown(name(turns, [{ name: "Tom Becker", email: null }])(1))).toBe("auto:Tom Becker");
  });

  test.each<[string, Turn[]]>([
    [
      "an impression",
      [
        [1, "You know how he talks. Hello, Michael here, where is my deck?"],
        [2, "Michael, where is my deck?"],
        [1, "Coming, coming."],
        [2, "Okay Sarah, seriously, what's next?"],
        [1, "The budget."],
      ],
    ],
    [
      "a joke answered about someone else",
      [
        [1, "Oh sure, I'm Peter, I sign everything."],
        [2, "Peter, will you sign my raise?"],
        [1, "Signed."],
        [2, "Ha. Greg, did he sign the budget?"],
        [1, "Not yet, he's still reading."],
      ],
    ],
    [
      "two people sharing one voice",
      [
        [1, "Cześć, jestem Ola. A ja jestem Bartek, siedzimy razem."],
        [2, "Bartek, jak idzie migracja?"],
        [1, "Jest w połowie."],
      ],
    ],
    [
      "a part in a role-play someone else set up",
      [
        ["you", "Let's role-play the support call, you're the customer."],
        [1, "Hi, I'm Anna, my invoice is wrong."],
        ["you", "Anna, what's the invoice number?"],
        [1, "Twelve forty."],
      ],
    ],
    [
      "someone taking over a colleague's seat",
      [
        [1, "Hi, I'm Anna."],
        ["you", "Anna, how's the release going?"],
        [1, "Good, we ship on Friday."],
        [1, "Sorry, I just sat down at Anna's desk. What did I miss?"],
      ],
    ],
    [
      "a voice that later thanks the person by name",
      [
        [1, "Hi, I'm Ola from finance."],
        ["you", "Ola, did the invoice go out?"],
        [1, "Yes, it went out Monday."],
        [1, "Thanks Ola. On the legal side we still need the signature."],
      ],
    ],
    [
      "a message read out",
      [
        [1, "Mam tu maila z rana."],
        [1, "Dzień dobry, tu Ola z działu prawnego, potrzebuję umowy do piątku."],
        [2, "Ola, jesteś z nami?"],
        [1, "Jeszcze nie dołączyła, ma być później."],
      ],
    ],
    [
      "a sales opener shown as an example",
      [
        [1, "Let me show how the cold call opens."],
        [1, "Hello, I'm Greg from Acme, do you have a minute?"],
        [2, "Greg, how much does it cost?"],
        [1, "It starts at forty dollars a seat."],
      ],
    ],
    [
      "an interpreter speaking as the guest",
      [
        [1, "I'm Peter Novak, the plant director, thank you for having me."],
        ["you", "Peter, what is your monthly capacity?"],
        [1, "We produce two thousand units a month."],
      ],
    ],
  ])("%s is not named automatically, even from the calendar", (_, turns) => {
    const everyone = [
      "Michael Brown",
      "Sarah Lee",
      "Peter Novak",
      "Greg Hill",
      "Ola Maj",
      "Bartek Lis",
      "Anna Kowalska",
    ].map((full) => ({ name: full, email: null }));
    expect(name(turns, everyone)(1).kind).not.toBe("auto");
  });

  test("a weak introduction is confirmed by being asked by name, not by a greeting", () => {
    const people = [
      { name: "Anna Kim", email: null },
      { name: "Joe Park", email: null },
    ];
    const greeted = name(
      [
        [1, "Before we start. This is Anna from design."],
        [2, "Hi Anna!"],
        [1, "Yeah, started on Monday."],
        ["you", "Welcome, Anna."],
      ],
      people,
    );
    expect(greeted(1).kind).not.toBe("auto");
    const asked = name(
      [
        [1, "Hi, this is Anna from design."],
        ["you", "Anna, can you start with the mockups?"],
        [1, "Sure, sharing my screen."],
      ],
      people,
    );
    expect(shown(asked(1))).toBe("auto:Anna Kim");
  });

  test("a cue that is not the speaker saying who they are names no one", () => {
    const people = [
      { name: "Marta Wójcik", email: null },
      { name: "Ewa Nowak", email: null },
      { name: "Priya Shah", email: "priya@example.com" },
      { name: "Mark Ellis", email: "mark@example.com" },
      { name: "Anna Kim", email: "anna@example.com" },
    ];
    for (const line of [
      "Już jestem, Marto.",
      "Tak, jestem, Ewa mnie wpuściła.",
      "If I'm Priya and I open this on Monday, what do I see first?",
      "He's like, I'm Mark, I hate dashboards.",
      "Hi, I'm hosting today. Anna Kim, welcome!",
    ])
      expect(name([[1, line]], people)(1)).toEqual({ kind: "unnamed" });
    const story = name([[1, "dzwoni klientka i mówi jestem Kasia z banku"]]);
    expect(story(1)).toEqual({ kind: "unnamed" });
    expect(name([[1, "W pracy jestem miła."]])(1)).toEqual({ kind: "unnamed" });
  });

  test("a self-introduction another voice contradicts is only suggested", () => {
    const named = name(
      [
        [1, "Okay. Anna here, great, let's give the others two minutes."],
        [2, "Hi Mark! Sorry, my camera is off."],
      ],
      [
        { name: "Anna Kim", email: "anna@example.com" },
        { name: "Mark Ellis", email: "mark@example.com" },
        { name: "Tom Becker", email: "tom@example.com" },
      ],
    );
    expect(named(1).kind).not.toBe("auto");
  });

  test("a colleague answering for the person called gets at most a suggestion", () => {
    const people = [
      { name: "Tomasz Kowal", email: "t.kowal@firma.pl" },
      { name: "Bartłomiej Nowak", email: "b.nowak@firma.pl" },
    ];
    const covered = name(
      [
        ["you", "Tomku, pokażesz liczby?"],
        [2, "Tak, laptop padł, mam slajdy. Przychód wzrósł o dwanaście procent."],
        ["you", "Super. A churn, Tomku?"],
        [2, "Churn bez zmian."],
      ],
      people,
    );
    expect(covered(2).kind).not.toBe("auto");
    for (const reply of ["Tomka nie ma.", "Odpowiem w imieniu Tomka, liczby są dobre."]) {
      const away = name(
        [
          ["you", "Tomku, pokażesz liczby?"],
          [2, reply],
        ],
        people,
      );
      expect(away(2)).toEqual({ kind: "unnamed" });
    }
  });

  test.each([
    ["So, I'm Anna's manager.", "Anna Fischer"],
    ["Hi, I'm Marta's manager, she's out today.", "Marta Zając"],
    ["Dobra, to ja. Jestem szefem Anny, tej od raportów.", "Anna Nowak"],
  ])("%s does not name the speaker after the person they mention", (text, attendee) => {
    const named = name(
      [
        [1, text],
        [2, "Hi."],
      ],
      [{ name: attendee, email: null }],
    );
    expect(named(1)).toEqual({ kind: "unnamed" });
  });

  test.each([
    "I'm Polish, so the date format matters.",
    "I'm Italian.",
    "Jestem Polakiem.",
    "Same here.",
    "Problem here. The build is red.",
  ])("%s is not an introduction", (text) => {
    expect(
      name([
        [1, text],
        [2, "Okay."],
      ])(1),
    ).toEqual({ kind: "unnamed" });
  });

  test.each([
    ["It's Marta.", "Marta Zając"],
    ["Nie jestem Tomek, to pomyłka.", "Tomasz Kowalski"],
    ["I'm not sure. Tomasz Kowalski, probably.", "Tomasz Kowalski"],
    ["This is Ewa. She will take notes today.", "Ewa Lis"],
    ["Wczoraj nowa osoba powiedziała mi: jestem Ewa, będę w zespole.", "Ewa Lis"],
    ["No i mówi Marta: zróbmy to od nowa.", "Marta Zając"],
    ["Tu, Marta, masz link do dokumentu.", "Marta Zając"],
    ["Jestem tu nowy. Szefem jest ktoś inny. Tomasz Kowalski, nasz lider.", "Tomasz Kowalski"],
    ["Jestem z IT. Tomasz Kowalski zatwierdził deploy.", "Tomasz Kowalski"],
  ])("%s does not introduce the speaker", (text, attendee) => {
    const named = name(
      [
        [2, "Kto teraz?"],
        [1, text],
        [2, "Okej."],
      ],
      [{ name: attendee, email: null }],
    );
    expect(named(1)).toEqual({ kind: "unnamed" });
  });

  test("a full name after a strong cue introduces the speaker only in their first turn", () => {
    const tomasz = [{ name: "Tomasz Kowalski", email: null }];
    const intro = "Jestem tym drugim. Tomasz Kowalski, frontend.";
    expect(shown(name([[1, intro]], tomasz)(1))).toBe("suggested:Tomasz Kowalski");
    const later = name(
      [
        [1, "Cześć, słychać mnie?"],
        [2, "Kto robi deploy?"],
        [1, intro],
      ],
      tomasz,
    );
    expect(later(1)).toEqual({ kind: "unnamed" });
  });

  test("a full name given as an answer names neither the one who answers nor the one who asks", () => {
    const named = name(
      [
        [1, "Kto robi deploy?"],
        [2, "Tomasz Kowalski."],
        [1, "A kto testy?"],
        [2, "Tomasz Kowalski."],
        [1, "Dobra."],
      ],
      [{ name: "Tomasz Kowalski", email: null }],
    );
    expect([named(1).kind, named(2).kind]).not.toContain("auto");
  });

  test.each([
    ["Chyba jeszcze dojeżdża, zacznijmy bez niego.", "Napiszę do niego na Slacku."],
    ["Jeszcze go nie ma.", "Może się spóźni."],
  ])("someone who answers for an absent person called by name is not them: %s", (first, then) => {
    const named = name(
      [
        ["you", "Tomku, jesteś z nami?"],
        [1, first],
        [2, "Tak, możemy zacząć od budżetu."],
        ["you", "Tomek, słyszysz nas?"],
        [1, then],
      ],
      [{ name: "Tomasz Kowalski", email: "t.kowalski@acme.pl" }],
    );
    expect(named(1).kind).not.toBe("auto");
  });

  test("a name said to someone mid-monologue does not name whoever speaks next", () => {
    const monologue: Turn[] = [
      [1, "Tak. Marto, wrzuciłaś liczby, więc je pokażę."],
      [1, "Marto, koszty serwerów dopiszemy potem. Dalej harmonogram."],
      [2, "Harmonogram mi pasuje."],
    ];
    const marta = [{ name: "Marta Lewandowska", email: null }];
    expect(name([["you", "Zaczynamy?"], ...monologue], marta)(2)).toEqual({ kind: "unnamed" });
    const named = name(
      [
        [2, "Zaczynamy od budżetu?"],
        ...monologue,
        [3, "Cześć, jestem Marta, sorry za spóźnienie."],
        ["you", "Marto, zaczniesz od budżetu?"],
        [3, "Jasne, już otwieram."],
      ],
      marta,
    );
    expect(named(2).kind).not.toBe("auto");
    expect(shown(named(3))).toBe("auto:Marta Lewandowska");
  });

  test("a name called twice in one breath counts as one call", () => {
    const named = name(
      [
        ["you", "Marta? Marta, słyszysz nas?"],
        [1, "Nie słychać."],
      ],
      [{ name: "Marta Zając", email: null }],
    );
    expect(named(1).kind).not.toBe("auto");
  });

  test("a form only ever used to call someone counts without a comma", () => {
    const named = name(
      [
        ["you", "Co o tym sądzisz Tomku?"],
        [1, "Że to dobry plan."],
        ["you", "A budżet, jak myślisz Tomku?"],
        [1, "Wystarczy."],
        [2, "Rozmawiałem o Tomku z działem kadr."],
      ],
      [{ name: "Tomasz Kowalski", email: null }],
    );
    expect(named(1)).toEqual(expect.objectContaining({ name: "Tomasz Kowalski" }));
    expect(
      name(
        [
          ["you", "Wiesz coś nowego o Tomku?"],
          [1, "Nie, nic."],
          ["you", "A słyszałeś coś o Tomku?"],
          [1, "Też nie."],
        ],
        [{ name: "Tomasz Kowalski", email: null }],
      )(1),
    ).toEqual({ kind: "unnamed" });
    expect(
      name(
        [
          [2, "Is the bug fixed?"],
          [1, "Yes, two days ago."],
          [2, "Great."],
          [1, "And the docs a week ago."],
          [2, "Thanks."],
        ],
        [{ name: "Agnieszka Król", email: null }],
      )(2),
    ).toEqual({ kind: "unnamed" });
  });

  test("someone who is talked about but neither attends nor introduces themselves names no one", () => {
    const named = name([
      ["you", "As Piotr said, the job fails."],
      [1, "Piotr, did you check it?"],
      [2, "Yes."],
      ["you", "Thanks, Piotr."],
    ]);
    expect([named(1), named(2)]).toEqual([{ kind: "unnamed" }, { kind: "unnamed" }]);
  });

  test("an unknown introduced name counts only once someone else asks the speaker by it", () => {
    expect(
      name([
        [1, "Same here."],
        [2, "Hi, I'm Rachel."],
      ])(1),
    ).toEqual({ kind: "unnamed" });
    expect(name([[1, "Hi, I'm Rachel."]])(1)).toEqual({ kind: "unnamed" });
    expect(
      shown(
        name([
          [1, "Hi, I'm Rachel."],
          ["you", "Rachel, what made you look at us?"],
          [1, "We need a new vendor."],
        ])(1),
      ),
    ).toBe("suggested:Rachel");
  });

  test("a first name two attendees share is not enough on its own", () => {
    const annas = [
      { name: "Anna Kowalska", email: null },
      { name: "Anna Nowak", email: null },
    ];
    expect(name([[1, "Jestem Ania."]], annas)(1)).toEqual({ kind: "unnamed" });
    expect(shown(name([[1, "Jestem Ania. Ania Nowak."]], annas)(1))).toBe("suggested:Anna Nowak");
  });

  test("a confirmed name stays as the user set it", () => {
    const named = name([[1, "Cześć, tu Tomek."]], [{ name: "Tomasz Nowak", email: null }], {
      1: "Szef",
    });
    expect(named(1)).toEqual({ kind: "confirmed", name: "Szef", personId: null });
  });

  test("one person split over two speakers gets one id on both", () => {
    const named = name(
      [
        [1, "Cześć, jestem Kuba."],
        ["you", "Hej."],
        [2, "Sorry, wróciłem. Jestem Kuba, internet mi padł."],
        ["you", "Kuba, pokażesz demo?"],
        [2, "Tak, już udostępniam."],
      ],
      [{ name: "Jakub Wróbel", email: "j.wrobel@softhouse.pl" }],
    );
    expect([named(1), named(2)]).toEqual([
      expect.objectContaining({ kind: "suggested", personId: "email:j.wrobel@softhouse.pl" }),
      expect.objectContaining({ kind: "auto", personId: "email:j.wrobel@softhouse.pl" }),
    ]);
  });

  describe("presenting someone else is not an introduction", () => {
    const markAndAnna = [
      { name: "Mark Ellis", email: "mark@example.com" },
      { name: "Anna Kim", email: "anna@example.com" },
    ];

    test("a manager presents a new hire who has not spoken yet", () => {
      const named = name(
        [
          ["you", "Okay, I think we're all here. Let's start."],
          [
            1,
            "Before we start, quick news. Everyone, this is Anna, our new designer. She joins the onboarding squad from Monday.",
          ],
          [2, "Hi everyone! Really happy to be here."],
          ["you", "Welcome aboard."],
          [1, "Right, first item is the release date."],
        ],
        markAndAnna,
      );
      expect(named(1)).toEqual({ kind: "unnamed" });
    });

    test.each([
      "Everyone, this is Anna.",
      "Morning. So, this is Anna, our new designer, and she'll run the research track.",
      "So, this is Anna from design, and she'll run research.",
    ])("%s", (text) => {
      expect(
        name(
          [
            [1, text],
            [2, "Hi all!"],
          ],
          markAndAnna,
        )(1),
      ).toEqual({ kind: "unnamed" });
    });

    test("Słuchajcie, tu Ola, nowa osoba w zespole, zaczyna od poniedziałku.", () => {
      const named = name(
        [
          [1, "Słuchajcie, tu Ola, nowa osoba w zespole, zaczyna od poniedziałku."],
          [2, "Cześć wszystkim!"],
        ],
        [
          { name: "Marek Wójcik", email: null },
          { name: "Aleksandra Lis", email: null },
        ],
      );
      expect(named(1)).toEqual({ kind: "unnamed" });
    });

    test("someone new to the team still introduces themself", () => {
      const named = name(
        [
          [1, "Cześć, jestem Ola, nowa osoba w zespole."],
          [2, "Cześć, witaj!"],
        ],
        [{ name: "Aleksandra Lis", email: null }],
      );
      expect(shown(named(1))).toBe("suggested:Aleksandra Lis");
    });

    test("greeting the room before a weak cue still introduces the speaker", () => {
      expect(shown(name([[1, "Hi everyone, this is Anna."]], markAndAnna)(1))).toBe(
        "suggested:Anna Kim",
      );
    });
  });

  test.each<[string, Turn[], Attendee[]]>([
    [
      "pl",
      [
        ["you", "Dobra, co mamy od klienta?"],
        [
          1,
          "Przyszła wiadomość głosowa, czytam transkrypcję. Dzień dobry, tu Marek z Optimy, mamy problem z fakturą za listopad.",
        ],
        ["you", "Okej, to oddzwonimy po spotkaniu."],
        [1, "Jasne, wezmę to na siebie."],
      ],
      [{ name: "Kasia Lewandowska", email: "k.lewandowska@firma.pl" }],
    ],
    [
      "en",
      [
        [
          1,
          "Let me read the voicemail. Hi, this is Dave from Northwind, calling about the invoice.",
        ],
        ["you", "Okay."],
      ],
      [
        { name: "Dave Hill", email: null },
        { name: "Kim Ross", email: null },
      ],
    ],
  ])("reading a message aloud does not introduce the reader (%s)", (_, turns, attendees) => {
    expect(name(turns, attendees)(1)).toEqual({ kind: "unnamed" });
  });

  test("the same introduction said by the caller is theirs", () => {
    const named = name(
      [
        [1, "Hi, I'm Dave from Northwind, I'll take notes."],
        ["you", "Okay."],
      ],
      [
        { name: "Dave Hill", email: null },
        { name: "Kim Ross", email: null },
      ],
    );
    expect(shown(named(1))).toBe("suggested:Dave Hill");
  });

  test("someone who answers for the person called and mentions them is not them", () => {
    const tomAndBen = [
      { name: "Tom Becker", email: "tom@example.com" },
      { name: "Ben Ortiz", email: "ben@example.com" },
    ];
    const covered = name(
      [
        ["you", "Tom, can you walk us through the numbers?"],
        [2, "Yeah. Tom's laptop died, so I've got his slides. Revenue is up twelve percent."],
        ["you", "Great. And churn, Tom?"],
        [2, "Churn is flat quarter over quarter."],
      ],
      tomAndBen,
    );
    expect(covered(2)).toEqual({ kind: "unnamed" });
    const answered = name(
      [
        ["you", "Tom, can you walk us through the numbers?"],
        [2, "Yeah. Revenue is up twelve percent."],
        ["you", "Great. And churn, Tom?"],
        [2, "Churn is flat quarter over quarter."],
      ],
      tomAndBen,
    );
    expect(shown(answered(2))).toBe("suggested:Tom Becker");
  });

  test("a part in a role-play is only suggested, with a calendar or without", () => {
    const rolePlay: Turn[] = [
      ["you", "Let's do the role-play. Leo, you're the customer."],
      [1, "Okay. Hi, I'm Sarah, I run procurement at a mid-size logistics firm."],
      ["you", "Hi Sarah, thanks for taking the call. What made you look at us?"],
      [1, "Our current vendor keeps missing deadlines."],
      ["you", "Got it. Sarah, how many seats are we talking about?"],
      [1, "Around two hundred."],
    ];
    expect(shown(name(rolePlay, [{ name: "Leo Grant", email: "leo@example.com" }])(1))).toBe(
      "suggested:Sarah",
    );
    expect(shown(name(rolePlay)(1))).toBe("suggested:Sarah");
  });

  test("asking whether someone is here does not introduce the speaker", () => {
    const annaAndRaj = [
      { name: "Anna Kim", email: "anna@example.com" },
      { name: "Raj Mehta", email: "raj@example.com" },
    ];
    const asked = name(
      [
        ["you", "Can we start?"],
        [1, "One sec. Anna here? We need her for the budget part."],
        ["you", "I don't think she joined yet."],
        [1, "Okay, let's start without the budget."],
      ],
      annaAndRaj,
    );
    expect(asked(1)).toEqual({ kind: "unnamed" });
    const introduced = name([[1, "Hi, I'm Anna, can you hear me?"]], annaAndRaj);
    expect(shown(introduced(1))).toBe("suggested:Anna Kim");
  });

  test("an email-only attendee takes the name they introduce themselves with", () => {
    const named = name(
      [
        [1, "Hi, I'm Gosia Mazur."],
        [2, "Hello. Gosia, can you share the doc?"],
        [1, "Sure, one second."],
      ],
      [{ name: "g.mazur@acme.pl", email: "g.mazur@acme.pl" }],
    );
    expect(named(1)).toEqual(
      expect.objectContaining({
        kind: "auto",
        name: "Gosia Mazur",
        personId: "email:g.mazur@acme.pl",
      }),
    );
  });

  test("presenting someone to the room is not an introduction, greeting it is", () => {
    const people = [
      { name: "Anna Kim", email: "anna@example.com" },
      { name: "Aleksandra Lis", email: null },
      { name: "Jakub Wróbel", email: null },
    ];
    const team = name(
      [
        [1, "Team, this is Anna. Welcome!"],
        [2, "Thanks, happy to be here."],
      ],
      people,
    );
    expect(team(1)).toEqual({ kind: "unnamed" });
    const drodzy = name(
      [
        [1, "Moi drodzy, tu Ola. Przywitajcie się!"],
        [2, "Cześć, miło mi."],
      ],
      people,
    );
    expect(drodzy(1)).toEqual({ kind: "unnamed" });
    for (const line of [
      "Everyone, please welcome our new designer. This is Anna.",
      "Hi everyone, Anna here. She's shadowing me today.",
      "Hi all, this is Anna. Our new hire, starting Monday.",
      "Witam wszystkich. Tu Ola. Od dziś pracuje z nami.",
      "Hej wszyscy, tutaj Ola. Przywitajcie ją ciepło!",
    ])
      expect(name([[1, line]], people)(1)).toEqual({ kind: "unnamed" });
    const morning = name([[1, "Good morning everyone, this is Anna Kim from support."]], people);
    expect(shown(morning(1))).toBe("suggested:Anna Kim");
    const met = name([[1, "Hi, this is Anna, nice to meet you all."]], people);
    expect(shown(met(1))).toBe("suggested:Anna Kim");
    const back = name([[1, "Wróciłem, sorry, tu Kuba, internet mi padł."]], people);
    expect(shown(back(1))).toBe("suggested:Jakub Wróbel");
  });

  test("a host handing over to a colleague or a slide is not introducing themselves", () => {
    const people = [
      { name: "Raj Patel", email: "raj@example.com" },
      { name: "Ania Kowalska", email: null },
    ];
    for (const line of [
      "Hi everyone, this is Raj from the platform team, I asked him to walk us through the migration.",
      "Dobra, tu Ania z marketingu chciała coś dodać.",
      "Okej, tu Ania z marketingu chce coś powiedzieć.",
      "Next slide is our org chart. This is Raj from support.",
    ])
      expect(name([[1, line]], people)(1)).toEqual({ kind: "unnamed" });
    const ania = name([[1, "Dobra, tu Ania z marketingu, chciałam coś dodać."]], people);
    expect(shown(ania(1))).toBe("suggested:Ania Kowalska");
  });

  test("jestem with the instrumental introduces the speaker", () => {
    const named = name(
      [[1, "Cześć, jestem Tomkiem z frontu."]],
      [{ name: "Tomasz Wolski", email: null }],
    );
    expect(shown(named(1))).toBe("suggested:Tomasz Wolski");
  });

  test("answering whether someone is here does not make the speaker them", () => {
    const people = [
      { name: "Ewa Nowak", email: "ewa@example.com" },
      { name: "Mark Ellis", email: "mark@example.com" },
    ];
    const english = name(
      [
        [1, "Ewa, you there?"],
        [2, "Not yet, running late apparently."],
        [1, "Ewa, you with us now?"],
        [2, "Still nothing, texted a minute ago."],
      ],
      people,
    );
    expect(english(2)).toEqual({ kind: "unnamed" });
    const notYet = name(
      [
        ["you", "Ewa, have you joined yet?"],
        [1, "Not yet."],
        ["you", "Ewa, are you connected?"],
        [1, "Nope, not yet."],
      ],
      people,
    );
    expect(notYet(1)).toEqual({ kind: "unnamed" });
    const polish = name(
      [
        [1, "Ewa? Jest Ewa?"],
        [2, "Jeszcze nie dołączyła."],
        [1, "Ewa, jesteś już?"],
        [2, "Dalej nie ma, pisała, że się spóźni."],
      ],
      people,
    );
    expect(polish(2)).toEqual({ kind: "unnamed" });
  });

  test("a remembered voice names a speaker nobody names, even with no calendar", () => {
    const turns: Turn[] = [
      ["you", "Let's start."],
      [1, "Morning, the signup screens are on staging."],
      [2, "Great, I'll test them today."],
    ];
    const named = name(turns, [], {}, [voice(1, "Marta Zielińska")]);
    expect(named(1)).toEqual({
      kind: "auto",
      name: "Marta Zielińska",
      personId: "person:Marta Zielińska",
      reasons: [{ kind: "voice", atMs: null }],
    });
    expect(named(2)).toEqual({ kind: "unnamed" });
    const unsure = [voice(1, "Marta Zielińska", { confident: false })];
    expect(shown(name(turns, [], {}, unsure)(1))).toBe("suggested:Marta Zielińska");
    // A voice that is only alike does not vouch for a name nobody invited, however it was said.
    const answered = name(
      [
        [1, "Hi, I'm Marta."],
        ["you", "Marta, can you start?"],
        [1, "Sure."],
      ],
      [],
      {},
      unsure,
    );
    expect(shown(answered(1))).toBe("suggested:Marta Zielińska");
  });

  test("a remembered voice does not name a speaker the meeting gives another name or talks about", () => {
    const marta = [voice(1, "Marta Zielińska")];
    const claimed = name([[1, "Morning, tu Jan, z sali konferencyjnej."]], [], {}, marta);
    expect(claimed(1).kind).not.toBe("auto");
    const called = name(
      [
        ["you", "Basiu, możesz pokazać wykres?"],
        [1, "Jasne, już udostępniam."],
      ],
      [{ name: "Barbara Lis", email: "b.lis@example.pl" }],
      {},
      marta,
    );
    expect(called(1).kind).not.toBe("auto");
    // Saying the name and then talking about that person says someone else shares the voice.
    const aboutHer = name(
      [
        [1, "Hi, I'm Marta."],
        [1, "I'll ask Marta for the numbers."],
      ],
      [],
      {},
      marta,
    );
    expect(aboutHer(1).kind).not.toBe("auto");
    // A name nobody knows still says the cluster may hold someone besides Marta.
    const stranger = name(
      [
        ["you", "Let's start."],
        [1, "Hi everyone, this is Bob, by the way."],
        [1, "The signup screens are on staging."],
      ],
      [],
      {},
      marta,
    );
    expect(stranger(1).kind).not.toBe("auto");
    // A name that fits the remembered person too ("Ania" for two Annas) does not argue against her.
    const ambiguous = name(
      [[1, "Cześć, tu Ania."]],
      [{ name: "Anna Nowak", email: "anna.nowak@example.pl" }],
      {},
      [voice(1, "Anna Kowalska")],
    );
    expect(shown(ambiguous(1))).toBe("auto:Anna Kowalska");
  });

  test("a remembered voice does not name a speaker when another speaker answers to that name", () => {
    const named = name(
      [
        [1, "Hi, I'm Marta."],
        [2, "Hi, I'm Marta."],
        ["you", "Marta, can you start?"],
        [2, "Sure."],
        ["you", "Thanks, Marta."],
      ],
      [],
      {},
      [voice(1, "Marta Zielińska")],
    );
    expect(named(1).kind).not.toBe("auto");
  });

  test("a confident voice of someone else turns a name from the meeting into a suggestion", () => {
    const jan = [{ name: "Jan Sowa", email: "j.sowa@example.pl" }];
    const turns: Turn[] = [
      [1, "Cześć, jestem Jan."],
      ["you", "Janie, zaczniesz?"],
      [1, "Jasne."],
    ];
    expect(shown(name(turns, jan)(1))).toBe("auto:Jan Sowa");
    expect(shown(name(turns, jan, {}, [voice(1, "Ewa Majewska")])(1))).toBe("suggested:Jan Sowa");
  });

  test("an attendee who is a remembered person is invited, under the user's name for them", () => {
    const named = name(
      [
        [1, "Cześć, jestem Kasia."],
        ["you", "Kasiu, zaczniesz?"],
        [1, "Jasne."],
      ],
      [{ name: "Katarzyna Nowak", email: "k.nowak@firma.pl" }],
      {},
      [voice(1, "Kasia Nowak", { confident: false, aliases: ["k.nowak@firma.pl"] })],
    );
    expect(named(1)).toEqual({
      kind: "auto",
      name: "Kasia Nowak",
      personId: "person:Kasia Nowak",
      reasons: [
        { kind: "introduced", atMs: 0 },
        { kind: "addressed", atMs: 3000 },
        { kind: "voice", atMs: null },
      ],
    });
  });

  test("a remembered voice holds in a role-play and off the calendar, not for a speaker with two names", () => {
    const marta = [voice(1, "Marta Zielińska")];
    const offCalendar = name(
      [
        ["you", "Let's do a quick roleplay after the demo."],
        [1, "Sounds good."],
      ],
      [{ name: "Leo Grant", email: "leo.grant@example.com" }],
      {},
      marta,
    );
    expect(shown(offCalendar(1))).toBe("auto:Marta Zielińska");
    const twoNames = name(
      [
        [1, "Hi, I'm Marta."],
        [1, "I'm Zed, by the way."],
      ],
      [],
      {},
      marta,
    );
    expect(shown(twoNames(1))).toBe("suggested:Marta Zielińska");
  });
});
