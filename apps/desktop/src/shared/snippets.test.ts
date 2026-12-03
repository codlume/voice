import { describe, expect, test } from "vite-plus/test";

import {
  EXPANSION_HTML_MAX_LENGTH,
  EXPANSION_MAX_LENGTH,
  TRIGGER_MAX_LENGTH,
  parseSnippets,
  snippetProblem,
  type Snippet,
} from "./snippets.ts";

const EMAIL = "name@example.com";
const snippet = (id: string, trigger: string, expansion: string): Snippet => ({
  id,
  trigger,
  expansion,
  expansionHtml: null,
  enabled: true,
});
const email = snippet("1", "my email", EMAIL);

describe("snippetProblem", () => {
  test("a valid snippet has no problem beside other triggers", () => {
    expect(snippetProblem(email, [], [])).toBeNull();
    expect(snippetProblem(email, [snippet("2", "my address", "1 Main St")], [])).toBeNull();
  });

  test.each([
    ["", "trigger"],
    ["   ", "trigger"],
    ["?!", "trigger"],
    ["\u0301", "trigger"],
    ["\u0007", "trigger"],
    ["x".repeat(TRIGGER_MAX_LENGTH + 1), "trigger"],
  ] as const)("trigger %j is rejected", (trigger, field) => {
    expect(snippetProblem({ ...email, trigger }, [], [])?.field).toBe(field);
  });

  test.each(["", " \n\t ", "x".repeat(EXPANSION_MAX_LENGTH + 1)])(
    "expansion of length %# is rejected",
    (expansion) => {
      expect(snippetProblem({ ...email, expansion }, [], [])?.field).toBe("expansion");
    },
  );

  test("a trigger another snippet already uses, up to case, spacing, and Unicode form, is rejected", () => {
    const taken = { field: "trigger", message: "This trigger is already used by another snippet." };
    expect(snippetProblem(snippet("2", "MY   Email", "other"), [email], [])).toEqual(taken);
    const cafe = snippet("3", "café", "Café Nero");
    expect(snippetProblem(snippet("4", "CAFÉ", "other"), [cafe], [])).toEqual(taken);
    expect(snippetProblem(snippet("4", "cafe\u0301", "other"), [cafe], [])).toEqual(taken);
  });

  test("a trigger that differs from another only in accents is accepted, as the pass tells them apart", () => {
    const cafe = snippet("3", "café", "Café Nero");
    expect(snippetProblem(snippet("4", "cafe", "other"), [cafe], [])).toBeNull();
  });

  test("a trigger that differs from another only in punctuation is accepted, as the pass tells them apart", () => {
    expect(snippetProblem(snippet("2", "my-email", "other"), [email], [])).toBeNull();
    expect(snippetProblem(snippet("2", "my email!", "other"), [email], [])).toBeNull();
  });

  test("a switched-off snippet still holds its trigger", () => {
    const off = { ...email, enabled: false };
    expect(snippetProblem(snippet("2", "My Email", "other"), [off], [])?.message).toBe(
      "This trigger is already used by another snippet.",
    );
  });

  test("a trigger that is a dictionary phrase is rejected, whatever its case or spacing", () => {
    const dictionary = [{ phrase: "Hadryś  signature" }];
    expect(snippetProblem(snippet("2", "hadryś SIGNATURE", ""), [], dictionary)).toEqual({
      field: "trigger",
      message: "This trigger is already in your dictionary.",
    });
    expect(snippetProblem(snippet("2", "hadrys signature", "x"), [], dictionary)).toBeNull();
  });

  test("a trigger that differs from a dictionary phrase only in punctuation is accepted", () => {
    expect(snippetProblem(snippet("2", "e-mail", "x"), [], [{ phrase: "email" }])).toBeNull();
  });

  test("formatting far beyond what the text needs is rejected", () => {
    const expansionHtml = `<p>${"<strong></strong>".repeat(EXPANSION_HTML_MAX_LENGTH / 17 + 1)}</p>`;
    expect(snippetProblem({ ...email, expansionHtml }, [], [])?.field).toBe("expansion");
    expect(
      snippetProblem({ ...email, expansionHtml: "<p><strong>x</strong></p>" }, [], []),
    ).toBeNull();
  });

  test("a message never repeats the expansion", () => {
    const secret = "s3cret-token ".repeat(400);
    expect(snippetProblem({ ...email, expansion: secret }, [], [])?.message).not.toContain(
      "s3cret",
    );
  });
});

describe("parseSnippets", () => {
  test("anything but an array reads as no snippets", () => {
    for (const raw of [undefined, null, "my email", { 0: email }]) {
      expect(parseSnippets(raw)).toEqual([]);
    }
  });

  test("valid records survive beside broken ones, with triggers trimmed and expansions verbatim", () => {
    const raw = [
      { id: "1", trigger: "  my email ", expansion: " name@example.com\n" },
      null,
      { id: "2", trigger: 5, expansion: "x" },
      { id: "3", trigger: "", expansion: "x" },
      { id: "4", trigger: "blank", expansion: "   " },
      { id: "1", trigger: "address", expansion: "duplicate id" },
      { id: "6", trigger: "address", expansion: "1 Main St" },
    ];
    expect(parseSnippets(raw)).toEqual([
      {
        id: "1",
        trigger: "my email",
        expansion: " name@example.com\n",
        expansionHtml: null,
        enabled: true,
      },
      { id: "6", trigger: "address", expansion: "1 Main St", expansionHtml: null, enabled: true },
    ]);
  });

  test("a repeated id keeps the first snippet", () => {
    const raw = [
      { id: "1", trigger: "my email", expansion: EMAIL },
      { id: "1", trigger: "address", expansion: "1 Main St" },
    ];
    expect(parseSnippets(raw)).toEqual([email]);
  });

  test("an id held only by a dropped snippet stays free for a later valid one", () => {
    const raw = [
      { id: "1", trigger: "address", expansion: "   " },
      { id: "1", trigger: "my email", expansion: EMAIL },
    ];
    expect(parseSnippets(raw)).toEqual([email]);
  });

  test("ids that name object members, or differ only in case, are ordinary distinct ids", () => {
    const distinct = ["__proto__", "constructor", "toString", "a", "A"];
    const raw = distinct.map((id, i) => ({ id, trigger: `trigger ${i}`, expansion: "x" }));
    expect(parseSnippets(raw).map((s) => s.id)).toEqual(distinct);
  });

  test("a long list keeps every snippet in order", () => {
    const raw = Array.from({ length: 5000 }, (_, i) => snippet(`id-${i}`, `trigger ${i}`, "x"));
    expect(parseSnippets(raw)).toEqual(raw);
  });

  test("two saved triggers the page would refuse as one both load", () => {
    const raw = [
      { id: "1", trigger: "café", expansion: "Café Nero" },
      { id: "2", trigger: "cafe", expansion: "coffee" },
      { id: "3", trigger: "My Email.", expansion: "a@example.com" },
      { id: "4", trigger: "my email", expansion: "b@example.com" },
    ];
    expect(parseSnippets(raw).map(({ id }) => id)).toEqual(["1", "2", "3", "4"]);
  });

  test("a snippet saved before the switch reads as on, and a switched-off one stays off", () => {
    const raw = [
      { id: "1", trigger: "my email", expansion: EMAIL },
      { id: "2", trigger: "address", expansion: "1 Main St", enabled: false },
      { id: "3", trigger: "phone", expansion: "555", enabled: "no" },
    ];
    expect(parseSnippets(raw).map((s) => s.enabled)).toEqual([true, false, true]);
  });

  test("formatting is kept, and a snippet without it or from before it reads as plain", () => {
    const html = "<p>Thanks,<br><strong>Ada</strong></p>";
    const raw = [
      { id: "1", trigger: "sign off", expansion: "Thanks,\nAda", expansionHtml: html },
      { id: "2", trigger: "my email", expansion: EMAIL },
      { id: "3", trigger: "phone", expansion: "555", expansionHtml: "" },
      { id: "4", trigger: "fax", expansion: "556", expansionHtml: 7 },
    ];
    expect(parseSnippets(raw).map((s) => s.expansionHtml)).toEqual([html, null, null, null]);
  });

  test("formatting with markup the editor never writes reads as plain, keeping the text", () => {
    const raw = [
      { id: "1", trigger: "a", expansion: "x", expansionHtml: '<p><img src="x" onerror="y"></p>' },
      {
        id: "2",
        trigger: "b",
        expansion: "x",
        expansionHtml: '<a href="javascript:alert(1)">x</a>',
      },
      { id: "3", trigger: "c", expansion: "x", expansionHtml: '<p style="color:red">x</p>' },
      {
        id: "4",
        trigger: "d",
        expansion: "x",
        expansionHtml: '<a href="https://a.b/?q=1&amp;r=2">x</a>',
      },
    ];
    expect(parseSnippets(raw).map((s) => [s.expansion, s.expansionHtml])).toEqual([
      ["x", null],
      ["x", null],
      ["x", null],
      ["x", '<a href="https://a.b/?q=1&amp;r=2">x</a>'],
    ]);
  });

  test("formatting past the size limit reads as plain, keeping the snippet", () => {
    const expansionHtml = `<p>${"<strong>x</strong>".repeat(EXPANSION_HTML_MAX_LENGTH / 18 + 1)}</p>`;
    const [loaded] = parseSnippets([{ id: "1", trigger: "a", expansion: "x", expansionHtml }]);
    expect(loaded).toEqual({
      id: "1",
      trigger: "a",
      expansion: "x",
      expansionHtml: null,
      enabled: true,
    });
  });
});
