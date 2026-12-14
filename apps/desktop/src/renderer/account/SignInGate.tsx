import * as stylex from "@stylexjs/stylex";
import { Fragment, useEffect, useEffectEvent, useId, useState } from "react";

import iconUrl from "../../../build/icon.svg";
import type { AccountState, Hotkey, Settings } from "../../shared/api.ts";
import { t, type PlainMessageKey } from "../../shared/i18n/catalog.ts";
import { TITLEBAR_HEIGHT } from "../../shared/titlebar.ts";
import { a11y } from "../a11y.ts";
import { AvatarSpinner } from "../Avatar.tsx";
import { GoogleIcon } from "../Icons.tsx";
import { useLocale } from "../locale.tsx";
import { rethrowUncaught } from "../rethrowUncaught.ts";
import { useMeetingShortcut } from "../shortcuts.ts";
import { color, elevation, font, leading, motion, space, text } from "../tokens.stylex.ts";
import { useAction } from "../useAction.ts";
import { hubApi } from "../voice.ts";
import { SignInArt } from "./SignInArt.tsx";

export type GateScreen =
  | { kind: "welcome" }
  | { kind: "welcomeAfterAttempt" }
  | { kind: "waiting" }
  | { kind: "pasteCode" }
  | { kind: "finishing" }
  | { kind: "startFailed"; message: string }
  | { kind: "offline" }
  | { kind: "sessionEnded" };

/** `pasteOpen` is the code form, which only exists before main has a code to check. */
export function gateScreen(
  account: AccountState,
  pasteOpen: boolean,
  attempted: boolean,
): GateScreen {
  switch (account.kind) {
    case "signedOut":
      if (pasteOpen) return { kind: "pasteCode" };
      return attempted ? { kind: "welcomeAfterAttempt" } : { kind: "welcome" };
    case "signingIn":
      if (account.phase === "finishing") return { kind: "finishing" };
      return pasteOpen ? { kind: "pasteCode" } : { kind: "waiting" };
    // Open access never shows the gate. If a stale snapshot does, these are the nearest screens.
    case "unavailable":
      return { kind: "welcome" };
    case "restoring":
    case "signedIn":
      return { kind: "finishing" };
    case "error":
      switch (account.reason) {
        case "browser":
        case "rejected":
          return { kind: "startFailed", message: account.message };
        case "offline":
          return { kind: "offline" };
        case "sessionEnded":
          return { kind: "sessionEnded" };
      }
  }
}

type GateAction = "signIn" | "paste" | "submit" | "cancel" | "dismiss";

type Control = {
  action: GateAction;
  label: PlainMessageKey;
  look: "primary" | "secondary" | "link";
  google?: true;
};

type ScreenView = {
  title: PlainMessageKey;
  detail: PlainMessageKey | null;
  /** Under the first control. */
  hint?: PlainMessageKey;
  /** Read out through the status region when the screen appears. */
  announce: boolean;
  busy?: true;
  codeField?: true;
  /** The first takes focus, and a `cancel` control also answers Esc. */
  controls: readonly Control[];
};

const welcome = {
  title: "account.gateWelcomeTitle",
  detail: "account.gateWelcomeDetail",
  hint: "account.gateNewAccount",
  announce: false,
} as const;
const continueWithGoogle: Control = {
  action: "signIn",
  label: "account.continueWithGoogle",
  look: "primary",
  google: true,
};

const screens: Record<GateScreen["kind"], ScreenView> = {
  welcome: { ...welcome, controls: [continueWithGoogle] },
  welcomeAfterAttempt: {
    ...welcome,
    controls: [
      continueWithGoogle,
      { action: "paste", label: "account.pasteCodeInstead", look: "link" },
    ],
  },
  waiting: {
    title: "account.finishSigningIn",
    detail: "account.signingInDetail",
    announce: true,
    controls: [
      { action: "paste", label: "account.pasteCodeInstead", look: "secondary" },
      { action: "cancel", label: "account.cancelSignIn", look: "link" },
    ],
  },
  pasteCode: {
    title: "account.signInCode",
    detail: null,
    announce: false,
    codeField: true,
    controls: [
      { action: "submit", label: "account.continue", look: "primary" },
      { action: "cancel", label: "account.cancelSignIn", look: "link" },
    ],
  },
  finishing: {
    title: "account.restoringTitle",
    detail: null,
    announce: true,
    busy: true,
    controls: [],
  },
  startFailed: {
    title: "account.signInFailed",
    detail: null,
    announce: true,
    controls: [
      { action: "signIn", label: "account.retry", look: "primary" },
      { action: "dismiss", label: "account.dismiss", look: "secondary" },
    ],
  },
  offline: {
    title: "account.gateOfflineTitle",
    detail: "account.gateOfflineDetail",
    announce: true,
    controls: [{ action: "signIn", label: "account.retry", look: "primary" }],
  },
  sessionEnded: {
    title: "account.gateSessionEndedTitle",
    detail: "account.gateSessionEndedDetail",
    announce: true,
    controls: [{ action: "signIn", label: "account.signInAgain", look: "primary" }],
  },
};

const narrow = "@media (max-width: 899.98px)";
const artInset = 16;
const controlHeight = 44;
const controlRadius = 10;

const styles = stylex.create({
  window: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: { default: "minmax(0, 1fr) minmax(0, 1fr)", [narrow]: "minmax(0, 1fr)" },
    gridTemplateRows: "minmax(0, 1fr)",
    height: "100vh",
    backgroundColor: { default: color.card, [motion.dark]: color.background },
    color: color.foreground,
    fontFamily: font.sans,
    fontSize: text.sm,
    lineHeight: leading.sm,
    WebkitFontSmoothing: "antialiased",
  },
  // The hub hides the native title bar, so the gate keeps a strip to drag the window by.
  drag: { position: "absolute", top: 0, insetInline: 0, WebkitAppRegion: "drag" },
  // Dynamic because StyleX reads imported constants only from .stylex files, and main shares
  // TITLEBAR_HEIGHT.
  titlebarHeight: (height: number) => ({ height }),
  belowTitlebar: (titlebarHeight: number) => ({ marginTop: titlebarHeight }),
  art: { minHeight: 0, padding: artInset, display: { default: "block", [narrow]: "none" } },
  // Scrolls below the drag strip, so a short window never clips the form or hides it under the strip.
  side: {
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    overflowY: "auto",
    paddingInline: space.base,
    paddingBottom: space.base,
  },
  // Auto margins centre the column and fall to zero when it overflows, so its top stays reachable.
  column: {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    maxWidth: 360,
    margin: "auto",
    paddingBlock: space.base,
    textAlign: "center",
  },
  logo: {
    alignSelf: "center",
    width: 48,
    height: 48,
    marginBottom: space.lg,
    borderRadius: 12,
    boxShadow: `0 0 0 1px ${color.border}, ${elevation.xs}`,
  },
  title: {
    margin: 0,
    fontFamily: font.serif,
    fontSize: 30,
    fontWeight: 400,
    lineHeight: 1.15,
    letterSpacing: "-0.02em",
    textWrap: "balance",
  },
  detail: {
    marginTop: space.sm,
    marginBottom: 0,
    color: color.mutedForeground,
    fontSize: 15,
    lineHeight: "22px",
    overflowWrap: "anywhere",
  },
  field: {
    width: "100%",
    height: controlHeight,
    marginTop: space.lg,
    paddingInline: 14,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: color.input,
    borderRadius: controlRadius,
    backgroundColor: color.control,
    color: color.foreground,
    fontFamily: font.sans,
    fontSize: text.sm,
    textAlign: "left",
    "::placeholder": { color: color.mutedForeground },
  },
  fieldInvalid: { borderColor: color.error },
  spinner: { alignSelf: "center", marginTop: space.lg },
  error: {
    marginTop: space.md,
    marginBottom: 0,
    color: color.errorForeground,
    overflowWrap: "anywhere",
  },
  controls: { display: "flex", flexDirection: "column", gap: space.md, marginTop: space.lg },
  hint: { margin: 0, color: color.mutedForeground, fontSize: text.xs, lineHeight: leading.xs },
  button: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: controlHeight,
    paddingInline: space.base,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "transparent",
    borderRadius: controlRadius,
    fontFamily: "inherit",
    fontSize: 15,
    fontWeight: 500,
    lineHeight: leading.sm,
    cursor: { default: "pointer", ":disabled": "default" },
    opacity: { default: 1, ":disabled": 0.6 },
    // Outside the control: an inside ring would vanish on the near-black primary fill.
    outlineOffset: 2,
    transitionProperty: "background-color, color",
    transitionDuration: { default: motion.base, [motion.reduced]: "0s" },
  },
  // Near-black in light, inverted in dark.
  primary: {
    backgroundColor: {
      default: color.foreground,
      ":hover": `color-mix(in srgb, ${color.foreground} 86%, ${color.background})`,
    },
    color: color.background,
  },
  secondary: {
    borderColor: color.input,
    backgroundColor: { default: "transparent", ":hover": color.accent },
    color: color.foreground,
  },
  link: {
    alignSelf: "center",
    height: "auto",
    paddingBlock: 2,
    paddingInline: space.xxs,
    borderWidth: 0,
    borderRadius: 4,
    backgroundColor: "transparent",
    color: { default: color.mutedForeground, ":hover": color.foreground },
    fontSize: text.sm,
    textDecoration: { default: "none", ":hover": "underline" },
    textUnderlineOffset: 3,
  },
  footer: {
    marginTop: space.lg,
    marginBottom: 0,
    color: color.mutedForeground,
    fontSize: text.xs,
    lineHeight: leading.xs,
  },
});

function useWindowTitle(title: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);
}

/** Replaces the hub while access is locked. Every action goes to main; nothing here signs in. */
export function SignInGate({
  account,
  hotkey,
  meetingShortcut,
}: {
  account: AccountState;
  hotkey: Hotkey;
  meetingShortcut: Settings["meetingShortcut"];
}) {
  const locale = useLocale();
  // Main refuses the start and shows the sign-in notice on the pill.
  useMeetingShortcut(meetingShortcut, () => {
    hubApi().toggleMeeting().catch(rethrowUncaught);
  });
  const { pending, error, run, clearError } = useAction();
  const [pasteOpen, setPasteOpen] = useState(false);
  const [code, setCode] = useState("");
  const attempting = account.kind === "signingIn" || account.kind === "error";
  const [attempted, setAttempted] = useState(attempting);
  // The code form belongs to one attempt in the browser, so any other change of state closes it.
  const settled = gateScreen(account, false, attempted).kind;
  const [shownSettled, setShownSettled] = useState(settled);
  if (settled !== shownSettled) {
    setShownSettled(settled);
    clearError();
    if (settled !== "waiting") setPasteOpen(false);
    if (attempting) setAttempted(true);
  }
  const screen = gateScreen(account, pasteOpen, attempted);
  const view = screens[screen.kind];
  const title = t(locale, view.title);
  const detail =
    screen.kind === "startFailed" ? screen.message : view.detail && t(locale, view.detail);
  const codeId = useId();
  const errorId = useId();
  useWindowTitle(t(locale, "account.gateWindowTitle"));

  const signIn = () => {
    if (!pending) void run(() => hubApi().signIn(), t(locale, "account.signInFailed"));
  };
  const perform: Record<GateAction, () => void> = {
    signIn,
    paste: () => {
      clearError();
      setCode("");
      setPasteOpen(true);
      // The browser shows the code, and main refuses one without an attempt.
      if (account.kind === "signedOut") signIn();
    },
    submit: () => {
      const pasted = code.trim();
      if (!pasted || pending) return;
      void run(() => hubApi().submitSignInCode(pasted), t(locale, "account.checkCodeFailed"));
    },
    // Closes the form once main has ended the attempt, so the waiting screen never flashes.
    cancel: () => {
      void run(
        async () => {
          await hubApi().cancelSignIn();
          setPasteOpen(false);
        },
        t(locale, "account.cancelSignInFailed"),
      );
    },
    dismiss: () => {
      if (!pending) {
        void run(() => hubApi().dismissAccountError(), t(locale, "account.dismissErrorFailed"));
      }
    },
  };

  const cancels = view.controls.some(({ action }) => action === "cancel");
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.isComposing || event.defaultPrevented || !cancels) return;
    event.preventDefault();
    perform.cancel();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <div {...stylex.props(styles.window)}>
      <div
        data-drag-region
        {...stylex.props(styles.drag, styles.titlebarHeight(TITLEBAR_HEIGHT))}
      />
      <div {...stylex.props(styles.art)}>
        <SignInArt hotkey={hotkey} />
      </div>
      <main {...stylex.props(styles.side, styles.belowTitlebar(TITLEBAR_HEIGHT))}>
        {/* Keyed so each screen mounts fresh and its first control takes focus. */}
        <div key={screen.kind} {...stylex.props(styles.column)}>
          <img src={iconUrl} alt="" draggable={false} {...stylex.props(styles.logo)} />
          <h1 {...stylex.props(styles.title)}>
            {view.codeField ? <label htmlFor={codeId}>{title}</label> : title}
          </h1>
          {detail && <p {...stylex.props(styles.detail)}>{detail}</p>}
          {view.codeField && (
            <input
              id={codeId}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              placeholder={t(locale, "account.signInCodePlaceholder")}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                clearError();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) perform.submit();
              }}
              {...stylex.props(styles.field, error !== "" && styles.fieldInvalid)}
            />
          )}
          {view.busy && (
            <span {...stylex.props(styles.spinner)}>
              <AvatarSpinner size={40} />
            </span>
          )}
          {error && (
            <p id={errorId} role="alert" {...stylex.props(styles.error)}>
              {error}
            </p>
          )}
          {view.controls.length > 0 && (
            <div {...stylex.props(styles.controls)}>
              {view.controls.map(({ action, label, look, google }, index) => (
                <Fragment key={action}>
                  <button
                    type="button"
                    autoFocus={index === 0 && !view.codeField}
                    disabled={action === "submit" && !code.trim()}
                    onClick={perform[action]}
                    {...stylex.props(styles.button, styles[look])}
                  >
                    {google && <GoogleIcon width={18} height={18} />}
                    {t(locale, label)}
                  </button>
                  {index === 0 && view.hint && (
                    <p {...stylex.props(styles.hint)}>{t(locale, view.hint)}</p>
                  )}
                </Fragment>
              ))}
            </div>
          )}
          <p {...stylex.props(styles.footer)}>{t(locale, "account.gateGoogleData")}</p>
        </div>
      </main>
      <div role="status" aria-live="polite" {...stylex.props(a11y.visuallyHidden)}>
        {view.announce && (
          <>
            <p>{title}</p>
            {detail && <p>{detail}</p>}
          </>
        )}
      </div>
    </div>
  );
}
