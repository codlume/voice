import type { Hotkey, OptionCharacters } from "../shared/api.ts";
import { t, type PlainMessageKey } from "../shared/i18n/catalog.ts";
import { codeForKeycode, keycodeForCode, typesCharacter, usLabel } from "../shared/keycodes.ts";
import {
  MODIFIERS,
  parseShortcut,
  sameShortcut,
  type Modifier,
  type Shortcut,
  type ShortcutHolder,
} from "../shared/transforms.ts";

export type KeyboardLayout = ReadonlyMap<string, string>;

export type KeyPress = Pick<KeyboardEvent, "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">;

type Capture =
  | { kind: "pass" }
  | { kind: "cancel" }
  | { kind: "clear" }
  | { kind: "pending"; modifiers: readonly Modifier[] }
  | { kind: "refused"; message: string }
  | { kind: "recorded"; shortcut: Shortcut };

const GLYPHS: Record<Modifier, string> = { control: "⌃", option: "⌥", shift: "⇧", command: "⌘" };

const RESERVED_WITH_COMMAND = new Set(["c", "v", "x", "z", "a", "q", "w"]);
const TAB = keycodeForCode("Tab");
const SPACE = keycodeForCode("Space");

const MODIFIER_CODES = new Set([
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "CapsLock",
  "Fn",
]);

export const heldModifiers = (press: Omit<KeyPress, "code">): Modifier[] =>
  MODIFIERS.filter(
    (modifier) =>
      ({
        control: press.ctrlKey,
        option: press.altKey,
        shift: press.shiftKey,
        command: press.metaKey,
      })[modifier],
  );

export function keyLabel(keycode: number, layout: KeyboardLayout | null, locale?: string): string {
  const code = codeForKeycode(keycode);
  const typed = code === null ? undefined : layout?.get(code);
  if (typed !== undefined && typed.trim().length === 1) return typed.toUpperCase();
  if (keycode === SPACE) return t(locale, "shortcuts.keySpace");
  return usLabel(keycode) ?? t(locale, "shortcuts.keyNumbered", { keycode: String(keycode) });
}

export const modifierKeys = (modifiers: readonly Modifier[]): string[] =>
  modifiers.map((modifier) => GLYPHS[modifier]);

export const shortcutKeys = (
  shortcut: Shortcut,
  layout: KeyboardLayout | null,
  locale?: string,
): string[] => [...modifierKeys(shortcut.modifiers), keyLabel(shortcut.keycode, layout, locale)];

export const shortcutLabel = (
  shortcut: Shortcut,
  layout: KeyboardLayout | null,
  locale?: string,
): string => shortcutKeys(shortcut, layout, locale).join("");

function isReserved({ keycode, modifiers }: Shortcut, layout: KeyboardLayout | null): boolean {
  if (!modifiers.includes("command")) return false;
  if (modifiers.includes("control") || modifiers.includes("option")) return false;
  if (keycode === TAB) return true;
  const code = codeForKeycode(keycode);
  const typed = (code !== null && layout?.get(code)) || "";
  // Either reading counts: the layout says what Command+key does in most apps, but some apps
  // match Command shortcuts by US position.
  return [typed, usLabel(keycode) ?? ""].some((character) =>
    RESERVED_WITH_COMMAND.has(character.toLowerCase()),
  );
}

export const meetingShortcutHolder = (
  shortcut: Shortcut | null,
  locale?: string,
): ShortcutHolder => ({
  name: t(locale, "shortcuts.meetingShortcutTitle"),
  shortcut,
});

/** Whether a key press is `shortcut`, matched by key position like the helper's tap. */
export function pressMatches(shortcut: Shortcut, press: KeyPress): boolean {
  const keycode = keycodeForCode(press.code);
  return keycode !== null && sameShortcut({ keycode, modifiers: heldModifiers(press) }, shortcut);
}

export function capture(
  press: KeyPress,
  {
    others,
    layout,
    locale,
  }: {
    others: readonly ShortcutHolder[];
    layout: KeyboardLayout | null;
    locale?: string | undefined;
  },
): Capture {
  if (press.code === "Tab" && !press.ctrlKey && !press.altKey && !press.metaKey) {
    return { kind: "pass" };
  }
  if (press.code === "Escape") return { kind: "cancel" };
  if (press.code === "Backspace" || press.code === "Delete") return { kind: "clear" };
  const modifiers = heldModifiers(press);
  if (MODIFIER_CODES.has(press.code)) return { kind: "pending", modifiers };
  const keycode = keycodeForCode(press.code);
  if (keycode === null) return { kind: "refused", message: t(locale, "shortcuts.keyUnsupported") };
  const shortcut = parseShortcut({ keycode, modifiers });
  if (shortcut === null) {
    return { kind: "refused", message: t(locale, "shortcuts.needsModifier") };
  }
  const label = shortcutLabel(shortcut, layout, locale);
  if (isReserved(shortcut, layout)) {
    return { kind: "refused", message: t(locale, "shortcuts.systemShortcut", { shortcut: label }) };
  }
  const holder = others.find((other) => other.shortcut && sameShortcut(other.shortcut, shortcut));
  if (holder) {
    return {
      kind: "refused",
      message: t(locale, "shortcuts.alreadyUsed", { name: holder.name, shortcut: label }),
    };
  }
  return { kind: "recorded", shortcut };
}

const SIDES: readonly { modifier: Modifier; hotkey: Hotkey; note: PlainMessageKey }[] = [
  { modifier: "option", hotkey: "rightOption", note: "shortcuts.rightOptionDictates" },
  { modifier: "command", hotkey: "rightCommand", note: "shortcuts.rightCommandDictates" },
];

export function shortcutNotes(
  shortcut: Shortcut,
  dictationKeys: readonly Hotkey[],
  optionCharacters: OptionCharacters,
  layout: KeyboardLayout | null,
  locale?: string,
): string[] {
  const { keycode, modifiers } = shortcut;
  const notes = SIDES.filter(
    ({ modifier, hotkey }) => modifiers.includes(modifier) && dictationKeys.includes(hotkey),
  ).map(({ note }) => t(locale, note));
  const takesCharacter =
    typesCharacter(keycode) &&
    modifiers.includes("option") &&
    !modifiers.includes("control") &&
    !modifiers.includes("command");
  if (takesCharacter) {
    const character = modifiers.includes("shift") ? undefined : optionCharacters[keycode];
    notes.push(
      character === undefined
        ? t(locale, "shortcuts.optionReplacesCharacter")
        : t(locale, "shortcuts.optionTypesCharacter", {
            shortcut: shortcutLabel(shortcut, layout, locale),
            character,
          }),
    );
  }
  return notes;
}

const LETTER_KEYCODES = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].flatMap(
  (letter) => keycodeForCode(`Key${letter}`) ?? [],
);

function accentedOwnLetters(optionCharacters: OptionCharacters, layout: KeyboardLayout | null) {
  return LETTER_KEYCODES.flatMap((keycode) => {
    const typed = optionCharacters[keycode];
    const base = keyLabel(keycode, layout).toLowerCase();
    if (typed === undefined) return [];
    const lower = typed.toLowerCase();
    return lower !== base && lower.normalize("NFD")[0] === base ? [{ base, typed }] : [];
  })
    .toSorted((a, b) => a.base.localeCompare(b.base))
    .map(({ typed }) => typed);
}

const joinNaturally = (items: readonly string[], locale: string | undefined): string =>
  items.length < 2
    ? items.join("")
    : t(locale, "shortcuts.listAnd", {
        items: items.slice(0, -1).join(", "),
        last: items.at(-1) ?? "",
      });

export function rightOptionNote(
  optionCharacters: OptionCharacters,
  layout: KeyboardLayout | null,
  locale?: string,
): string {
  const examples = accentedOwnLetters(optionCharacters, layout).slice(0, 3);
  return examples.length === 0
    ? t(locale, "shortcuts.rightOptionNote")
    : t(locale, "shortcuts.rightOptionNoteExamples", {
        examples: joinNaturally(examples, locale),
      });
}
