import fc from "fast-check";
import { describe, expect, test } from "vite-plus/test";

import { LANGUAGES } from "./language.ts";
import { assertPlausibleCleanup } from "./plausibility.ts";

const fixedSeed = { seed: 20261203, numRuns: 1_000 };

const SAID = [
  "anna",
  "review",
  "pricing",
  "page",
  "monday",
  "send",
  "update",
  "team",
  "release",
  "budget",
  "onboarding",
  "windows",
  "meeting",
  "report",
  "client",
  "design",
  "draft",
  "invoice",
  "launch",
  "server",
  "backup",
  "office",
  "coffee",
  "ticket",
  "deploy",
  "migration",
  "records",
  "table",
] as const;
const UNSAID = ["weather", "dinner", "holiday", "garden", "music", "picture", "travel", "kitchen"];
const FILLERS = ["um", "uh", "er", "erm", "hmm", "like", "so", "actually", "you know", "i mean"];

const words = (min: number, max = 24) =>
  fc.uniqueArray(fc.constantFrom(...SAID), { minLength: min, maxLength: max });
const sentence = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}.`;
const accepts = (input: string, output: string) => {
  expect(() => assertPlausibleCleanup(input, output, false)).not.toThrow();
};
const rejects = (input: string, output: string, reason?: string) => {
  expect(() => assertPlausibleCleanup(input, output, false)).toThrow(reason);
};

describe("assertPlausibleCleanup properties", () => {
  test("accepts an unchanged transcript in every language", () => {
    const transcript = fc
      .string({ unit: "grapheme", maxLength: 80 })
      .filter((text) => !/<\/?think>|<\|im_(start|end)\|>/.test(text));
    fc.assert(
      fc.property(fc.constantFrom(...LANGUAGES), transcript, (language, text) => {
        expect(() => assertPlausibleCleanup(text, text, false, language)).not.toThrow();
      }),
      fixedSeed,
    );
  });

  test("accepts a cleanup that only adds casing and punctuation", () => {
    fc.assert(
      fc.property(words(1), (said) => accepts(said.join(" "), sentence(said.join(", ")))),
      fixedSeed,
    );
  });

  test("accepts a formal cleanup that expands a contracted opener", () => {
    const opener = fc.constantFrom(
      ["here's", "Here is"],
      ["here is", "Here's"],
      ["i'm sorry", "I am sorry"],
      ["i am sorry", "I'm sorry"],
      ["i can't", "I cannot"],
      ["i cannot", "I can't"],
    );
    fc.assert(
      fc.property(opener, words(2, 10), ([spoken, written], rest) =>
        accepts(`${spoken} ${rest.join(" ")}`, `${written} ${rest.join(" ")}.`),
      ),
      fixedSeed,
    );
  });

  test("accepts an empty cleanup of filler-only speech", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...FILLERS), { minLength: 1, maxLength: 12 }), (said) =>
        accepts(said.join(" "), ""),
      ),
      fixedSeed,
    );
  });

  test("rejects an empty cleanup of speech that is not filler", () => {
    const speech = fc
      .tuple(words(1, 30), fc.array(fc.constantFrom(...FILLERS), { maxLength: 6 }))
      .chain(([said, fillers]) => fc.shuffledSubarray([...said, ...fillers], { minLength: 1 }))
      .filter((said) => said.some((word) => SAID.some((content) => content === word)));
    fc.assert(
      fc.property(speech, (said) => rejects(said.join(" "), "")),
      fixedSeed,
    );
  });

  test("rejects a cleanup that keeps under 80% of the words said", () => {
    const dropped = words(3, 30).chain((said) =>
      fc.tuple(
        fc.constant(said),
        fc.subarray(said, { minLength: 1, maxLength: Math.ceil(0.8 * said.length) - 1 }),
      ),
    );
    fc.assert(
      fc.property(dropped, ([said, kept]) =>
        rejects(said.join(" "), sentence(kept.join(" ")), "words"),
      ),
      fixedSeed,
    );
  });

  test("rejects a cleanup that adds words the user did not say", () => {
    const added = words(3, 20).chain((said) =>
      fc.tuple(
        fc.constant(said),
        fc.uniqueArray(fc.constantFrom(...UNSAID), {
          minLength: Math.floor(said.length / 4) + 1,
          maxLength: Math.min(said.length, UNSAID.length),
        }),
      ),
    );
    fc.assert(
      fc.property(added, ([said, extra]) =>
        rejects(
          said.join(" "),
          `${sentence(said.join(" "))} ${sentence(extra.join(" "))}`,
          "added",
        ),
      ),
      fixedSeed,
    );
  });

  test("rejects a cleanup that changes a number", () => {
    const numbers = fc
      .tuple(fc.nat(99_999), fc.nat(99_999))
      .filter(([said, written]) => said !== written);
    fc.assert(
      fc.property(words(1, 8), words(1, 8), numbers, (before, after, [said, written]) =>
        rejects(
          `${before.join(" ")} ${said} ${after.join(" ")}`,
          sentence(`${before.join(" ")} ${written} ${after.join(" ")}`),
          "number",
        ),
      ),
      fixedSeed,
    );
  });

  test("reads a number split by a filler as one number", () => {
    const tens = fc.constantFrom(
      ...["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"].map(
        (word, i) => [word, 20 + 10 * i] as const,
      ),
    );
    const units = fc.constantFrom(
      ...["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"].map(
        (word, i) => [word, 1 + i] as const,
      ),
    );
    const filler = fc.constantFrom("um", "uh", "er", "erm");
    fc.assert(
      fc.property(
        words(1, 6),
        words(1, 6),
        tens,
        filler,
        units,
        (before, after, [ten, tenValue], hesitation, [unit, unitValue]) => {
          const said = `${before.join(" ")} ${ten} ${hesitation} ${unit} ${after.join(" ")}`;
          const written = (number: string) =>
            sentence(`${before.join(" ")} ${number} ${after.join(" ")}`);
          accepts(said, written(String(tenValue + unitValue)));
          rejects(said, written(`${tenValue / 10}0${unitValue}`), "number");
        },
      ),
      fixedSeed,
    );
  });

  test("accepts a dot clock time written with a colon", () => {
    const clock = fc.tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }));
    fc.assert(
      fc.property(words(1, 8), words(1, 8), clock, (before, after, [hour, minute]) => {
        const time = `${hour}.${String(minute).padStart(2, "0")}`;
        accepts(
          `${before.join(" ")} at ${time} ${after.join(" ")}`,
          sentence(`${before.join(" ")} at ${time.replace(".", ":")} ${after.join(" ")}`),
        );
      }),
      fixedSeed,
    );
  });

  test("accepts dropping a number the user took back with no wait", () => {
    const numbers = fc.tuple(fc.nat(999), fc.nat(999)).filter(([old, meant]) => old !== meant);
    fc.assert(
      fc.property(words(1, 8), words(1, 8), numbers, (before, after, [old, meant]) => {
        const said = `${before.join(" ")} ${old} no wait ${meant} ${after.join(" ")}`;
        accepts(said, sentence(`${before.join(" ")} ${meant} ${after.join(" ")}`));
        rejects(said, sentence(`${before.join(" ")} ${old} ${after.join(" ")}`));
      }),
      fixedSeed,
    );
  });

  test("rejects a cleanup that drops or adds a negation", () => {
    const negated = fc.tuple(words(3, 10), words(3, 10));
    fc.assert(
      fc.property(negated, ([before, after]) => {
        const plain = `${before.join(" ")} ${after.join(" ")}`;
        const negation = `${before.join(" ")} not ${after.join(" ")}`;
        rejects(negation, sentence(plain), "negation");
        rejects(plain, sentence(negation), "negation");
      }),
      fixedSeed,
    );
  });
});
