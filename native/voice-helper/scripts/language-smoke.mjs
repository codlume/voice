import { ensureFixtures } from "../../../scripts/fixtures.mjs";
import { assert, dictateFixture, prepareAsr, withHelper } from "./helper.mjs";

ensureFixtures();

const cyrillic = /\p{Script=Cyrillic}/u;
/**
 * @type {{
 *   language: import("../../../apps/desktop/src/shared/dictation-language.ts").DictationLanguage,
 *   fixture: string,
 *   letters: RegExp,
 *   present: boolean,
 * }[]}
 */
const cases = [
  { language: "en", fixture: "language-trigger.wav", letters: cyrillic, present: false },
  { language: "auto", fixture: "language-trigger.wav", letters: cyrillic, present: true },
  { language: "ru", fixture: "language-trigger.wav", letters: cyrillic, present: true },
  { language: "en", fixture: "language-trigger.wav", letters: cyrillic, present: false },
  { language: "pl", fixture: "short-pl.wav", letters: /[ąćęłńóśźż]/iu, present: true },
  { language: "de", fixture: "short-de.wav", letters: /[äöüß]/iu, present: true },
  { language: "es", fixture: "short-es.wav", letters: /[ñáéíóú¿]/iu, present: true },
];

await withHelper({}, async (helper) => {
  await prepareAsr(helper);
  const results = [];
  for (const { language, fixture, letters, present } of cases) {
    const { transcript } = await dictateFixture(
      helper,
      fixture,
      `language-${results.length}`,
      language,
    );
    const text = transcript.text;
    assert(text.trim().length > 0, `${language} returned an empty transcript`);
    assert(
      letters.test(text) === present,
      `${language} produced unexpected letters for ${fixture}: ${JSON.stringify(text)}`,
    );
    results.push({ language, fixture, text, asrMs: transcript.asrMs });
  }
  console.log(JSON.stringify(results));
});
