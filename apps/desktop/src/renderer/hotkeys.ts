import type { Hotkey, Settings } from "../shared/api.ts";
import { t, type PlainMessageKey } from "../shared/i18n/catalog.ts";

const hotkeyKeys: Record<Hotkey, { label: PlainMessageKey | "fn"; symbol: string | null }> = {
  fn: { label: "fn", symbol: null },
  rightOption: { label: "shortcuts.rightOption", symbol: "⌥" },
  rightCommand: { label: "shortcuts.rightCommand", symbol: "⌘" },
};

export function hotkeyLabel(hotkey: Hotkey, locale?: string): string {
  const { label } = hotkeyKeys[hotkey];
  return label === "fn" ? label : t(locale, label);
}

export type DictationKeySettings = Pick<Settings, "hotkey" | "toggleHotkey">;

export const dictationKeys = ({ hotkey, toggleHotkey }: DictationKeySettings): Hotkey[] =>
  toggleHotkey === null ? [hotkey] : [hotkey, toggleHotkey];

/** Whether fn dictates, which macOS may also bind to the Globe key's action. */
export const dictatesWithFn = (settings: DictationKeySettings) =>
  dictationKeys(settings).includes("fn");

export function hotkeyKeycap(hotkey: Hotkey, locale?: string): string {
  const { symbol } = hotkeyKeys[hotkey];
  const label = hotkeyLabel(hotkey, locale);
  return symbol === null ? label : `${symbol} ${label}`;
}
