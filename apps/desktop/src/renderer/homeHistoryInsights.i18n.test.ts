import { readFileSync } from "node:fs";
import * as NodePath from "node:path";
import { parseAst } from "vite";
import { describe, expect, test } from "vite-plus/test";

const textAttributes = new Set([
  "aria-label",
  "aria-description",
  "title",
  "placeholder",
  "alt",
  "label",
  "description",
  "info",
]);

type Node = { type: string; start: number } & Record<string, unknown>;
const isNode = (value: unknown): value is Node =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { type?: unknown }).type === "string";

function rawText(fileName: string, source: string): string[] {
  const found: string[] = [];
  const visit = (node: Node): void => {
    let text: string | undefined;
    if (node.type === "JSXText") text = String(node.value).trim();
    if (
      node.type === "JSXAttribute" &&
      isNode(node.name) &&
      textAttributes.has(String(node.name.name))
    ) {
      const value =
        isNode(node.value) && node.value.type === "JSXExpressionContainer"
          ? node.value.expression
          : node.value;
      if (isNode(value) && value.type === "Literal" && typeof value.value === "string")
        text = value.value;
      if (isNode(value) && value.type === "TemplateLiteral") {
        text = (value.quasis as { value: { cooked: string } }[])
          .map((quasi) => quasi.value.cooked)
          .join("{}");
      }
    }
    if (text && /\p{L}/u.test(text))
      found.push(`${fileName}:${source.slice(0, node.start).split("\n").length} ${text}`);
    for (const child of Object.values(node).flat()) if (isNode(child)) visit(child);
  };
  visit(parseAst(source, { lang: "tsx" }) as unknown as Node);
  return found;
}

describe("Home, History, and Insights text", () => {
  test("the collector finds raw text and skips catalog lookups and non-text props", () => {
    const source = `
      const view = (
        <div>
          <p>Hello</p>
          <button aria-label="Close" variant="secondary" title={\`\${count} words\`} />
          <p>{t(locale, "x")}</p>
          <Stat help="insights.pace" label={t(locale, "insights.pace")} />
        </div>
      );
    `;
    expect(rawText("Inline.tsx", source)).toEqual([
      "Inline.tsx:4 Hello",
      "Inline.tsx:5 Close",
      "Inline.tsx:5 {} words",
    ]);
  });

  test.each(["Home.tsx", "HomeStats.tsx", "History.tsx", "Insights.tsx"])(
    "%s comes from the catalog",
    (name) => {
      expect(rawText(name, readFileSync(NodePath.join(import.meta.dirname, name), "utf8"))).toEqual(
        [],
      );
    },
  );
});
