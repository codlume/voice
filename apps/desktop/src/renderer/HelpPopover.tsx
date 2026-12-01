import { Popover } from "@base-ui/react/popover";
import * as stylex from "@stylexjs/stylex";
import { ArrowLeftIcon, ArrowRightIcon, InfoIcon, XIcon } from "lucide-react";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  useMemo,
  useRef,
  type FocusEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { t } from "../shared/i18n/catalog.ts";
import { findAnchor, helpFor, type ViewHelp } from "./help.ts";
import { placeHelp, roomAbove } from "./helpPlacement.ts";
import type { AppPage } from "./HubShell.tsx";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { shortcuts, withShortcut } from "./shortcuts.ts";
import { Button } from "./Button.tsx";
import { transitionHidden } from "./ConfirmDialog.tsx";
import { surfaces } from "./surfaces.ts";
import { color, elevation, leading, radius, space, text } from "./tokens.stylex.ts";

export type HelpState =
  | { kind: "closed" }
  | { kind: "list"; from?: number }
  | { kind: "step"; index: number };

export const helpClosed: HelpState = { kind: "closed" };

const helpHandle = Popover.createHandle();

type HelpControl = {
  open: boolean;
  placeButton: (element: HTMLButtonElement | null, page: AppPage) => void;
};

export const HelpContext = createContext<HelpControl | null>(null);

const popupId = "view-help";
const buttonId = (page: AppPage) => `view-help-${page}`;

const styles = stylex.create({
  row: { display: "flex", alignItems: "center", gap: space.xs, minWidth: 0 },
  button: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: 24,
    height: 24,
    marginTop: space.xs,
    padding: 0,
    borderWidth: 0,
    borderRadius: radius.medium,
    backgroundColor: { default: "transparent", ":hover": color.accent },
    color: { default: color.mutedForeground, ":hover": color.foreground },
    cursor: "pointer",
  },
  buttonOpen: { backgroundColor: color.accent, color: color.foreground },
  positioner: { zIndex: 10 },
  popup: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: space.sm,
    width: "18rem",
    maxHeight: "calc(100vh - 16px)",
    overflowY: "auto",
    padding: space.base,
  },
  head: { display: "flex", alignItems: "flex-start", gap: space.sm },
  heading: { flexGrow: 1, margin: 0, fontSize: text.sm, fontWeight: 600, lineHeight: leading.sm },
  close: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: 24,
    height: 24,
    marginTop: -2,
    marginRight: -4,
    padding: 0,
    borderWidth: 0,
    borderRadius: radius.small,
    backgroundColor: { default: "transparent", ":hover": color.accent },
    color: { default: color.mutedForeground, ":hover": color.foreground },
    cursor: "pointer",
  },
  muted: { margin: 0, color: color.mutedForeground },
  srOnly: {
    position: "absolute",
    width: 1,
    height: 1,
    margin: 0,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
  },
  list: { display: "flex", flexDirection: "column", margin: 0, padding: 0, listStyle: "none" },
  item: {
    display: "flex",
    alignItems: "center",
    gap: space.sm,
    paddingBlock: space.xs,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.border,
  },
  itemTitle: { flexGrow: 1, fontWeight: 500 },
  // Button has no small size, so the popover's 24px buttons share its tokens instead.
  small: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xxs,
    flexShrink: 0,
    height: 24,
    paddingBlock: 0,
    paddingInline: space.sm,
    borderWidth: 1,
    borderStyle: "solid",
    borderRadius: radius.medium,
    fontFamily: "inherit",
    fontSize: text.xs,
    fontWeight: 500,
    lineHeight: leading.xs,
    whiteSpace: "nowrap",
    cursor: "pointer",
  },
  primary: {
    borderColor: color.primary,
    backgroundColor: {
      default: color.primary,
      ":hover": `color-mix(in srgb, ${color.primary} 90%, transparent)`,
    },
    color: color.primaryForeground,
    boxShadow: {
      default: `${elevation.highlight}, ${elevation.primary}`,
      ":active": elevation.pressed,
    },
  },
  footer: { display: "flex", alignItems: "center", gap: space.sm, marginTop: 2 },
  count: { flexGrow: 1, color: color.mutedForeground, fontSize: text.xs, lineHeight: leading.xs },
});

const scrolls = (element: Element) => {
  const { overflowX, overflowY } = getComputedStyle(element);
  return overflowX !== "visible" || overflowY !== "visible";
};

const scroller = (element: Element) => {
  for (let at = element.parentElement; at; at = at.parentElement) if (scrolls(at)) return at;
  return null;
};

const controls = "button, input, select, textarea, a[href], [tabindex]:not([tabindex='-1'])";

const firstControl = (element: HTMLElement) =>
  element.matches(controls) ? element : element.querySelector<HTMLElement>(controls);

function clipped(element: Element): boolean {
  const ring = element.getBoundingClientRect();
  const reach = 5;
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (!scrolls(at)) continue;
    const box = at.getBoundingClientRect();
    if (
      ring.left - reach < box.left ||
      ring.top - reach < box.top ||
      ring.right + reach > box.right ||
      ring.bottom + reach > box.bottom
    ) {
      return true;
    }
  }
  return false;
}

/**
 * While help is open, Base UI puts a focus guard just before the info button and treats any focus
 * on it as Shift+Tab out of the popover, sending focus back to the sidebar. Tab from the page
 * itself (focus on main after a page switch or a click) lands there too; send it to the button.
 */
function tabIntoButton(event: FocusEvent<HTMLDivElement>) {
  const guard = event.target;
  const button = guard.nextElementSibling;
  if (!guard.hasAttribute("data-base-ui-focus-guard") || !(button instanceof HTMLElement)) return;
  const from = event.relatedTarget;
  const fromHelp =
    from === button || (from instanceof Node && document.getElementById(popupId)?.contains(from));
  if (fromHelp) return;
  event.stopPropagation();
  button.focus();
}

export function HelpTitle({
  page,
  style,
  children,
}: {
  page: AppPage;
  style?: stylex.StyleXStyles;
  children: ReactNode;
}) {
  const control = use(HelpContext);
  const help = helpFor(page, useLocale());
  const expanded = control?.open ?? false;
  const placeButton = control?.placeButton;
  const ref = useCallback(
    (element: HTMLButtonElement | null) => placeButton?.(element, page),
    [placeButton, page],
  );
  return (
    <div onFocusCapture={tabIntoButton} {...stylex.props(styles.row, style)}>
      <h1 {...stylex.props(pageStyles.headline)}>{children}</h1>
      {control && help && (
        <Popover.Trigger
          ref={ref}
          id={buttonId(page)}
          handle={helpHandle}
          aria-label={help.heading}
          aria-keyshortcuts="Meta+/"
          title={withShortcut(help.heading, shortcuts.help)}
          {...stylex.props(styles.button, expanded && styles.buttonOpen)}
        >
          <InfoIcon size={16} aria-hidden="true" />
        </Popover.Trigger>
      )}
    </div>
  );
}

/** The help for the page on screen, beside its info button; one per hub. */
export function HelpPopover({
  page,
  state,
  onChange,
  button,
}: {
  page: AppPage;
  state: HelpState;
  onChange: (state: HelpState) => void;
  button: HTMLButtonElement | null;
}) {
  const locale = useLocale();
  const written = useMemo(() => helpFor(page, locale), [page, locale]);
  const open = state.kind !== "closed" && written !== null && button !== null;
  const [onScreen, setOnScreen] = useState<readonly string[]>([]);
  useLayoutEffect(() => {
    if (!open) return;
    const scan = () => {
      const present = written.items.flatMap(({ anchor }) => (findAnchor(anchor) ? [anchor] : []));
      setOnScreen((shown) => (shown.join() === present.join() ? shown : present));
    };
    scan();
    let frame = 0;
    const changes = new MutationObserver(() => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        scan();
      });
    });
    changes.observe(document.querySelector("main") ?? document.body, {
      childList: true,
      subtree: true,
    });
    return () => {
      changes.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [open, written]);
  const help = written && {
    ...written,
    items: written.items.filter(({ anchor }) => onScreen.includes(anchor)),
  };
  const step = open && help && state.kind === "step" ? help.items[state.index] : undefined;
  const target = step ? findAnchor(step.anchor) : null;
  const focusFirst = useRef<HTMLButtonElement>(null);
  const tryTarget = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (!target) return;
    target.setAttribute("data-help-active", "");
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    const shown = document.getElementById(popupId);
    if (shown && button) {
      const size = { width: shown.offsetWidth, height: shown.offsetHeight };
      const view = { width: document.documentElement.clientWidth, height: innerHeight };
      const box = target.getBoundingClientRect();
      if (!placeHelp({ view, button: button.getBoundingClientRect(), target: box, size }).clear) {
        scroller(target)?.scrollBy({ top: roomAbove({ target: box, size }) });
      }
    }
    if (clipped(target)) target.setAttribute("data-help-active", "inset");
    return () => target.removeAttribute("data-help-active");
  }, [target, button]);

  const wanted = state.kind !== "closed";
  const moved = state.kind === "step" ? state.index : state.kind;
  const focusedPage = useRef(page);
  const switchedPage = useRef(false);
  useEffect(() => {
    if (focusedPage.current !== page) {
      focusedPage.current = page;
      switchedPage.current = true;
      return;
    }
    switchedPage.current = false;
    if (wanted) focusFirst.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [wanted, moved, page]);
  const initialFocus = () => (switchedPage.current ? false : focusFirst.current);

  const anchor = useMemo(
    () =>
      button && {
        contextElement: button,
        getBoundingClientRect: () => {
          const shown = document.getElementById(popupId);
          const size = shown
            ? { width: shown.offsetWidth, height: shown.offsetHeight }
            : { width: 288, height: 240 };
          const at = placeHelp({
            view: { width: document.documentElement.clientWidth, height: innerHeight },
            button: button.getBoundingClientRect(),
            target: target?.getBoundingClientRect() ?? null,
            size,
          });
          return new DOMRect(at.x, at.y, 0, 0);
        },
      },
    [button, target],
  );

  if (!help) return null;
  const go = (index: number) => {
    if (index >= 0 && index < help.items.length) onChange({ kind: "step", index });
  };

  return (
    <Popover.Root
      handle={helpHandle}
      open={open}
      triggerId={buttonId(page)}
      onOpenChange={(next, details) => {
        if (details.reason === "outside-press" || details.reason === "focus-out") return;
        const focused = document.activeElement;
        const inHelp =
          focused === button || document.getElementById(popupId)?.contains(focused) === true;
        if (details.reason === "escape-key" && !inHelp) return;
        onChange(next ? { kind: "list" } : helpClosed);
      }}
    >
      <Popover.Portal>
        <Popover.Positioner
          anchor={anchor}
          side="bottom"
          align="start"
          sideOffset={0}
          collisionAvoidance={{ side: "none", align: "none", fallbackAxisSide: "none" }}
          {...stylex.props(styles.positioner)}
        >
          <Popover.Popup
            id={popupId}
            data-app-modal=""
            aria-labelledby={`${popupId}-heading`}
            aria-describedby={`${popupId}-text`}
            initialFocus={initialFocus}
            finalFocus={() => {
              const next = tryTarget.current ?? button;
              tryTarget.current = null;
              return next;
            }}
            onKeyDown={(event) => {
              if (state.kind !== "step") return;
              if (event.key === "ArrowRight") go(state.index + 1);
              else if (event.key === "ArrowLeft") go(state.index - 1);
              else return;
              event.preventDefault();
            }}
            className={({ transitionStatus }) =>
              stylex.props(
                surfaces.popup,
                surfaces.popupMotion,
                styles.popup,
                transitionHidden(transitionStatus) && surfaces.popupHidden,
              ).className
            }
          >
            <p role="status" {...stylex.props(styles.srOnly)}>
              {step &&
                state.kind === "step" &&
                t(locale, "helpStepStatus", {
                  title: step.title,
                  index: state.index + 1,
                  total: help.items.length,
                  body: step.body,
                })}
            </p>
            {state.kind === "step" && step ? (
              <Step
                help={help}
                index={state.index}
                focusRef={focusFirst}
                onGo={go}
                onList={() => onChange({ kind: "list", from: state.index })}
                onTry={
                  target && firstControl(target)
                    ? () => {
                        tryTarget.current = firstControl(target);
                        onChange(helpClosed);
                      }
                    : null
                }
                onDone={() => onChange(helpClosed)}
              />
            ) : (
              <List
                help={help}
                from={state.kind === "list" ? state.from : undefined}
                focusRef={focusFirst}
                onShow={go}
              />
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Head({ children }: { children: ReactNode }) {
  const locale = useLocale();
  return (
    <div {...stylex.props(styles.head)}>
      <h2 id={`${popupId}-heading`} {...stylex.props(styles.heading)}>
        {children}
      </h2>
      <Popover.Close aria-label={t(locale, "helpClose")} {...stylex.props(styles.close)}>
        <XIcon size={16} aria-hidden="true" />
      </Popover.Close>
    </div>
  );
}

function List({
  help,
  from,
  focusRef,
  onShow,
}: {
  help: ViewHelp;
  from: number | undefined;
  focusRef: RefObject<HTMLButtonElement | null>;
  onShow: (index: number) => void;
}) {
  const locale = useLocale();
  const focused = from ?? 0;
  return (
    <>
      <Head>{help.heading}</Head>
      <p id={`${popupId}-text`} {...stylex.props(styles.muted)}>
        {help.overview}
      </p>
      <ul {...stylex.props(styles.list)}>
        {help.items.map((item, index) => (
          <li key={item.anchor} {...stylex.props(styles.item)}>
            <span {...stylex.props(styles.itemTitle)}>{item.title}</span>
            <button
              ref={index === focused ? focusRef : undefined}
              type="button"
              aria-label={t(locale, "helpShowMeLabel", { title: item.title })}
              // VoiceOver reads the button help opens on, not the dialog's description.
              aria-describedby={index === focused ? `${popupId}-text` : undefined}
              onClick={() => onShow(index)}
              {...stylex.props(styles.small, surfaces.control)}
            >
              {t(locale, "helpShowMe")}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Step({
  help,
  index,
  focusRef,
  onGo,
  onList,
  onTry,
  onDone,
}: {
  help: ViewHelp;
  index: number;
  focusRef: RefObject<HTMLButtonElement | null>;
  onGo: (index: number) => void;
  onList: () => void;
  onTry: (() => void) | null;
  onDone: () => void;
}) {
  const locale = useLocale();
  const item = help.items[index]!;
  const last = index === help.items.length - 1;
  return (
    <>
      <Head>{item.title}</Head>
      <p id={`${popupId}-text`} {...stylex.props(styles.muted)}>
        {item.body}
      </p>
      <div {...stylex.props(styles.footer)}>
        <Button variant="text" onClick={onList}>
          {t(locale, "helpAllTips")}
        </Button>
        <span {...stylex.props(styles.count)}>
          {t(locale, "helpStepCount", { index: index + 1, total: help.items.length })}
        </span>
        {onTry && (
          <Button variant="text" onClick={onTry}>
            {t(locale, "helpTryIt")}
          </Button>
        )}
        {index > 0 && (
          <button
            type="button"
            aria-label={t(locale, "helpBack")}
            onClick={() => onGo(index - 1)}
            {...stylex.props(styles.small, surfaces.control)}
          >
            <ArrowLeftIcon size={14} aria-hidden="true" />
          </button>
        )}
        <button
          ref={focusRef}
          type="button"
          onClick={last ? onDone : () => onGo(index + 1)}
          {...stylex.props(styles.small, styles.primary)}
        >
          {t(locale, last ? "helpDone" : "helpNext")}
          {!last && <ArrowRightIcon size={14} aria-hidden="true" />}
        </button>
      </div>
    </>
  );
}
