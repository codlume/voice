import type { Headline } from "./headline.ts";

export type Question = { readonly question: string; readonly answer: string };

export const faq = {
  eyebrow: "FAQ",
  title: [{ text: "Good " }, { text: "questions.", italic: true }] satisfies Headline,
  items: [
    {
      question: "Is Voice free?",
      answer:
        "Yes. Voice is free to download and use. Before you dictate, you sign in with Google to create a free Voice account.",
    },
    {
      question: "Which Macs does it run on?",
      answer: "Voice runs on macOS on Macs with Apple Silicon.",
    },
    {
      question: "Does my audio leave my Mac?",
      answer:
        "No. Speech recognition and cleanup run on your Mac. Dictation audio is held in memory only, never written to disk and never sent anywhere.",
    },
    {
      question: "Which apps does it work in?",
      answer:
        "The apps where you already type: email, chat, documents, code editors, terminals and browsers. Voice types through macOS Accessibility. When it has to paste instead, it restores your previous clipboard afterwards.",
    },
    {
      question: "What if the text does not land?",
      answer:
        "The Flow Bar tells you why and copies the text to your clipboard. Your recent dictations are also on Home, ready to copy again.",
    },
    {
      question: "Can I change the shortcut?",
      answer:
        "Yes. Hold Fn, Right Option or Right Command, and optionally add a key that starts and stops dictation with a tap.",
    },
    {
      question: "Which permissions does Voice ask for?",
      answer:
        "Microphone, to hear you while you dictate. Accessibility, to detect its shortcuts and type the text. System Audio Recording only if you use Meetings and want to record the sound your Mac plays.",
    },
    {
      question: "Does it work offline?",
      answer:
        "Yes, once you have signed in and the models are downloaded. Recognition, cleanup and Transforms all run on your Mac.",
    },
  ] satisfies readonly Question[],
};
