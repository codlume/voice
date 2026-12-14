import { t, type UiText } from "./i18n/catalog.ts";
import { matchKey, samePhrase } from "./phrase.ts";
import type { Snippet } from "./snippets.ts";

// replacement null is a word: Voice rewrites the phrase with its saved spelling.
export type DictionaryEntry = { id: string; phrase: string; replacement: string | null };

export const PHRASE_MAX_LENGTH = 100;
export const REPLACEMENT_MAX_LENGTH = 500;

export type DictionaryProblem = { field: "phrase" | "replacement"; message: UiText };

export function dictionaryEntry({ id, phrase, replacement }: DictionaryEntry): DictionaryEntry {
  const text = replacement?.trim() ?? "";
  return { id, phrase: phrase.trim(), replacement: text === "" ? null : text };
}

export function dictionaryProblem(
  entry: DictionaryEntry,
  others: readonly DictionaryEntry[],
  snippets: readonly Snippet[],
  locale?: string,
): DictionaryProblem | null {
  const { phrase, replacement } = entry;
  if (phrase === "") return { field: "phrase", message: t(locale, "dictionaryPhraseMissing") };
  if (!/[\p{L}\p{N}]/u.test(phrase)) {
    return { field: "phrase", message: t(locale, "recordsNeedsLetterOrNumber") };
  }
  if (phrase.length > PHRASE_MAX_LENGTH) {
    return { field: "phrase", message: t(locale, "recordsTooLong", { max: PHRASE_MAX_LENGTH }) };
  }
  if (others.some((other) => samePhrase(other.phrase, phrase))) {
    return { field: "phrase", message: t(locale, "dictionaryPhraseTaken") };
  }
  if (snippets.some((snippet) => samePhrase(snippet.trigger, phrase))) {
    return { field: "phrase", message: t(locale, "dictionaryPhraseIsTrigger") };
  }
  if (replacement !== null && replacement.length > REPLACEMENT_MAX_LENGTH) {
    return {
      field: "replacement",
      message: t(locale, "recordsTooLong", { max: REPLACEMENT_MAX_LENGTH }),
    };
  }
  return null;
}

export function parseDictionary(raw: unknown): DictionaryEntry[] {
  if (!Array.isArray(raw)) return [];
  const kept: DictionaryEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const { id, phrase, replacement } = item as Record<string, unknown>;
    if (typeof id !== "string" || typeof phrase !== "string") continue;
    if (replacement != null && typeof replacement !== "string") continue;
    const entry = dictionaryEntry({ id, phrase, replacement: replacement ?? null });
    if (seen.has(id) || dictionaryProblem(entry, [], [])) continue;
    seen.add(id);
    kept.push(entry);
  }
  return kept;
}

export function addsDuplicatePhrase(
  saved: readonly DictionaryEntry[],
  next: readonly DictionaryEntry[],
): boolean {
  const counts = (entries: readonly DictionaryEntry[]) => {
    const byKey = new Map<string, number>();
    for (const { phrase } of entries) {
      const key = matchKey(phrase);
      byKey.set(key, (byKey.get(key) ?? 0) + 1);
    }
    return byKey;
  };
  const before = counts(saved);
  return [...counts(next)].some(([key, count]) => count > Math.max(1, before.get(key) ?? 0));
}
