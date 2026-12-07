import { anchor, section } from "./sections.ts";
import { RELEASES_URL } from "../release.ts";

export type FooterLink = { readonly label: string; readonly href: string };

export const footer = {
  wordmark: "Voice",
  tagline: "Dictation for Mac that stays on your Mac.",
  columns: [
    {
      title: "Product",
      links: [
        { label: "How it works", href: anchor(section.howItWorks) },
        { label: "Features", href: anchor(section.features) },
        { label: "Languages", href: anchor(section.languages) },
        { label: "FAQ", href: anchor(section.faq) },
      ],
    },
    {
      title: "Download",
      links: [
        { label: "Download for Mac", href: anchor(section.download) },
        { label: "All releases", href: RELEASES_URL },
      ],
    },
    {
      title: "Legal",
      links: [
        { label: "Privacy", href: "/privacy" },
        { label: "Terms", href: "/terms" },
      ],
    },
  ] satisfies readonly { readonly title: string; readonly links: readonly FooterLink[] }[],
  legal: "This website uses no cookies, no analytics and no third-party scripts.",
};
