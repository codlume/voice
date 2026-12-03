import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

import { UI_LANGUAGES } from "../apps/desktop/src/shared/i18n/locale.ts";

const desktop = new URL("../apps/desktop/", import.meta.url);
const config = parse(readFileSync(new URL("electron-builder.yml", desktop), "utf8"));
const translated = UI_LANGUAGES.filter((language) => language !== "en");

function readStrings(path) {
  return JSON.parse(
    execFileSync("plutil", ["-convert", "json", "-o", "-", path], { encoding: "utf8" }),
  );
}

const usageKeys = (keys) => keys.filter((key) => /^NS\w+UsageDescription$/.test(key)).toSorted();

for (const language of translated) {
  test(`every macOS permission prompt has a ${language} translation and nothing else`, () => {
    const strings = readStrings(
      fileURLToPath(new URL(`build/${language}.lproj/InfoPlist.strings`, desktop)),
    );
    assert.deepEqual(
      usageKeys(Object.keys(strings)),
      usageKeys(Object.keys(config.mac.extendInfo)),
    );
    assert.deepEqual(Object.keys(strings).toSorted(), usageKeys(Object.keys(strings)));
    for (const [key, text] of Object.entries(strings)) {
      assert.ok(text.trim(), `${key} is empty`);
      assert.notEqual(text, config.mac.extendInfo[key], `${key} is not translated`);
    }
  });
}

test("each translation ships in the .lproj folders Electron has for its language", () => {
  const shipped = Object.groupBy(config.mac.extraResources, ({ from }) => from);
  const folders = (language) => (shipped[`build/${language}.lproj`] ?? []).map(({ to }) => to);
  assert.deepEqual(
    Object.fromEntries(translated.map((language) => [language, folders(language)])),
    {
      de: ["de.lproj"],
      es: ["es.lproj", "es_419.lproj"],
      fr: ["fr.lproj"],
      it: ["it.lproj"],
      nl: ["nl.lproj"],
      pl: ["pl.lproj"],
      pt: ["pt_BR.lproj", "pt_PT.lproj"],
    },
  );
});

test("the app ships only the Electron locales Voice is translated into", () => {
  assert.deepEqual(config.electronLanguages, [...UI_LANGUAGES]);
});
