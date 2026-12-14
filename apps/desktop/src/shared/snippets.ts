import { t, type UiText } from "./i18n/catalog.ts";
import { samePhrase } from "./phrase.ts";
import { isSnippetHtml } from "./snippet-html.ts";

export type Snippet = {
  id: string;
  trigger: string;
  expansion: string;
  expansionHtml: string | null;
  enabled: boolean;
};

export const TRIGGER_MAX_LENGTH = 60;
export const EXPANSION_MAX_LENGTH = 4000;
export const EXPANSION_HTML_MAX_LENGTH = EXPANSION_MAX_LENGTH * 8;

type SnippetProblem = { field: "trigger" | "expansion"; message: UiText };

export function snippetProblem(
  snippet: Snippet,
  others: readonly Snippet[],
  dictionary: readonly { phrase: string }[],
  locale?: string,
): SnippetProblem | null {
  const { trigger, expansion } = snippet;
  if (trigger === "") return { field: "trigger", message: t(locale, "snippetsTriggerMissing") };
  if (!/[\p{L}\p{N}]/u.test(trigger)) {
    return { field: "trigger", message: t(locale, "recordsNeedsLetterOrNumber") };
  }
  if (trigger.length > TRIGGER_MAX_LENGTH) {
    return { field: "trigger", message: t(locale, "recordsTooLong", { max: TRIGGER_MAX_LENGTH }) };
  }
  if (others.some((other) => samePhrase(other.trigger, trigger))) {
    return { field: "trigger", message: t(locale, "snippetsTriggerTaken") };
  }
  if (dictionary.some((entry) => samePhrase(entry.phrase, trigger))) {
    return { field: "trigger", message: t(locale, "snippetsTriggerInDictionary") };
  }
  if (expansion.trim() === "") {
    return { field: "expansion", message: t(locale, "snippetsExpansionMissing") };
  }
  if (expansion.length > EXPANSION_MAX_LENGTH) {
    return {
      field: "expansion",
      message: t(locale, "recordsTooLong", { max: EXPANSION_MAX_LENGTH }),
    };
  }
  if (snippet.expansionHtml !== null && snippet.expansionHtml.length > EXPANSION_HTML_MAX_LENGTH) {
    return { field: "expansion", message: t(locale, "snippetsTooMuchFormatting") };
  }
  return null;
}

export function parseSnippets(raw: unknown): Snippet[] {
  if (!Array.isArray(raw)) return [];
  const kept: Snippet[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const { id, trigger, expansion, expansionHtml, enabled } = item as Record<string, unknown>;
    if (typeof id !== "string" || typeof trigger !== "string" || typeof expansion !== "string") {
      continue;
    }
    const snippet = {
      id,
      trigger: trigger.trim(),
      expansion,
      expansionHtml:
        typeof expansionHtml === "string" &&
        expansionHtml !== "" &&
        expansionHtml.length <= EXPANSION_HTML_MAX_LENGTH &&
        isSnippetHtml(expansionHtml)
          ? expansionHtml
          : null,
      enabled: enabled !== false,
    };
    if (seen.has(id) || snippetProblem(snippet, [], [])) continue;
    seen.add(id);
    kept.push(snippet);
  }
  return kept;
}
