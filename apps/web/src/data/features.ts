import type { Headline } from "./headline.ts";

export type FeatureDemo =
  | {
      readonly kind: "transform";
      readonly before: string;
      readonly after: string;
      readonly transforms: readonly { readonly name: string; readonly keys: string }[];
    }
  | {
      readonly kind: "style";
      readonly tones: readonly string[];
      readonly categories: readonly { readonly name: string; readonly tone: string }[];
    }
  | {
      readonly kind: "snippet";
      readonly said: string;
      readonly typed: readonly string[];
    }
  | {
      readonly kind: "dictionary";
      readonly entries: readonly { readonly heard: string; readonly written: string }[];
    }
  | {
      readonly kind: "insights";
      readonly stats: readonly { readonly label: string; readonly value: string }[];
      readonly bars: readonly number[];
    }
  | {
      readonly kind: "meeting";
      readonly title: string;
      readonly lines: readonly { readonly speaker: "You" | "Others"; readonly text: string }[];
      readonly actions: readonly string[];
    };

export type Feature = {
  readonly id: string;
  readonly name: string;
  readonly title: Headline;
  readonly body: string;
  readonly badge?: "Beta";
  readonly demo: FeatureDemo;
};

export const features = {
  eyebrow: "Features",
  title: [{ text: "Built around " }, { text: "how you write.", italic: true }] satisfies Headline,
  items: [
    {
      id: "transforms",
      name: "Transforms",
      title: [{ text: "Rewrite any text " }, { text: "in place.", italic: true }],
      body: "Select text in any app and press a shortcut. Polish tidies it up and Prompt Engineer turns a rough idea into a clear prompt, or write your own with a name and an instruction. Runs on your Mac with a Gemma model.",
      demo: {
        kind: "transform",
        before: "hey can u send me the notes from yesterday, i lost them",
        after: "Hi, could you send me the notes from yesterday? I lost them.",
        transforms: [
          { name: "Polish", keys: "⌥1" },
          { name: "Prompt Engineer", keys: "⌥2" },
        ],
      },
    },
    {
      id: "style",
      name: "Style",
      title: [{ text: "Sound like you, " }, { text: "everywhere.", italic: true }],
      body: "Choose Formal, Casual or Very casual for personal messages, work messages, email and everything else. Voice picks the category from the app you are in, and the website in a browser, on your Mac.",
      demo: {
        kind: "style",
        tones: ["Formal", "Casual", "Very casual"],
        categories: [
          { name: "Personal messages", tone: "Very casual" },
          { name: "Work messages", tone: "Casual" },
          { name: "Email", tone: "Formal" },
          { name: "Other", tone: "Casual" },
        ],
      },
    },
    {
      id: "snippets",
      name: "Snippets",
      title: [{ text: "Say a phrase, " }, { text: "get the whole thing.", italic: true }],
      body: "Save text you type often behind a trigger phrase. Say “my address” and Voice types the saved text, with bold, italics, lists and links intact.",
      demo: {
        kind: "snippet",
        said: "my address",
        typed: ["Ana Kowalska", "12 Orchard Lane", "Springfield"],
      },
    },
    {
      id: "dictionary",
      name: "Dictionary",
      title: [{ text: "Names and terms, " }, { text: "spelled right.", italic: true }],
      body: "Teach Voice how to spell the names, acronyms and jargon you use. Or replace a spoken phrase with something else entirely.",
      demo: {
        kind: "dictionary",
        entries: [
          { heard: "cube control", written: "kubectl" },
          { heard: "Anya", written: "Ania" },
          { heard: "see eye", written: "CI" },
        ],
      },
    },
    {
      id: "insights",
      name: "History and Insights",
      title: [{ text: "Nothing gets " }, { text: "lost.", italic: true }],
      body: "Search your recent dictations on Home and copy one that did not land. History lives in memory unless you choose to keep it. Insights shows your pace against typing, your streaks and where you dictate, as numbers only, never your words.",
      demo: {
        kind: "insights",
        stats: [
          { label: "Pace", value: "128 WPM" },
          { label: "This week", value: "6,420 words" },
          { label: "Streak", value: "9 days" },
        ],
        bars: [38, 64, 52, 80, 46, 92, 70],
      },
    },
    {
      id: "meetings",
      name: "Meetings",
      badge: "Beta",
      title: [{ text: "Meeting notes " }, { text: "that stay put.", italic: true }],
      body: "Start a meeting with ⌥M, the button or the menu bar. Voice records your microphone and, with permission, the sound your Mac plays, then transcribes and summarizes it on your Mac, with You and Others labels. Copy it as Markdown or export a .md file. Always ask before you record other people.",
      demo: {
        kind: "meeting",
        title: "Weekly sync",
        lines: [
          { speaker: "You", text: "Can we move the review to Friday?" },
          { speaker: "Others", text: "Friday works. I’ll update the invite." },
          { speaker: "You", text: "Great, I’ll send the deck tonight." },
        ],
        actions: ["Copy as Markdown", "Export .md"],
      },
    },
  ] satisfies readonly Feature[],
};
