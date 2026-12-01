import assert from "node:assert/strict";

import { s1MiniLanguage } from "../../../../packages/cleanup/src/language.ts";

// Match a whole word in any script: `\b` treats non-ASCII letters as boundaries.
const word = (pattern) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "iu");

export const dictations = {
  en: {
    fixture: "short.wav",
    anchors: {
      Anna: word("Anna"),
      meeting: word("meeting"),
      "the meeting time": word("3[.:]30|three thirty"),
      Thursday: word("Thursday"),
    },
  },
  pl: {
    fixture: "short-pl.wav",
    anchors: { spotkanie: word("spotkani\\p{L}*"), czwartek: word("czwart\\p{L}*") },
  },
  de: {
    fixture: "short-de.wav",
    anchors: { Treffen: word("Treffen"), Donnerstag: word("Donnerstag") },
  },
  es: {
    fixture: "short-es.wav",
    anchors: { reunión: word("reuni[oó]n"), jueves: word("jueves") },
  },
};

function keepsAnchors(text, { fixture, anchors }, skip) {
  assert.equal(typeof text, "string", `${fixture} transcript is missing`);
  for (const [label, pattern] of Object.entries(anchors))
    if (label !== skip) assert.match(text, pattern, `${fixture} transcript lost ${label}`);
}

function insertedSession(result, previousIds, language, { rewrites } = {}) {
  const dictation = dictations[language];
  assert.equal(result.fixture, dictation.fixture);
  assert.equal(result.end, "audio");
  assert.equal(result.mode, "toggle");
  assert.equal(result.hotkey, "rightOption");
  assert.equal(result.cleanup?.enabled, true, "cleanup must be enabled");
  assert.ok(!result.captureEndedEarly, "capture ended before the fixture finished");
  assert.equal(result.outcome?.kind, "inserted", "session did not report insertion");
  assert.ok(["accessibility", "paste"].includes(result.outcome.method));
  assert.ok(result.latest?.id, "session added no history entry");
  assert.ok(!previousIds.includes(result.latest.id), "history entry predates this session");
  assert.equal(result.latest.status, "inserted", "history did not settle as inserted");
  assert.equal(typeof result.inserted, "string", "target text is missing");
  assert.ok(result.inserted.trim(), "target is empty");
  assert.equal(result.inserted, result.latest.text, "target differs from history text");
  keepsAnchors(result.latest.raw, dictation);
  keepsAnchors(result.latest.text, dictation, rewrites);
}

export const scenarios = {
  "short-dictation": {
    languages: Object.keys(dictations),
    settings: {},
    assert(result, previousIds, _probe, language = "en") {
      insertedSession(result, previousIds, language);
    },
  },
  "cleanup-failure": {
    languages: ["en"],
    settings: {},
    assert(result, previousIds, probe) {
      insertedSession(result, previousIds, "en");
      assert.deepEqual(
        probe,
        { failures: 1, successes: 0 },
        "cleanup rejection was not consumed once",
      );
      assert.equal(result.inserted, result.latest.raw, "cleanup failure lost the raw transcript");
    },
    assertRecovery(result, previousIds, probe) {
      insertedSession(result, previousIds, "en");
      assert.deepEqual(probe, { failures: 1, successes: 1 }, "subsequent cleanup did not succeed");
    },
  },
  "dictionary-word": {
    languages: ["en"],
    settings: {
      dictionary: [{ id: "synthetic-word", phrase: "THURSDAY", replacement: null }],
    },
    assert(result, previousIds) {
      insertedSession(result, previousIds, "en", { rewrites: "Thursday" });
      assert.match(result.inserted, /\bTHURSDAY\b/, "saved dictionary spelling was not inserted");
      assert.match(result.latest.raw, /\bThursday\b/, "raw lost the original spelling");
      assert.doesNotMatch(result.latest.raw, /\bTHURSDAY\b/, "raw contains the dictionary rewrite");
    },
  },
  "snippet-expansion": {
    languages: ["en"],
    settings: {
      snippets: [
        {
          id: "synthetic-snippet",
          trigger: "Thursday",
          expansion: "Friday at noon",
          expansionHtml: null,
          enabled: true,
        },
      ],
    },
    assert(result, previousIds) {
      insertedSession(result, previousIds, "en", { rewrites: "Thursday" });
      assert.ok(
        result.inserted.includes("Friday at noon"),
        "saved snippet expansion was not inserted",
      );
      assert.doesNotMatch(result.inserted, /\bThursday\b/i, "snippet trigger was not replaced");
      assert.doesNotMatch(result.latest.raw, /Friday at noon/i, "raw contains the snippet rewrite");
    },
  },
};

export function scenarioNamed(name, language = "en") {
  assert.ok(
    Object.hasOwn(scenarios, name),
    `choose a scenario: ${Object.keys(scenarios).join(" | ")}`,
  );
  const scenario = scenarios[name];
  assert.ok(
    scenario.languages.includes(language),
    `${name} supports --language=${scenario.languages.join(" | ")}`,
  );
  return scenario;
}

export function scenarioSettings(name, language = "en") {
  return {
    hotkey: "fn",
    toggleHotkey: "rightOption",
    dictationLanguage: language,
    copyToClipboard: false,
    lowerAudioWhileDictating: false,
    cleanup: { enabled: true },
    dictionary: [],
    snippets: [],
    ...scenarioNamed(name, language).settings,
  };
}

export function unreadyModels(models, language) {
  const needed = s1MiniLanguage(language) ? ["asr", "cleanup"] : ["asr"];
  return needed.map((id) => [id, models[id]]).filter(([, model]) => model.state !== "ready");
}

export function scenarioPrerequisites(report) {
  return {
    builds: [
      ...Object.entries(report.dependencies).filter(([, state]) => state !== "installed"),
      ...["app", "helper", "fnpost"]
        .filter((id) => report[id] !== "built")
        .map((id) => [id, report[id]]),
      ...(report.fixtures === "present" ? [] : [["fixtures", report.fixtures]]),
    ],
    models: Object.entries(report.testModels).filter(([, state]) => state !== "cached"),
    permissions: [],
    instance: report.instance === "none" ? [] : [report.instance],
    desktop: report.otherVoiceProcesses,
  };
}
