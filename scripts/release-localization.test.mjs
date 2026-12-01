import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const desktop = new URL("../apps/desktop/", import.meta.url);
const config = parse(readFileSync(new URL("electron-builder.yml", desktop), "utf8"));
const polishStrings = fileURLToPath(new URL("build/pl.lproj/InfoPlist.strings", desktop));

function readStrings(path) {
  return JSON.parse(
    execFileSync("plutil", ["-convert", "json", "-o", "-", path], { encoding: "utf8" }),
  );
}

const usageKeys = (keys) => keys.filter((key) => /^NS\w+UsageDescription$/.test(key)).toSorted();

test("every macOS permission prompt has a Polish translation and nothing else", () => {
  const polish = readStrings(polishStrings);
  assert.deepEqual(usageKeys(Object.keys(polish)), usageKeys(Object.keys(config.mac.extendInfo)));
  assert.deepEqual(Object.keys(polish).toSorted(), usageKeys(Object.keys(polish)));
  for (const [key, text] of Object.entries(polish)) {
    assert.ok(text.trim(), `${key} is empty`);
    assert.notEqual(text, config.mac.extendInfo[key], `${key} is not translated`);
  }
});

test("the Polish prompts ship in the app's pl.lproj", () => {
  assert.ok(
    config.mac.extraResources.some(
      ({ from, to }) => from === "build/pl.lproj" && to === "pl.lproj",
    ),
  );
});

test("the app ships only the Electron locales Voice is translated into", () => {
  assert.deepEqual(config.electronLanguages, ["en", "pl"]);
});
