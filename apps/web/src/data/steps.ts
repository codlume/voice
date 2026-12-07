import type { Headline } from "./headline.ts";

export type StepDemo =
  | { readonly kind: "keys"; readonly keys: readonly string[] }
  | { readonly kind: "listen"; readonly state: string }
  | { readonly kind: "insert"; readonly state: string; readonly text: string };

export type Step = { readonly title: string; readonly body: string; readonly demo: StepDemo };

export const steps = {
  eyebrow: "How it works",
  title: [{ text: "Hold, speak, " }, { text: "let go.", italic: true }] satisfies Headline,
  items: [
    {
      title: "Hold the shortcut",
      body: "Fn by default, or Right Option or Right Command. Prefer not to hold? Add a key that starts and stops dictation with a tap.",
      demo: { kind: "keys", keys: ["fn", "right ⌥", "right ⌘"] },
    },
    {
      title: "Say what you mean",
      body: "The Flow Bar shows Voice is listening. Speech recognition runs on your Mac, and your audio stays in memory.",
      demo: { kind: "listen", state: "Listening" },
    },
    {
      title: "Let go, and it lands",
      body: "Voice types into the app you were using through macOS Accessibility. If it has to paste, it puts your clipboard back afterwards.",
      demo: { kind: "insert", state: "Inserted", text: "Sounds good, see you at ten." },
    },
  ] satisfies readonly Step[],
};
