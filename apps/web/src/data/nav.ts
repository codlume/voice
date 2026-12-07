import { type SectionId, section } from "./sections.ts";

export type NavLink = { readonly label: string; readonly section: SectionId };

export const nav = {
  home: "Voice home",
  menu: "Menu",
  skip: "Skip to content",
  cta: "Download",
  links: [
    { label: "How it works", section: section.howItWorks },
    { label: "Features", section: section.features },
    { label: "Privacy", section: section.privacy },
    { label: "FAQ", section: section.faq },
  ] satisfies readonly NavLink[],
};
