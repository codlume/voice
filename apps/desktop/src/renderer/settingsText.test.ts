import { readFileSync } from "node:fs";

import { parseSync } from "vite-plus";
import { describe, expect, test } from "vite-plus/test";

const settingsFiles = [
  "Account.tsx",
  "DataPrivacySettings.tsx",
  "GeneralSettings.tsx",
  "MeetingsSettingsDialog.tsx",
  "MicrophoneRow.tsx",
  "ModelsSettings.tsx",
  "PageAnimationPreview.tsx",
  "SettingTitle.tsx",
  "settingsParts.tsx",
  "ShortcutPicker.tsx",
  "ShortcutsSettings.tsx",
  "SystemSettings.tsx",
];

const textAttributes = new Set([
  "alt",
  "aria-description",
  "aria-label",
  "description",
  "detail",
  "label",
  "placeholder",
  "title",
]);

const hasLetter = (text: string) => /\p{L}/u.test(text);

type Node = { type: string; start: number; end: number; [key: string]: unknown };

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "type" in value;

function rawText(source: string): string[] {
  const found: string[] = [];

  function value(node: Node) {
    if (node.type === "Literal" && typeof node.value === "string") {
      if (hasLetter(node.value)) found.push(node.value);
    } else if (node.type === "TemplateLiteral") {
      const quasis = node.quasis as { value: { cooked: string } }[];
      if (quasis.some((quasi) => hasLetter(quasi.value.cooked))) {
        found.push(source.slice(node.start, node.end));
      }
    } else if (node.type === "ConditionalExpression") {
      value(node.consequent as Node);
      value(node.alternate as Node);
    } else if (node.type === "LogicalExpression") {
      if (node.operator !== "&&") value(node.left as Node);
      value(node.right as Node);
    }
  }

  function visit(node: Node) {
    if (node.type === "JSXText" && hasLetter(node.value as string)) {
      found.push((node.value as string).trim());
    }
    if (node.type === "JSXElement" || node.type === "JSXFragment") {
      for (const child of node.children as Node[]) {
        if (child.type === "JSXExpressionContainer") value(child.expression as Node);
      }
    }
    if (node.type === "JSXAttribute" && textAttributes.has((node.name as Node).name as string)) {
      const initializer = node.value as Node | null;
      if (initializer?.type === "Literal") value(initializer);
      if (initializer?.type === "JSXExpressionContainer") value(initializer.expression as Node);
    }
    for (const child of Object.values(node)) {
      for (const item of Array.isArray(child) ? child : [child]) {
        if (isNode(item)) visit(item);
      }
    }
  }

  const { program, errors } = parseSync("file.tsx", source);
  expect(errors).toEqual([]);
  visit(program as unknown as Node);
  return found;
}

describe("Settings text", () => {
  test.each(settingsFiles)("%s renders no raw English in JSX", (name) => {
    const source = readFileSync(new URL(name, import.meta.url), "utf8");
    expect(rawText(source)).toEqual([]);
  });

  test("the guard catches text children, text props, and literal branches", () => {
    const source = `
      const view = (
        <Row title="Spoken language" detail={t(locale, "general.detail")} id="setting-x">
          Installed version · {ready ? "Ready" : t(locale, "general.loading")}
          {error && \`Failed: \${error}\`}
          <span aria-label={label ?? "Close"} role="alert">{" · "}</span>
        </Row>
      );
    `;
    expect(new Set(rawText(source))).toEqual(
      new Set(["Spoken language", "Installed version ·", "Ready", "`Failed: ${error}`", "Close"]),
    );
  });
});
