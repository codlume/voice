import { readFileSync } from "node:fs";

import { parseSync } from "vite-plus";
import { describe, expect, test } from "vite-plus/test";

const LETTER = /\p{L}/u;
const TEXT_ATTRIBUTE =
  /^(?:aria-(?:label|description|roledescription|valuetext|placeholder)|title|placeholder|alt|label|description|text|tooltip|message|heading|\w+Label)$/;
const TEXT_PROPERTY = /^(?:text|title|subtitle|label|failure|message)$/;
const CATALOG_KEY = /^[a-z][\w.]*$/;

type Node = { type: string; start: number; [key: string]: unknown };

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && typeof (value as Node).type === "string";

const keyName = (key: unknown) =>
  isNode(key) ? ((key.name as string | undefined) ?? (key.value as string | undefined)) : undefined;

function rawText(file: string, source: string): string[] {
  const found: string[] = [];
  const report = (node: Node, text: string) => {
    const line = source.slice(0, node.start).split("\n").length;
    found.push(`${file}:${line} ${JSON.stringify(text.trim())}`);
  };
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
  visit(parseSync(file, source).program, false);
  return found;
}

const files = [
  "Style.tsx",
  "StyleAssignments.tsx",
  "styleView.ts",
  "Transforms.tsx",
  "TransformFields.tsx",
  "transformsView.ts",
  "../shared/transforms.ts",
];

describe("Transforms and Style text comes from the i18n catalog", () => {
  test.each(files)("%s has no raw English text", (name) => {
    const source = readFileSync(`${import.meta.dirname}/${name}`, "utf8");
    expect(rawText(name, source)).toEqual([]);
  });

  test("the check catches raw text, text props, shown literals, and view-model text", () => {
    const source = `
      const a = <p title="Edit">Hello {name}</p>;
      const b = <p aria-label={\`Delete \${name}\`}>{done ? "Saved" : t(locale, "flowBarPasted")}</p>;
      const c = <p className="row" aria-label={t(locale, "flowBarPasted")}><span aria-hidden="true">·</span></p>;
      const d = { kind: "message", text: "Nothing heard", status: { kind: "ready", text: t(locale, "setupReady") } };
      const e = { title: \`\${name} by \${vendor}\`, id: "microphone", label: "setupGrant" };
    `;
    expect(rawText("x.tsx", source)).toEqual([
      'x.tsx:2 "Edit"',
      'x.tsx:2 "Hello"',
      'x.tsx:3 "Delete …"',
      'x.tsx:3 "Saved"',
      'x.tsx:5 "Nothing heard"',
      'x.tsx:6 "… by …"',
    ]);
  });
});
