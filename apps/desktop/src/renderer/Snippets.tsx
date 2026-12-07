import * as stylex from "@stylexjs/stylex";
import { lazy, Suspense, useEffect, useId } from "react";

import type { DictionaryEntry } from "../shared/dictionary.ts";
import { t } from "../shared/i18n/catalog.ts";
import {
  EXPANSION_MAX_LENGTH,
  snippetProblem,
  TRIGGER_MAX_LENGTH,
  type Snippet,
} from "../shared/snippets.ts";
import { Input } from "./Input.tsx";
import { useLocale } from "./locale.tsx";
import { CountedField, RecordList, type Copy } from "./RecordList.tsx";
import { rethrowUncaught } from "./rethrowUncaught.ts";
import { surfaces } from "./surfaces.ts";
import { Switch } from "./Switch.tsx";
import { leading, snippetEditor, space, text } from "./tokens.stylex.ts";
import { hubApi } from "./voice.ts";

const loadSnippetEditor = () => import("./SnippetEditor.tsx");
const SnippetEditor = lazy(() =>
  loadSnippetEditor().then((module) => ({ default: module.SnippetEditor })),
);

const local = stylex.create({
  footerSwitch: { display: "flex", alignItems: "center", gap: space.sm },
  footerSwitchLabel: { fontSize: text.sm, lineHeight: leading.sm },
  editorLoading: { minHeight: snippetEditor.minHeight },
});

const copyFor = (locale: string | undefined): Copy => ({
  title: t(locale, "snippetsTitle"),
  subtitle: t(locale, "snippetsSubtitle"),
  hint: t(locale, "snippetsHint"),
  deleteTitle: t(locale, "snippetsDeleteTitle"),
  editor: {
    add: { title: t(locale, "snippetsAdd"), save: t(locale, "snippetsAdd") },
    edit: { title: t(locale, "snippetsEditTitle"), save: t(locale, "recordsSaveChanges") },
  },
  saveFailed: t(locale, "snippetsSaveFailed"),
  deleteFailed: t(locale, "snippetsDeleteFailed"),
});

export function Snippets({
  snippets,
  dictionary,
}: {
  snippets: readonly Snippet[];
  dictionary: readonly DictionaryEntry[];
}) {
  const locale = useLocale();
  useEffect(() => {
    loadSnippetEditor().catch(rethrowUncaught);
  }, []);
  return (
    <RecordList
      copy={copyFor(locale)}
      records={snippets}
      save={(next) => hubApi().updateSettings({ snippets: next })}
      blank={() => ({
        id: crypto.randomUUID(),
        trigger: "",
        expansion: "",
        expansionHtml: null,
        enabled: true,
      })}
      name={(snippet) => snippet.trigger}
      example={{
        title: t(locale, "snippetsExampleTrigger"),
        detail: t(locale, "snippetsExampleExpansion"),
      }}
      row={(snippet) => ({
        title: snippet.trigger,
        detail: snippet.expansion,
        off: !snippet.enabled,
      })}
      normalize={(draft) => ({ ...draft, trigger: draft.trigger.trim() })}
      problem={(snippet, others) => snippetProblem(snippet, others, dictionary, locale)}
      wide
      renderFields={({ draft, edit, shown, message, submit, saveOnEnter }) => (
        <>
          <CountedField
            label={t(locale, "snippetsTrigger")}
            length={draft.trigger.length}
            max={TRIGGER_MAX_LENGTH}
            problem={message("trigger")}
          >
            <Input
              value={draft.trigger}
              maxLength={TRIGGER_MAX_LENGTH}
              autoComplete="off"
              spellCheck={false}
              placeholder={t(locale, "snippetsExampleTrigger")}
              invalid={shown?.field === "trigger"}
              onChange={(event) => edit({ trigger: event.currentTarget.value })}
              onKeyDown={saveOnEnter}
            />
          </CountedField>
          <CountedField
            label={t(locale, "snippetsExpansion")}
            length={draft.expansion.length}
            max={EXPANSION_MAX_LENGTH}
            problem={message("expansion")}
          >
            <Suspense
              fallback={<div aria-busy {...stylex.props(surfaces.control, local.editorLoading)} />}
            >
              <SnippetEditor
                defaultValue={draft}
                invalid={shown?.field === "expansion"}
                onChange={edit}
                onSave={submit}
              />
            </Suspense>
          </CountedField>
        </>
      )}
      renderFooter={({ draft, edit }) => (
        <FooterSwitch
          label={t(locale, "snippetsEnabled")}
          checked={draft.enabled}
          onChange={(enabled) => edit({ enabled })}
        />
      )}
    />
  );
}

function FooterSwitch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div {...stylex.props(local.footerSwitch)}>
      <Switch id={id} checked={checked} onChange={onChange} />
      <label htmlFor={id} {...stylex.props(local.footerSwitchLabel)}>
        {label}
      </label>
    </div>
  );
}
