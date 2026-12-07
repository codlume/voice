import type { Headline } from "./headline.ts";
import { RELEASES_URL, type Release, formatSize } from "../release.ts";

export type DownloadLink = { readonly href: string; readonly meta: string };

export const download = {
  label: "Download for Mac",
  note: "Free. Requires a Google sign-in.",
  closing: {
    listening: "Listening",
    title: [{ text: "Hold fn, " }, { text: "and just talk.", italic: true }] satisfies Headline,
    body: "Voice is free on Macs with Apple Silicon. Install it, sign in with Google, allow the microphone and Accessibility, and start dictating.",
  },
};

export function downloadLink(release: Release | null): DownloadLink {
  return release
    ? {
        href: release.dmgUrl,
        meta: `Version ${release.version} · Apple Silicon · ${formatSize(release.size)}`,
      }
    : { href: RELEASES_URL, meta: "For macOS on Apple Silicon" };
}
