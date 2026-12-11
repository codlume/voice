import { describe, expect, test } from "vite-plus/test";

import { givenForms, instrumental, vocative } from "./speaker-names-pl.ts";

describe("Polish name forms", () => {
  test.each([
    ["Tomek", "Tomku"],
    ["Kasia", "Kasiu"],
    ["Gosia", "Gosiu"],
    ["Marta", "Marto"],
    ["Kuba", "Kubo"],
    ["Julia", "Julio"],
    ["Alicja", "Alicjo"],
    ["Maja", "Maju"],
    ["Ola", "Olu"],
    ["Kamila", "Kamilo"],
    ["Piotr", "Piotrze"],
    ["Aleksander", "Aleksandrze"],
    ["Tomasz", "Tomaszu"],
    ["Wojciech", "Wojciechu"],
    ["Michał", "Michale"],
    ["Paweł", "Pawle"],
    ["Robert", "Robercie"],
    ["Konrad", "Konradzie"],
    ["Jan", "Janie"],
    ["Jakub", "Jakubie"],
    ["Bartłomiej", "Bartłomieju"],
    ["Krzysiek", "Krzyśku"],
    ["Maciek", "Maćku"],
    ["Jaś", "Jasiu"],
    ["Józio", "Józiu"],
    ["Antoni", "Antoni"],
  ])("%s is called %s", (name, called) => {
    expect(vocative(name)).toBe(called);
  });

  test.each([
    ["Tomasz", "Tomaszem"],
    ["Tomek", "Tomkiem"],
    ["Maciek", "Maćkiem"],
    ["Krzysiek", "Krzyśkiem"],
    ["Patryk", "Patrykiem"],
    ["Paweł", "Pawłem"],
    ["Kacper", "Kacprem"],
    ["Staś", "Stasiem"],
    ["Jerzy", "Jerzym"],
    ["Antoni", "Antonim"],
    ["Kuba", "Kuba"],
  ])("I am %s, said as jestem %s", (name, said) => {
    expect(instrumental(name)).toBe(said);
  });

  test("a full name reaches its diminutives and how each is called, without diacritics", () => {
    expect(givenForms("Małgorzata")).toEqual(
      expect.arrayContaining(["malgorzata", "malgorzato", "gosia", "gosiu", "malgosiu", "gosko"]),
    );
    expect(givenForms("Kuba")).toEqual(
      expect.arrayContaining(["jakub", "jakubie", "kuba", "kubo"]),
    );
  });

  test("forms are generated forward, so a foreign name is only itself", () => {
    expect(givenForms("Mark")).toEqual(["mark"]);
    expect(givenForms("Marek")).toContain("marku");
  });
});
