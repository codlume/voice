import type { Headline } from "./headline.ts";

export type SpokenWord = { readonly text: string; readonly filler?: true };

export const hero = {
  pageTitle: "Voice: dictation for your Mac",
  eyebrow: "Dictation for Mac",
  title: [{ text: "Speak, " }, { text: "and it types.", italic: true }] satisfies Headline,
  lede: "Hold a shortcut, speak, and let go. Voice transcribes on your Mac and types the text into the app you were using.",
  demo: {
    label:
      "Illustration: while you hold fn, Voice listens to “um, I think we should uh move the review to Friday” and types “I think we should move the review to Friday.” into a message.",
    key: "fn",
    keyHint: "held",
    listening: "Listening",
    spoken: [
      { text: "um,", filler: true },
      { text: "I think we should" },
      { text: "uh", filler: true },
      { text: "move the review to Friday" },
      { text: "so", filler: true },
    ] satisfies readonly SpokenWord[],
    app: "New message",
    to: "To: Ana",
    typed: "I think we should move the review to Friday.",
    inserted: "Inserted",
  },
};
