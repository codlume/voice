# Dictionary

The Dictionary lets a user save words and replacements. A word, such as "Worcestershire" or "Hadryś", fixes how Voice writes it: "worcestershire" becomes "Worcestershire" and "hadryś" becomes "Hadryś", because matching ignores case. Accents count, so "Hadryś" leaves "Hadrys" alone and "sad" leaves "sąd" alone. A decomposed accent in the transcript still matches its composed entry. A replacement, such as "btw → by the way", types the saved text in place of the phrase. Dictionary entries and snippets are applied together in one pass over the transcript, longest phrase first, so neither rewrites the other's saved text. A phrase matches only between word breaks or punctuation on both sides: "U.S." leaves "U.S.A." alone. The last transcript's raw text stays what the speech model heard. With no entries saved, the page shows one example row.

## Sub-features

- `dictionary-add`: `Add new` opens the `Add to dictionary` dialog with a `Replace with other text` switch, off by default, and one `Add a new word` input. Turning the switch on splits the row into `Phrase` → `Replace with`, keeping the typed phrase; turning it off drops the replacement. Clicking the switch's label also toggles it. The inputs have no visible labels or counters, but cap at 100 and 500 characters. A blank `Replace with` saves a word. Enter in any input saves. Editing an entry with a replacement opens with the switch on.
- `dictionary-validate`: saving an empty phrase ("Enter a word or phrase."), a phrase with no letter or digit ("Use at least one letter or number."), or a duplicate keeps the dialog open and shows the problem in `#dictionary-problem`, with a red border on the input that owns it and focus moved there. The inputs stop typing at their limits, so "too long" needs a hand-edited draft. Duplicates ignore case and spacing; phrases that differ in accents or punctuation, such as `sad` and `sąd` or `e-mail` and `email`, are separate entries. A phrase that is a snippet trigger, up to case and spacing, shows "This phrase is already a snippet trigger."
- `dictionary-snippet-guard`: on the Snippets page, a trigger that is already a dictionary phrase shows "This trigger is already in your dictionary."
- `dictionary-edit`: the pencil button on a row opens `Edit dictionary entry`, and `Save changes` replaces that entry in place.
- `dictionary-delete`: the trash button asks "Delete from dictionary?" with "‘<phrase>’ will be deleted permanently." (curly quotes) before it deletes.
- `dictionary-save-failed`: a rejected save keeps the dialog open with the draft and shows "Could not save this entry. Try again."
- `dictionary-dictation`: a dictation that contains a saved phrase inserts the saved spelling or replacement.

## How to get to it (user POV)

- Voice window sidebar: `Dictionary`, after Snippets.
- Keyboard: Cmd-7 in the Voice nav.

## Driving it with voice-verify

`vv scenario dictionary-word` asserts the rewrite in a dictation, not the add dialog; see [Asserted scenarios](../SKILL.md#asserted-scenarios).

Preconditions: baseline. No dictionary entries or snippets are saved. With the switch off, the one input has the placeholder `Add a new word`. With it on, the inputs have the placeholders `Phrase` and `Replace with`, which tell them apart.

- **Open Dictionary.** `vv click Dictionary`, then `vv wait hub 'document.querySelector("main h1")?.textContent === "Dictionary"'`. Then `vv shot dictionary-empty`. The card shows the `Worcestershire` example.
- **Add a word.** `vv click "Add new"`, then `vv type 'css:[role="dialog"][data-open] input[placeholder="Add a new word"]' "Worcestershire"`. `vv click "Add to dictionary"`, then wait for `s.settings.dictionary.some(x => x.phrase === "Worcestershire" && x.replacement === null)`.
- **Add a replacement.** `vv click "Add new"`, then `vv click "Replace with other text"`. Type `btw` into `css:[role="dialog"][data-open] input[placeholder="Phrase"]` and `by the way` into `css:[role="dialog"][data-open] input[placeholder="Replace with"]`, then `vv click "Add to dictionary"`. The row reads `btw → by the way`. Then `vv shot dictionary-filled`.
- **Stored value.** `cat "<userData>/settings.json"` lists both entries under `"dictionary"` with generated `id`s, the word with `"replacement": null`.
- **Duplicate.** Add `WORCESTERSHIRE` with a space before and after it. The dialog stays open and reads "This phrase is already in your dictionary." The stored list does not change. Click `Cancel`.
- **Snippet collision.** Save a `my email` snippet on the Snippets page, then add `My Email` here. The dialog reads "This phrase is already a snippet trigger." On the Snippets page, adding the trigger `BTW` reads "This trigger is already in your dictionary."
- **Effect on dictation.** When `dictate` is available, save the word `THURSDAY` and run `vv dictate short.wav`. `inserted` contains "THURSDAY" and `latest.raw` still contains "Thursday".
- **Edit.** `vv click "Edit btw"`. Select the old replacement first with `vv eval hub 'document.querySelector("[role=dialog][data-open] input[placeholder=\"Replace with\"]").select(), true'`, then type the new one. `vv click "Save changes"`, then wait for it in `s.settings.dictionary`. The `id` stays the same.
- **Delete.** `vv click "Delete btw"`, wait for the confirm text in `[role=alertdialog]`, then `vv click Delete` and wait for the entry to leave `s.settings.dictionary`. With no entries left, the page shows the example row again.

## Gotchas

- The row buttons are named `Edit <phrase>` and `Delete <phrase>`. The dialog's confirm button is `Add to dictionary` or `Save changes`, not `Add new`.
- The editor is `[role=dialog]`, but the delete confirmation is `[role=alertdialog]`.
- Problems show only after a save attempt, then update as you type.
- A phrase in a script written without spaces, such as Chinese or Japanese, matches only when the dictation separates it with spaces or punctuation; `東京` inside `東京都` is left alone.
- A settings file edited by hand can hold a dictionary phrase and a snippet trigger that are the same phrase. The snippet wins during dictation, and the pair never blocks saving anything else.
- A settings file edited by hand can hold two entries with the same phrase. Both load and the later one wins during dictation. They never block other saves, but a save that adds another copy fails with the generic save error.
- While the Voice window sits behind other windows, it reports `document.visibilityState === "hidden"`, so a closed dialog can stay in the DOM with `data-closed` for up to a minute. Wait on `s.settings` for a save, not on the dialog leaving the DOM, and scope selectors to `[role=dialog][data-open]`. `vv front` repaints the window and lets the dialog leave. Snippets behaves the same.
- The renderer preview harness has a `dictionary` scene (`preview.html?hub=dictionary`) with four entries and one snippet. It runs on a fake `window.voice`, so it proves layout and dialog flow, not storage or dictation.
