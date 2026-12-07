import { describe, expect, it } from "vite-plus/test";

import { faq } from "./faq.ts";
import { footer } from "./footer.ts";
import { languages } from "./languages.ts";
import { nav } from "./nav.ts";
import { anchor, section } from "./sections.ts";

const sectionIds: readonly string[] = Object.values(section);

describe("site content", () => {
  it("links in-page only to sections the home page has", () => {
    const hrefs = [
      ...nav.links.map((link) => anchor(link.section)),
      ...footer.columns.flatMap((column) => column.links.map((link) => link.href)),
    ];
    const targets = hrefs.filter((href) => href.startsWith("/#")).map((href) => href.slice(2));

    expect(targets.length).toBeGreaterThan(0);
    expect(targets.filter((id) => !sectionIds.includes(id))).toEqual([]);
  });

  it("asks each FAQ question once", () => {
    const questions = faq.items.map((item) => item.question);

    expect(new Set(questions).size).toBe(questions.length);
  });

  it("lists each dictation language once, so the count in the title is honest", () => {
    expect(new Set(languages.dictation).size).toBe(languages.dictation.length);
  });
});
