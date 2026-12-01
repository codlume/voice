import { Field } from "@base-ui/react/field";
import { Tooltip } from "@base-ui/react/tooltip";
import { $isLinkNode, $createLinkNode, $toggleLink, LinkNode } from "@lexical/link";
import {
  $isListNode,
  ListNode,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  REMOVE_LIST_COMMAND,
} from "@lexical/list";
import {
  BOLD_STAR,
  ITALIC_STAR,
  LINK,
  ORDERED_LIST,
  UNORDERED_LIST,
  type ElementTransformer,
} from "@lexical/markdown";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import * as stylex from "@stylexjs/stylex";
import {
  $createTextNode,
  $getRoot,
  $getSelection,
  $insertNodes,
  $isRangeSelection,
  $setSelection,
  COMMAND_PRIORITY_CRITICAL,
  COMMAND_PRIORITY_HIGH,
  FORMAT_ELEMENT_COMMAND,
  FORMAT_TEXT_COMMAND,
  INDENT_CONTENT_COMMAND,
  IS_APPLE,
  IS_BOLD,
  IS_ITALIC,
  KEY_DOWN_COMMAND,
  KEY_ENTER_COMMAND,
  ParagraphNode,
  TextNode,
  type BaseSelection,
  type LexicalNode,
} from "lexical";
import { BoldIcon, ItalicIcon, LinkIcon, ListIcon, ListOrderedIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState, type MouseEvent, type ReactNode } from "react";

import { t } from "../shared/i18n/catalog.ts";
import { allowedHref } from "../shared/snippet-html.ts";
import { Button } from "./Button.tsx";
import { Input } from "./Input.tsx";
import { useLocale } from "./locale.tsx";
import {
  $readSnippetText,
  $storedLink,
  $storedList,
  $writeSnippetText,
  hrefFromInput,
  snippetNodes,
  type SnippetText,
} from "./snippetText.ts";
import { surfaces } from "./surfaces.ts";
import { color, leading, snippetEditor, space, text } from "./tokens.stylex.ts";
import { tooltipPopupClass, tooltipPositionerClass } from "./tooltip.ts";

const styles = stylex.create({
  // The shared field frame and focus ring (see surfaces.ts), with the toolbar inside it.
  box: { display: "flex", flexDirection: "column", minHeight: snippetEditor.minHeight },
  toolbar: {
    display: "flex",
    alignItems: "center",
    gap: 2,
    paddingTop: space.xxs,
    paddingInline: space.xxs,
  },
  divider: {
    width: 1,
    height: 16,
    marginBlock: 0,
    marginInline: space.xxs,
    backgroundColor: color.border,
  },
  linkRow: {
    display: "flex",
    alignItems: "center",
    gap: space.xs,
    paddingTop: space.xs,
    paddingInline: space.xs,
  },
  linkField: { display: "flex", flexGrow: 1, minWidth: 0 },
  surface: { position: "relative" },
  content: {
    minHeight: 140,
    maxHeight: 280,
    overflowY: "auto",
    paddingBlock: 5,
    paddingInline: 11,
    fontSize: text.sm,
    lineHeight: leading.sm,
    overflowWrap: "anywhere",
    outline: "none",
  },
  placeholder: {
    position: "absolute",
    top: 5,
    left: 11,
    fontSize: text.sm,
    lineHeight: leading.sm,
    color: color.mutedForeground,
    pointerEvents: "none",
    userSelect: "none",
  },
  tip: { display: "flex", alignItems: "center", gap: space.sm },
  tipKey: { color: color.mutedForeground },
});

const content = stylex.create({
  paragraph: { margin: 0 },
  list: { marginBlock: 2, marginInline: 0, paddingInlineStart: 22 },
  link: { color: color.primary },
});
const className = (style: stylex.StyleXStyles) => stylex.props(style).className ?? "";
const theme = {
  paragraph: className(content.paragraph),
  list: { ul: className(content.list), ol: className(content.list) },
  link: className(content.link),
};

const KEPT_FORMATS = IS_BOLD | IS_ITALIC;
// Lexical's list replace reads the start number from the second group.
const ORDERED_LIST_FROM_1: ElementTransformer = { ...ORDERED_LIST, regExp: /^(\s*)(1)\.\s/ };
const shortcut = (key: string) => (IS_APPLE ? `⌘${key}` : `Ctrl+${key}`);
const ariaShortcut = (key: string) => `${IS_APPLE ? "Meta" : "Control"}+${key}`;
const isShortcut = (event: KeyboardEvent | null): event is KeyboardEvent =>
  event !== null && (IS_APPLE ? event.metaKey : event.ctrlKey) && !event.altKey;

type Formats = {
  bold: boolean;
  italic: boolean;
  list: "bullet" | "number" | null;
  link: string | null;
};

const NO_FORMATS: Formats = { bold: false, italic: false, list: null, link: null };

function $nearestLink(node: LexicalNode | null): LinkNode | null {
  for (let current = node; current !== null; current = current.getParent()) {
    if ($isLinkNode(current)) return current;
  }
  return null;
}

function $readFormats(): Formats {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return NO_FORMATS;
  const anchor = selection.anchor.getNode();
  const block = anchor.getTopLevelElement();
  const listType = $isListNode(block) ? block.getListType() : null;
  return {
    bold: selection.hasFormat("bold"),
    italic: selection.hasFormat("italic"),
    list: listType === null ? null : listType === "number" ? "number" : "bullet",
    link: $nearestLink(anchor)?.getURL() ?? null,
  };
}

export function SnippetEditor({
  defaultValue,
  invalid,
  onChange,
  onSave,
}: {
  defaultValue: SnippetText;
  invalid: boolean;
  onChange: (text: SnippetText) => void;
  onSave: () => void;
}) {
  const locale = useLocale();
  const example = t(locale, "snippetsExampleExpansion");
  return (
    <LexicalComposer
      initialConfig={{
        namespace: "snippet",
        nodes: snippetNodes,
        theme,
        editorState: () => $writeSnippetText(defaultValue),
        onError: (error) => {
          throw error;
        },
      }}
    >
      <div
        {...stylex.props(
          surfaces.control,
          surfaces.field,
          invalid && surfaces.fieldInvalid,
          styles.box,
        )}
      >
        <Toolbar onSave={onSave} />
        <div {...stylex.props(styles.surface)}>
          <RichTextPlugin
            contentEditable={
              <Field.Control
                render={(props) => (
                  <ContentEditable
                    id={props.id}
                    aria-labelledby={props["aria-labelledby"]}
                    aria-describedby={props["aria-describedby"]}
                    aria-invalid={invalid || undefined}
                    data-invalid={invalid ? "" : undefined}
                    aria-multiline
                    spellCheck={false}
                    aria-placeholder={example}
                    placeholder={<div {...stylex.props(styles.placeholder)}>{example}</div>}
                    {...stylex.props(styles.content)}
                  />
                )}
              />
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
        </div>
      </div>
      <HistoryPlugin />
      <ListPlugin />
      <LinkPlugin validateUrl={(url) => allowedHref(url) !== null} />
      <MarkdownShortcutPlugin
        transformers={[UNORDERED_LIST, ORDERED_LIST_FROM_1, BOLD_STAR, ITALIC_STAR, LINK]}
      />
      <OnChangePlugin
        ignoreSelectionChange
        onChange={(editorState) => onChange(editorState.read($readSnippetText))}
      />
      <SupportedFormatsOnly />
    </LexicalComposer>
  );
}

function SupportedFormatsOnly() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    const unregister = [
      editor.registerCommand(
        FORMAT_TEXT_COMMAND,
        (format) => format !== "bold" && format !== "italic",
        COMMAND_PRIORITY_CRITICAL,
      ),
      editor.registerCommand(FORMAT_ELEMENT_COMMAND, () => true, COMMAND_PRIORITY_CRITICAL),
      editor.registerCommand(INDENT_CONTENT_COMMAND, () => true, COMMAND_PRIORITY_CRITICAL),
      editor.registerNodeTransform(TextNode, (node) => {
        if ((node.getFormat() & ~KEPT_FORMATS) !== 0)
          node.setFormat(node.getFormat() & KEPT_FORMATS);
        if (node.getStyle() !== "") node.setStyle("");
      }),
      editor.registerNodeTransform(ParagraphNode, (node) => {
        if (node.getFormatType() !== "") node.setFormat("");
        if (node.getIndent() !== 0) node.setIndent(0);
      }),
      editor.registerNodeTransform(LinkNode, $storedLink),
      editor.registerNodeTransform(ListNode, $storedList),
    ];
    return () => {
      for (const off of unregister) off();
    };
  }, [editor]);
  return null;
}

type LinkRow = { url: string; selectionAtOpen: BaseSelection | null };

function Toolbar({ onSave }: { onSave: () => void }) {
  const locale = useLocale();
  const [editor] = useLexicalComposerContext();
  const [formats, setFormats] = useState(NO_FORMATS);
  const [linkRow, setLinkRow] = useState<LinkRow | null>(null);

  const openLinkRow = () =>
    editor.read(() => {
      const selection = $getSelection();
      setLinkRow({ url: $readFormats().link ?? "", selectionAtOpen: selection?.clone() ?? null });
    });
  const save = useEffectEvent(onSave);
  const openLinkRowFromKey = useEffectEvent(openLinkRow);

  useEffect(() => {
    const unregister = [
      editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
        setFormats(editorState.read($readFormats));
        if (dirtyElements.size > 0 || dirtyLeaves.size > 0) setLinkRow(null);
      }),
      editor.registerCommand(
        KEY_ENTER_COMMAND,
        (event) => {
          if (!isShortcut(event)) return false;
          event.preventDefault();
          save();
          return true;
        },
        COMMAND_PRIORITY_HIGH,
      ),
      editor.registerCommand(
        KEY_DOWN_COMMAND,
        (event) => {
          if (!isShortcut(event) || event.shiftKey || event.key.toLowerCase() !== "k") return false;
          event.preventDefault();
          openLinkRowFromKey();
          return true;
        },
        COMMAND_PRIORITY_HIGH,
      ),
    ];
    return () => {
      for (const off of unregister) off();
    };
  }, [editor]);

  const closeLinkRow = () => {
    setLinkRow(null);
    editor.focus();
  };

  const applyLink = (href: string | null) => {
    if (linkRow === null) return;
    editor.update(() => {
      if (linkRow.selectionAtOpen === null) {
        const end = $getRoot().selectEnd();
        $nearestLink(end.anchor.getNode())?.selectNext();
      } else {
        $setSelection(linkRow.selectionAtOpen.clone());
      }
      const selection = $getSelection();
      if (
        href !== null &&
        $isRangeSelection(selection) &&
        selection.isCollapsed() &&
        $nearestLink(selection.anchor.getNode()) === null
      ) {
        $insertNodes([$createLinkNode(href).append($createTextNode(href))]);
      } else {
        $toggleLink(href);
      }
    });
    closeLinkRow();
  };

  const href = linkRow === null ? null : hrefFromInput(linkRow.url);
  return (
    <>
      <Tooltip.Provider delay={150} closeDelay={0}>
        <div
          role="toolbar"
          aria-label={t(locale, "snippetsFormatting")}
          {...stylex.props(styles.toolbar)}
        >
          <ToolButton
            label={t(locale, "snippetsBold")}
            shortcutKey="B"
            pressed={formats.bold}
            onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold")}
          >
            <BoldIcon size={16} />
          </ToolButton>
          <ToolButton
            label={t(locale, "snippetsItalic")}
            shortcutKey="I"
            pressed={formats.italic}
            onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic")}
          >
            <ItalicIcon size={16} />
          </ToolButton>
          <span {...stylex.props(styles.divider)} />
          <ToolButton
            label={t(locale, "snippetsBulletedList")}
            pressed={formats.list === "bullet"}
            onClick={() =>
              editor.dispatchCommand(
                formats.list === "bullet" ? REMOVE_LIST_COMMAND : INSERT_UNORDERED_LIST_COMMAND,
                undefined,
              )
            }
          >
            <ListIcon size={16} />
          </ToolButton>
          <ToolButton
            label={t(locale, "snippetsNumberedList")}
            pressed={formats.list === "number"}
            onClick={() =>
              editor.dispatchCommand(
                formats.list === "number" ? REMOVE_LIST_COMMAND : INSERT_ORDERED_LIST_COMMAND,
                undefined,
              )
            }
          >
            <ListOrderedIcon size={16} />
          </ToolButton>
          <span {...stylex.props(styles.divider)} />
          <ToolButton
            label={t(locale, "snippetsLink")}
            shortcutKey="K"
            pressed={formats.link !== null || linkRow !== null}
            onClick={openLinkRow}
          >
            <LinkIcon size={16} />
          </ToolButton>
        </div>
      </Tooltip.Provider>
      {linkRow !== null && (
        <div {...stylex.props(styles.linkRow)}>
          {/* Its own field, so it never takes over the Expansion field's label and ids. */}
          <Field.Root {...stylex.props(styles.linkField)}>
            <Input
              autoFocus
              aria-label={t(locale, "snippetsLinkAddress")}
              placeholder="https://example.com"
              value={linkRow.url}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => setLinkRow({ ...linkRow, url: event.currentTarget.value })}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  closeLinkRow();
                } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  if (href !== null) applyLink(href);
                }
              }}
            />
          </Field.Root>
          <Button variant="secondary" disabled={href === null} onClick={() => applyLink(href)}>
            {t(locale, "snippetsLinkApply")}
          </Button>
          {formats.link !== null && (
            <Button variant="secondary" onClick={() => applyLink(null)}>
              {t(locale, "snippetsLinkRemove")}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

const keepEditorFocus = (event: MouseEvent) => event.preventDefault();

function ToolButton({
  label,
  shortcutKey,
  pressed,
  onClick,
  children,
}: {
  label: string;
  shortcutKey?: string;
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={
          <Button
            variant="icon"
            aria-label={label}
            aria-keyshortcuts={shortcutKey === undefined ? undefined : ariaShortcut(shortcutKey)}
            pressed={pressed}
            onMouseDown={keepEditorFocus}
            onClick={onClick}
          >
            {children}
          </Button>
        }
      />
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={4} className={tooltipPositionerClass()}>
          <Tooltip.Popup className={tooltipPopupClass(styles.tip)}>
            {label}
            {shortcutKey !== undefined && (
              <span {...stylex.props(styles.tipKey)}>{shortcut(shortcutKey)}</span>
            )}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
