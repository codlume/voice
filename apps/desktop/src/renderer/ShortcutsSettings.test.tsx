// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test } from "vite-plus/test";

import { DEFAULT_SETTINGS, type Hotkey } from "../shared/api.ts";
import { ShortcutsSettings } from "./ShortcutsSettings.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const POLISH_PRO_OPTION = { 0: "ą", 8: "ć", 14: "ę", 37: "ł" };

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.replaceChildren();
});

function render(hotkey: Hotkey) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root?.render(
      <ShortcutsSettings
        settings={{ ...DEFAULT_SETTINGS, hotkey }}
        transformModel={{ state: "installed" }}
        optionCharacters={POLISH_PRO_OPTION}
        onOpenTransforms={() => {}}
      />,
    ),
  );
  return host.textContent ?? "";
}

test("Right Option as the hold key names the characters it cuts off", () => {
  expect(render("rightOption")).toContain(
    "Right Option with a letter types characters like ą, ć and ę on your keyboard layout. Each one starts and cancels dictation.",
  );
});

test("other hold keys say nothing about Right Option", () => {
  expect(render("fn")).not.toContain("Right Option with a letter");
});
