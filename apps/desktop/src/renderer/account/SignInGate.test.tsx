// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import type { AccountState, HubApi, Hotkey } from "../../shared/api.ts";
import { DEFAULT_MEETING_SHORTCUT } from "../../shared/meetings.ts";
import { gateScreen, SignInGate, type GateScreen } from "./SignInGate.tsx";
import { fixtureText } from "../../shared/testing/ui-text.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const signedOut: AccountState = { kind: "signedOut" };
const waiting: AccountState = { kind: "signingIn", purpose: "signIn", phase: "browser" };
const finishing: AccountState = { kind: "signingIn", purpose: "signIn", phase: "finishing" };
const failed = (reason: "browser" | "offline" | "rejected" | "sessionEnded", message = "") =>
  ({ kind: "error", reason, message: fixtureText(message) }) satisfies AccountState;
const malformed = "Paste the whole code shown in the browser.";

let root: Root | null = null;
let api: Pick<
  HubApi,
  "signIn" | "cancelSignIn" | "submitSignInCode" | "dismissAccountError" | "toggleMeeting"
> & {
  getSnapshot: () => void;
};

beforeEach(() => {
  api = {
    getSnapshot: vi.fn(),
    signIn: vi.fn(async () => {}),
    cancelSignIn: vi.fn(async () => {}),
    submitSignInCode: vi.fn(async () => {}),
    dismissAccountError: vi.fn(async () => {}),
    toggleMeeting: vi.fn(async () => ({ kind: "signInRequired" }) as const),
  };
  (window as unknown as { voice: unknown }).voice = api;
  document.title = "Voice";
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.replaceChildren();
});

async function render(account: AccountState, hotkey: Hotkey = "fn") {
  if (!root) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  }
  await act(async () =>
    root?.render(
      <SignInGate account={account} hotkey={hotkey} meetingShortcut={DEFAULT_MEETING_SHORTCUT} />,
    ),
  );
}

// What a screen reader reaches: aria-hidden subtrees such as the art drop out.
function readable(node: Node): string {
  if (node instanceof Element && node.getAttribute("aria-hidden") === "true") return "";
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  return [...node.childNodes].map(readable).join(" ");
}

const heading = () => document.querySelector("h1")?.textContent;
const buttons = () =>
  [...document.querySelectorAll("button")].map((node) => node.textContent?.trim());
const button = (name: string) => {
  const found = [...document.querySelectorAll("button")].find(
    (node) => node.textContent?.trim() === name,
  );
  if (!found) throw new Error(`no button "${name}" in ${JSON.stringify(buttons())}`);
  return found;
};
const click = (name: string) => act(async () => button(name).click());
const status = () => document.querySelector('[role="status"]')?.textContent ?? "";
const alert = () => document.querySelector('[role="alert"]')?.textContent ?? null;
const codeField = () => document.querySelector<HTMLInputElement>("input");
const press = (key: string, target: EventTarget = document.activeElement ?? document.body) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("gateScreen", () => {
  const cases: [string, AccountState, boolean, GateScreen][] = [
    ["signed out", signedOut, false, { kind: "welcome" }],
    ["signed out, pasting", signedOut, true, { kind: "pasteCode" }],
    ["waiting on the browser", waiting, false, { kind: "waiting" }],
    ["waiting on the browser, pasting", waiting, true, { kind: "pasteCode" }],
    ["finishing", finishing, false, { kind: "finishing" }],
    ["finishing, pasting", finishing, true, { kind: "finishing" }],
    [
      "the browser did not open",
      failed("browser", "No browser"),
      true,
      { kind: "startFailed", message: "No browser" },
    ],
    [
      "the server refused",
      failed("rejected", "Code expired"),
      false,
      { kind: "startFailed", message: "Code expired" },
    ],
    ["offline", failed("offline", "Offline"), true, { kind: "offline" }],
    ["the session ended", failed("sessionEnded", "Ended"), false, { kind: "sessionEnded" }],
    // Open access never shows the gate; a stale snapshot still lands somewhere sensible.
    ["restoring", { kind: "restoring" }, true, { kind: "finishing" }],
    [
      "unavailable",
      { kind: "unavailable", reason: fixtureText("No API") },
      false,
      { kind: "welcome" },
    ],
    [
      "signed in",
      { kind: "signedIn", id: "a", name: "A", firstName: "A", lastName: "", email: "a@x.io" },
      true,
      { kind: "finishing" },
    ],
  ];
  test.each(cases)("%s", (_, account, pasteOpen, screen) => {
    expect(gateScreen(account, pasteOpen, false)).toEqual(screen);
  });

  test.each<[string, AccountState, boolean, GateScreen]>([
    ["signed out after an attempt", signedOut, false, { kind: "welcomeAfterAttempt" }],
    ["signed out after an attempt, pasting", signedOut, true, { kind: "pasteCode" }],
    ["waiting on the browser again", waiting, false, { kind: "waiting" }],
    [
      "unavailable after an attempt",
      { kind: "unavailable", reason: fixtureText("No API") },
      false,
      {
        kind: "welcome",
      },
    ],
  ])("%s", (_, account, pasteOpen, screen) => {
    expect(gateScreen(account, pasteOpen, true)).toEqual(screen);
  });
});

describe("the sign-in gate", () => {
  test("welcomes a signed-out user and starts Google sign-in from the focused button", async () => {
    await render(signedOut, "rightOption");

    expect(heading()).toBe("Welcome to Voice");
    const text = readable(document.body);
    expect(text).toContain("Sign in to start dictating.");
    expect(text).toContain("New to Voice? Continuing with Google creates your account.");
    expect(text).toContain("Voice receives your name, email and profile picture from Google.");
    expect(buttons()).toEqual(["Continue with Google"]);
    expect(document.activeElement).toBe(button("Continue with Google"));
    expect(status()).toBe("");

    await click("Continue with Google");
    expect(api.signIn).toHaveBeenCalledOnce();
  });

  test("shows the art with the user's own dictation shortcut, hidden from screen readers", async () => {
    await render(signedOut, "rightOption");

    const art = [...document.querySelectorAll('[aria-hidden="true"]')].find((node) =>
      node.textContent?.includes("Say it once."),
    );
    expect(art?.textContent).toContain("Say it once. It's already typed.");
    expect(art?.textContent).toContain(
      "Hold Right Option, speak, and let go. Voice types your words into whatever app you are using.",
    );
    expect(readable(document.body)).not.toContain("Say it once.");
  });

  test("titles the window while it shows and restores the title after", async () => {
    await render(signedOut);
    expect(document.title).toBe("Voice – Sign in");

    act(() => root?.unmount());
    root = null;
    expect(document.title).toBe("Voice");
  });

  test("while the browser is open, announces it and offers a code or a way out", async () => {
    await render(signedOut);
    await render(waiting);

    expect(heading()).toBe("Finish signing in in your browser");
    expect(readable(document.body)).toContain("Choose your Google account, then click Open Voice.");
    expect(status()).toContain("Finish signing in in your browser");
    expect(buttons()).toEqual(["Paste a code instead", "Cancel sign-in"]);
    expect(document.activeElement).toBe(button("Paste a code instead"));

    await click("Cancel sign-in");
    expect(api.cancelSignIn).toHaveBeenCalledOnce();
  });

  test("Esc cancels the sign-in in the browser", async () => {
    await render(waiting);

    await press("Escape");
    expect(api.cancelSignIn).toHaveBeenCalledOnce();
  });

  // The helper's tap stands down while a Voice window has focus, so the gate passes the press on
  // and main answers with the sign-in notice.
  test("the meeting shortcut still reaches main while the gate shows", async () => {
    await render(signedOut);

    await act(async () => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "µ", code: "KeyM", altKey: true, bubbles: true }),
      );
    });
    expect(api.toggleMeeting).toHaveBeenCalledOnce();
  });

  test("Esc does nothing on the welcome screen", async () => {
    await render(signedOut);

    await press("Escape");
    expect(api.cancelSignIn).not.toHaveBeenCalled();
  });

  test("a pasted code is sent with Enter from the focused field", async () => {
    await render(waiting);
    await click("Paste a code instead");

    const field = codeField()!;
    expect(document.activeElement).toBe(field);
    expect(document.querySelector(`label[for="${field.id}"]`)?.textContent).toBe("Sign-in code");
    expect(field.placeholder).toBe("Paste the code from the browser");
    expect(button("Continue").disabled).toBe(true);
    expect(buttons()).toEqual(["Continue", "Cancel sign-in"]);

    await type(field, "  the-code-from-the-browser  ");
    expect(button("Continue").disabled).toBe(false);
    await press("Enter", field);
    expect(api.submitSignInCode).toHaveBeenCalledWith("the-code-from-the-browser");
  });

  test("a malformed code shows main's reason under the field", async () => {
    api.submitSignInCode = vi.fn(async () => {
      throw new Error(`Error invoking remote method 'voice:submitSignInCode': Error: ${malformed}`);
    });
    await render(waiting);
    await click("Paste a code instead");

    await type(codeField()!, "nope");
    await click("Continue");

    expect(alert()).toBe(malformed);
    expect(codeField()?.getAttribute("aria-invalid")).toBe("true");
    expect(heading()).toBe("Sign-in code");
  });

  test("once an attempt ends without signing in, the welcome screen offers a code", async () => {
    await render(signedOut);
    await render(waiting);
    await render(signedOut);

    expect(heading()).toBe("Welcome to Voice");
    expect(buttons()).toEqual(["Continue with Google", "Paste a code instead"]);
    expect(document.activeElement).toBe(button("Continue with Google"));
  });

  test("a dismissed failed start returns to a welcome screen that offers a code", async () => {
    await render(signedOut);
    await render(waiting);
    await render(failed("browser", "Could not open your browser."));
    await click("Dismiss");
    await render(signedOut);

    expect(buttons()).toEqual(["Continue with Google", "Paste a code instead"]);
  });

  test("a gate that opens on a failed start offers a code once it is dismissed", async () => {
    await render(failed("rejected", "Code expired"));
    await render(signedOut);

    expect(buttons()).toEqual(["Continue with Google", "Paste a code instead"]);
  });

  test("pasting a code from the welcome screen starts sign-in, since a code needs an attempt", async () => {
    await render(waiting);
    await render(signedOut);
    await click("Paste a code instead");

    expect(api.signIn).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(codeField());

    // Main publishes the attempt; the form stays open.
    await render(waiting);
    expect(document.activeElement).toBe(codeField());
    expect(heading()).toBe("Sign-in code");
  });

  test("Esc on the code form cancels the sign-in and returns to the welcome screen", async () => {
    await render(waiting);
    await click("Paste a code instead");

    await press("Escape");
    expect(api.cancelSignIn).toHaveBeenCalledOnce();
    await render(signedOut);
    expect(heading()).toBe("Welcome to Voice");
    expect(document.activeElement).toBe(button("Continue with Google"));
  });

  test("the code form closes when the attempt ends on its own", async () => {
    await render(waiting);
    await click("Paste a code instead");

    await render(signedOut);
    expect(heading()).toBe("Welcome to Voice");
  });

  test("checking the code shows a busy state with nothing to press", async () => {
    await render(finishing);

    expect(heading()).toBe("Checking your sign-in");
    expect(buttons()).toEqual([]);
    expect(status()).toContain("Checking your sign-in");
  });

  test.each(["browser", "rejected"] as const)(
    "a failed start (%s) shows main's reason, then retries or dismisses",
    async (reason) => {
      await render(waiting);
      await render(failed(reason, "Could not open your browser."));

      expect(heading()).toBe("Could not start signing in.");
      expect(readable(document.body)).toContain("Could not open your browser.");
      expect(status()).toContain("Could not open your browser.");
      expect(buttons()).toEqual(["Retry", "Dismiss"]);
      expect(document.activeElement).toBe(button("Retry"));

      await click("Retry");
      expect(api.signIn).toHaveBeenCalledOnce();
      await click("Dismiss");
      expect(api.dismissAccountError).toHaveBeenCalledOnce();
    },
  );

  test("offline asks for a connection and retries", async () => {
    await render(failed("offline", "fetch failed"));

    expect(heading()).toBe("You're offline");
    expect(readable(document.body)).toContain("Connect to the internet to sign in.");
    expect(readable(document.body)).not.toContain("fetch failed");
    expect(buttons()).toEqual(["Retry"]);
    expect(document.activeElement).toBe(button("Retry"));

    await click("Retry");
    expect(api.signIn).toHaveBeenCalledOnce();
  });

  test("an ended session asks to sign in again", async () => {
    await render(failed("sessionEnded", "Your sign-in expired or was revoked."));

    expect(heading()).toBe("Your session ended");
    expect(readable(document.body)).toContain("Sign in again to keep using Voice.");
    expect(status()).toContain("Your session ended");
    expect(buttons()).toEqual(["Sign in again"]);

    await click("Sign in again");
    expect(api.signIn).toHaveBeenCalledOnce();
  });

  test("a failed action shows its reason as an alert", async () => {
    api.signIn = vi.fn(async () => {
      throw new Error("Error invoking remote method 'voice:signIn': Error: Voice is restarting.");
    });
    await render(signedOut);

    await click("Continue with Google");
    expect(alert()).toBe("Voice is restarting.");
  });
});
