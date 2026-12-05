import { readdirSync, readFileSync } from "node:fs";

import { parseSync } from "vite-plus";
import { describe, expect, test } from "vite-plus/test";

type Finding = { file: string; line: number; text: string };
type Node = { type: string; start: number; [key: string]: unknown };

const LETTER = /\p{L}/u;
const TEXT_ATTRIBUTE =
  /^(?:aria-(?:label|description|roledescription|valuetext|placeholder)|title|placeholder|alt|label|description|detail|info|text|tooltip|message|heading|\w+Label)$/;
const TEXT_PROPERTY = /^(?:text|title|subtitle|label|failure|message)$/;
const CATALOG_KEY = /^[a-z][\w.]*$/;

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && typeof (value as Node).type === "string";

const keyName = (key: unknown) =>
  isNode(key) ? ((key.name as string | undefined) ?? (key.value as string | undefined)) : undefined;

function rawText(source: string, file: string): Finding[] {
  const found: Finding[] = [];
  const report = (node: Node, text: string) =>
    found.push({ file, line: source.slice(0, node.start).split("\n").length, text: text.trim() });
  const visit = (value: unknown, shown: boolean): void => {
    if (Array.isArray(value)) return value.forEach((item) => visit(item, shown));
    if (!isNode(value)) return;
    switch (value.type) {
      case "JSXText":
        if (LETTER.test(value.value as string)) report(value, value.value as string);
        return;
      case "JSXAttribute": {
        const name = value.name as Node;
        return visit(
          value.value,
          name.type === "JSXIdentifier" && TEXT_ATTRIBUTE.test(name.name as string),
        );
      }
      case "JSXElement":
      case "JSXFragment":
        visit(value.openingElement, false);
        return visit(value.children, true);
      case "JSXExpressionContainer":
        return visit(value.expression, shown);
      case "Property": {
        const item = value.value as Node;
        const key = item.type === "Literal" && CATALOG_KEY.test(String(item.value));
        visit(value.key, false);
        return visit(item, !key && TEXT_PROPERTY.test(keyName(value.key) ?? ""));
      }
      case "Literal":
        if (shown && typeof value.value === "string" && LETTER.test(value.value)) {
          report(value, value.value);
        }
        return;
      case "TemplateLiteral": {
        const quasis = value.quasis as { value: { cooked: string } }[];
        if (shown && quasis.some((quasi) => LETTER.test(quasi.value.cooked))) {
          report(value, quasis.map((quasi) => quasi.value.cooked).join("…"));
        }
        return visit(value.expressions, false);
      }
      case "ConditionalExpression":
        visit(value.test, false);
        return visit([value.consequent, value.alternate], shown);
      case "LogicalExpression":
      case "ParenthesizedExpression":
      case "TSAsExpression":
      case "TSSatisfiesExpression":
        for (const [key, child] of Object.entries(value)) if (key !== "type") visit(child, shown);
        return;
      default:
        for (const child of Object.values(value)) visit(child, false);
    }
  };
  const { program, errors } = parseSync(file, source);
  if (errors.length > 0) throw new Error(`${file} does not parse`);
  visit(program, false);
  return found;
}

const exemptFiles: Record<string, string> = {
  "preview.tsx": "dev-only preview page, not a build input",
  "previewPrimitives.tsx": "dev-only preview page, not a build input",
  "testing/": "fake data for tests and the preview page",
  "tokens.stylex.ts": "style tokens, where text names a color",
};

const exemptText: Record<string, string> = {
  Voice: "the brand name stays the same in every language",
  "https://example.com": "a URL is the same in every language",
};

describe("renderer text comes from the i18n catalog", () => {
  test("every renderer source file has no raw English text", () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
      (file) =>
        /\.tsx?$/.test(file) &&
        !file.includes(".test.") &&
        !Object.keys(exemptFiles).some((exempt) => file.startsWith(exempt)),
    );
    const findings = files
      .flatMap((file) => rawText(readFileSync(`${dir}/${file}`, "utf8"), file))
      .filter(({ text }) => !Object.hasOwn(exemptText, text));
    expect(findings).toEqual([]);
  });

  test.each([
    ["JSX text", `<p>Hello</p>`],
    ["a string child", `<p>{"Saved"}</p>`],
    ["a template child", "<p>{`Failed: ${error}`}</p>"],
    ["a ternary child", `<p>{done ? "Saved" : t(locale, "key")}</p>`],
    ["a && child", `<p>{error && "Failed"}</p>`],
    ["a ?? attribute", `<p aria-label={label ?? "Close"} />`],
    ["an as-string child", `<p>{"Hi" as string}</p>`],
    ["title", `<p title="Edit" />`],
    ["a template title", "<p title={`${count} words`} />"],
    ["a ternary title", `<p title={open ? "Edit" : t(locale, "view")} />`],
    ["placeholder", `<input placeholder="Search" />`],
    ["aria-label", `<p aria-label="Close" />`],
    ["aria-description", `<p aria-description="Opens settings" />`],
    ["alt", `<img alt="Logo" />`],
    ["label", `<Section label="General" />`],
    ["description", `<Row description="Pick a mic" />`],
    ["detail", `<Row detail="Pick a mic" />`],
    ["info", `<Stat info="Words per minute" />`],
    ["tooltip", `<Tip tooltip="Copy" />`],
    ["heading", `<Page heading="Shortcuts" />`],
    ["confirmLabel", `<Dialog confirmLabel="Delete" />`],
    ["a text property", `({ kind: "message", text: "Nothing heard" })`],
    ["a message property", `({ message: "Model failed" })`],
    ["a title property", "({ title: `${name} by ${vendor}` })"],
    ["a subtitle property", `({ subtitle: "Pick one" })`],
  ])("the scanner flags %s", (_, source) => {
    expect(rawText(`const x = ${source};`, "x.tsx")).toHaveLength(1);
  });

  test("the scanner skips catalog lookups, catalog keys, and non-text props", () => {
    const source = `
      const a = <p className="row" aria-label={t(locale, "close")}>{t(locale, "x")}</p>;
      const b = <Stat help="insights.pace" variant="secondary" />;
      const c = { id: "microphone", label: "setupGrant", text: t(locale, "setupReady") };
    `;
    expect(rawText(source, "x.tsx")).toEqual([]);
  });

  test("a finding names the file, line, and text", () => {
    expect(rawText(`\nconst a = <p title="Edit" />;`, "x.tsx")).toEqual([
      { file: "x.tsx", line: 2, text: "Edit" },
    ]);
  });
});
