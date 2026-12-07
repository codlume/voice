export const section = {
  howItWorks: "how-it-works",
  features: "features",
  privacy: "privacy",
  languages: "languages",
  faq: "faq",
  download: "download",
} as const;

export type SectionId = (typeof section)[keyof typeof section];

export const anchor = (id: SectionId) => `/#${id}`;
