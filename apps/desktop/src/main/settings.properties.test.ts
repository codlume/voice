import fc from "fast-check";
import { describe, expect, test } from "vite-plus/test";

import { DEFAULT_SETTINGS, type Settings } from "../shared/api.ts";
import {
  BUILT_IN_TRANSFORMS,
  MODIFIERS,
  type Shortcut,
  type Transform,
  type TransformId,
} from "../shared/transforms.ts";
import { applyPatch, parseSettings, parseSettingsPatch } from "./settings.ts";

const fixedSeed = { seed: 20261203, numRuns: 1_000 };
const REFUSED = "Could not save these settings.";

const wire = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
const reload = (settings: Settings) => parseSettings(wire(settings));

const shortcutKey = ({ keycode, modifiers }: Shortcut) => `${keycode}:${modifiers.join("+")}`;

const shortcut: fc.Arbitrary<Shortcut> = fc.record({
  keycode: fc.constantFrom(18, 19, 46, 0, 45),
  modifiers: fc.subarray([...MODIFIERS]).filter((mods) => mods.some((mod) => mod !== "shift")),
});

const transformItems: fc.Arbitrary<Transform[]> = fc
  .tuple(
    fc.subarray([...BUILT_IN_TRANSFORMS]),
    fc.uniqueArray(shortcut, { selector: shortcutKey, maxLength: 3 }),
  )
  .map(([builtIns, shortcuts]) => {
    const builtInKeys = new Set(
      builtIns.flatMap((t) => (t.shortcut ? [shortcutKey(t.shortcut)] : [])),
    );
    const customs = shortcuts
      .filter((s) => !builtInKeys.has(shortcutKey(s)))
      .map((s, i) => ({
        id: `custom-${i}` as TransformId,
        name: `Custom ${i}`,
        instruction: "Rewrite it as a haiku.",
        shortcut: s,
      }));
    return builtIns.concat(customs);
  });

const meetingScenario = fc
  .record({ saved: transformItems, patched: fc.option(transformItems, { nil: undefined }) })
  .chain(({ saved, patched }) => {
    const held = (patched ?? saved).flatMap((t) => (t.shortcut ? [t.shortcut] : []));
    const meetingShortcut =
      held.length > 0 ? fc.oneof(fc.constantFrom(...held), shortcut) : shortcut;
    return meetingShortcut.map((meeting) => ({ saved, patched, meeting }));
  });

const PHRASES = ["can", "I can", "Wispr Flow", "sad", "sąd", "e-mail", "email", "C3PO", "new york"];

const spelledAs = (concept: number) =>
  fc
    .record({
      upper: fc.array(fc.boolean(), { minLength: 16, maxLength: 16 }),
      gaps: fc.array(fc.constantFrom(" ", "  ", "\t", " \t "), { minLength: 2, maxLength: 2 }),
      pad: fc.constantFrom("", " ", "\t "),
    })
    .map(({ upper, gaps, pad }) => {
      let at = 0;
      const recased = PHRASES[concept]!.split(" ").map((word) =>
        [...word]
          .map((c) => (upper[at++ % upper.length] ? c.toUpperCase() : c.toLowerCase()))
          .join(""),
      );
      return pad + recased.reduce((text, word, i) => text + gaps[i - 1] + word) + pad;
    });

const dictionaryEntry = fc.nat(PHRASES.length - 1).chain((concept) =>
  fc.record({
    concept: fc.constant(concept),
    phrase: spelledAs(concept),
    replacement: fc.constantFrom(null, "by the way", "Whisper Flow"),
  }),
);

const dictionaryScenario = fc.record({
  loaded: fc.array(dictionaryEntry, { maxLength: 4 }),
  keep: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
  added: fc.array(dictionaryEntry, { maxLength: 3 }),
});

const settingValue = fc.oneof(
  fc.jsonValue({ maxDepth: 2 }),
  shortcut,
  transformItems,
  fc.record({
    enabled: fc.boolean(),
    items: transformItems,
    autoApply: fc.constantFrom("polish", "custom-0", "missing"),
  }),
  fc.array(
    fc.record({
      id: fc.constantFrom("1", "2", "3"),
      phrase: fc.string(),
      replacement: fc.jsonValue(),
    }),
    { maxLength: 4 },
  ),
  fc.record({
    enabled: fc.boolean(),
    styles: fc.dictionary(fc.constantFrom("personal", "work", "email", "other"), fc.string()),
  }),
  fc.constantFrom(
    "fn",
    "rightOption",
    "dark",
    "nightly",
    "on",
    "en",
    true,
    false,
    null,
    0,
    10,
    25,
    1.5,
  ),
);

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);
const rawSettings = fc.oneof(
  fc.jsonValue({ maxDepth: 3 }),
  fc.dictionary(
    fc.constantFrom(...SETTING_KEYS, "muteWhileDictating", "style", "styling"),
    settingValue,
  ),
);
const rawPatch = fc.dictionary(fc.constantFrom(...SETTING_KEYS), settingValue, { maxKeys: 3 });

describe("settings properties", () => {
  test("a meeting shortcut patch is refused exactly when a transform already holds that shortcut", () => {
    const seen = { taken: 0, free: 0 };
    fc.assert(
      fc.property(meetingScenario, ({ saved, patched, meeting }) => {
        const before = applyPatch(
          DEFAULT_SETTINGS,
          parseSettingsPatch(wire({ transforms: { items: saved } })),
        );
        const patch = parseSettingsPatch(
          wire({ meetingShortcut: meeting, ...(patched && { transforms: { items: patched } }) }),
        );
        const items = patched ?? saved;
        if (items.some((t) => t.shortcut && shortcutKey(t.shortcut) === shortcutKey(meeting))) {
          seen.taken++;
          expect(() => applyPatch(before, patch)).toThrow(REFUSED);
          return;
        }
        seen.free++;
        const after = applyPatch(before, patch);
        expect(after.meetingShortcut).toEqual(meeting);
        expect(after.transforms.items).toEqual(items);
        expect(reload(after)).toEqual(after);
      }),
      fixedSeed,
    );
    expect(seen.taken).toBeGreaterThan(100);
    expect(seen.free).toBeGreaterThan(100);
  });

  test("a dictionary save is refused exactly when it adds a copy of a phrase up to case and spacing", () => {
    const seen = new Set<string>();
    fc.assert(
      fc.property(dictionaryScenario, ({ loaded, keep, added }) => {
        const savedEntries = loaded.map((e, i) => ({ ...e, id: `saved-${i}` }));
        const nextEntries = [
          ...savedEntries.filter((_, i) => keep[i]),
          ...added.map((e, i) => ({ ...e, id: `new-${i}` })),
        ];
        const asSaved = (entries: typeof nextEntries) =>
          entries.map(({ id, phrase, replacement }) => ({
            id,
            phrase: phrase.trim(),
            replacement,
          }));
        const before = parseSettings({ dictionary: asSaved(savedEntries) });
        expect(before.dictionary).toEqual(asSaved(savedEntries));

        const copies = (entries: typeof nextEntries, concept: number) =>
          entries.filter((e) => e.concept === concept).length;
        const addsCopy = PHRASES.some(
          (_, concept) => copies(nextEntries, concept) > Math.max(1, copies(savedEntries, concept)),
        );
        const loadedTwins = PHRASES.some((_, concept) => copies(savedEntries, concept) > 1);
        const patch = parseSettingsPatch(wire({ dictionary: asSaved(nextEntries) }));
        if (addsCopy) {
          seen.add(loadedTwins ? "third copy refused" : "refused");
          expect(() => applyPatch(before, patch)).toThrow(REFUSED);
          return;
        }
        seen.add(loadedTwins ? "loaded twins accepted" : "accepted");
        const after = applyPatch(before, patch);
        expect(after.dictionary).toEqual(asSaved(nextEntries));
        expect(reload(after)).toEqual(after);
      }),
      fixedSeed,
    );
    expect([...seen].toSorted()).toEqual([
      "accepted",
      "loaded twins accepted",
      "refused",
      "third copy refused",
    ]);
  });

  test("parseSettings never throws and reloading what it returns changes nothing", () => {
    fc.assert(
      fc.property(rawSettings, (raw) => {
        const settings = parseSettings(raw);
        expect(parseSettings(settings)).toEqual(settings);
        expect(reload(settings)).toEqual(settings);
      }),
      fixedSeed,
    );
  });

  test("every settings save that applyPatch accepts reloads unchanged", () => {
    let accepted = 0;
    fc.assert(
      fc.property(rawSettings, rawPatch, (raw, patch) => {
        let after: Settings;
        try {
          after = applyPatch(parseSettings(raw), parseSettingsPatch(patch));
        } catch {
          return;
        }
        accepted++;
        expect(parseSettings(after)).toEqual(after);
        expect(reload(after)).toEqual(after);
      }),
      fixedSeed,
    );
    expect(accepted).toBeGreaterThan(100);
  });
});
