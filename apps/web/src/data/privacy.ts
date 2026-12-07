import type { Headline } from "./headline.ts";

export const privacy = {
  eyebrow: "Privacy",
  title: [{ text: "Your words stay " }, { text: "on your Mac.", italic: true }] satisfies Headline,
  body: "Voice recognizes and cleans up your speech on your Mac. Nothing you say is sent anywhere.",
  points: [
    {
      title: "Recognized locally",
      body: "Speech recognition runs on your Mac with the Parakeet model, downloaded once.",
    },
    {
      title: "Audio is never saved",
      body: "Dictation audio stays in memory. It is never written to disk or sent.",
    },
    {
      title: "Google sign-in only",
      body: "You sign in with Google to use Voice. Your account never receives your audio or words.",
    },
    {
      title: "Diagnostics are opt-in",
      body: "Off by default. Reports never include your words, audio, clipboard or the app you dictate into.",
    },
  ],
  link: { label: "Read the privacy policy", href: "/privacy" },
};
