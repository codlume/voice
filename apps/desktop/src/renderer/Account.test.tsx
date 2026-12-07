// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import type { AccountState } from "../shared/api.ts";
import { AccountSettings } from "./Account.tsx";
import { fakeMeetingsMain } from "./testing/meetingsFake.ts";
import { sampleMeetings } from "./testing/meetingsFixtures.ts";
import { fixtureText } from "../shared/testing/ui-text.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

const ada = {
  id: "ada",
  name: "Ada Lovelace",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
};

async function render(
  account: AccountState,
  { signInGate = false, recording = false }: { signInGate?: boolean; recording?: boolean } = {},
) {
  const api = {
    getSnapshot: vi.fn(),
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    submitSignInCode: vi.fn(async () => {}),
    updateAccountName: vi.fn(async () => {}),
    ...fakeMeetingsMain(sampleMeetings({ recording })).api,
  };
  (window as unknown as { voice: unknown }).voice = api;
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root?.render(<AccountSettings account={account} signInGate={signInGate} />),
  );
  return { host, api };
}

const button = (host: HTMLElement, name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (el) => (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
  );

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

describe("account settings", () => {
  test("unavailable accounts show the reason and no way to sign in", async () => {
    const { host } = await render({
      kind: "unavailable",
      reason: fixtureText("Set VOICE_API_URL to sign in."),
    });

    expect(host.querySelector("h2")?.textContent).toBe("Accounts are unavailable");
    expect(host.textContent).toContain("Set VOICE_API_URL to sign in.");
    expect(host.querySelector("#setting-sign-in")).toBeNull();
    expect(host.querySelector("button")).toBeNull();
  });

  test("restoring a stored sign-in says so and offers no sign-in", async () => {
    const { host } = await render({ kind: "restoring" });

    expect(host.querySelector('[role="status"]')?.textContent).toContain("Checking your sign-in");
    expect(host.querySelector("#setting-sign-in")).toBeNull();
    expect(host.querySelector("button")).toBeNull();
  });

  test("signed out offers Google sign-in", async () => {
    const { host, api } = await render({ kind: "signedOut" });

    const signIn = host.querySelector<HTMLButtonElement>("#setting-sign-in");
    expect(signIn?.textContent).toBe("Sign in with Google");
    await act(async () => signIn?.click());
    expect(api.signIn).toHaveBeenCalledOnce();
  });

  test("a pasted code is sent with Enter", async () => {
    const { host, api } = await render({ kind: "signingIn", purpose: "signIn", phase: "browser" });
    expect(host.querySelector("#setting-sign-in-code")).toBeNull();

    await act(async () => button(host, "Paste a code instead")?.click());
    const code = host.querySelector<HTMLInputElement>("#setting-sign-in-code");
    expect(code?.getAttribute("aria-label")).toBe("Sign-in code");
    expect(document.activeElement).toBe(code);

    await type(code!, "  the-code-from-the-browser  ");
    await act(async () =>
      code?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })),
    );
    expect(api.submitSignInCode).toHaveBeenCalledWith("the-code-from-the-browser");
  });

  test("signed in shows the name, keeps the email hidden, and saves an edited name", async () => {
    const { host, api } = await render({ kind: "signedIn", ...ada });

    expect(host.textContent).toContain("Ada Lovelace");
    expect(host.textContent).not.toContain("ada@example.com");
    for (const id of ["first-name", "last-name", "save-name", "sign-out", "delete-account"])
      expect(host.querySelector(`#setting-${id}`), id).not.toBeNull();
    expect(button(host, "Delete account")?.id).toBe("setting-delete-account");

    await act(async () => button(host, "Show email")?.click());
    expect(host.textContent).toContain("ada@example.com");

    const save = host.querySelector<HTMLButtonElement>("#setting-save-name")!;
    expect(save.disabled).toBe(true);
    await type(host.querySelector<HTMLInputElement>("#setting-first-name")!, " Augusta ");
    expect(save.disabled).toBe(false);
    await act(async () => save.click());
    expect(api.updateAccountName).toHaveBeenCalledWith({
      firstName: "Augusta",
      lastName: "Lovelace",
    });
  });
});

const confirm = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
const inDialog = (name: string) =>
  [...(confirm()?.querySelectorAll("button") ?? [])].find((el) => el.textContent === name);

describe("signing out", () => {
  const signedIn: AccountState = { kind: "signedIn", ...ada };

  test("signs out at once while the sign-in gate is off", async () => {
    const { host, api } = await render(signedIn);

    await act(async () => button(host, "Sign out")?.click());

    expect(confirm()).toBeNull();
    expect(api.signOut).toHaveBeenCalledOnce();
  });

  test("asks first while the sign-in gate is on, since signing out locks Voice", async () => {
    const { host, api } = await render(signedIn, { signInGate: true });

    await act(async () => button(host, "Sign out")?.click());

    expect(api.signOut).not.toHaveBeenCalled();
    expect(confirm()?.textContent).toContain("Sign out of Voice?");
    expect(confirm()?.textContent).toContain(
      "You'll need to sign in again to dictate. Your settings and history stay on this Mac.",
    );
    expect(confirm()?.textContent).not.toContain("Your meeting keeps recording");
    expect(inDialog("Cancel")).toBeDefined();

    await act(async () => inDialog("Sign out")?.click());
    expect(api.signOut).toHaveBeenCalledOnce();
  });

  test("cancelling keeps the user signed in", async () => {
    const { host, api } = await render(signedIn, { signInGate: true });

    await act(async () => button(host, "Sign out")?.click());
    const cancel = inDialog("Cancel");
    expect(cancel).toBeDefined();
    await act(async () => cancel?.click());

    expect(api.signOut).not.toHaveBeenCalled();
  });

  test("warns that a live meeting keeps recording", async () => {
    const { host } = await render(signedIn, { signInGate: true, recording: true });

    await act(async () => button(host, "Sign out")?.click());

    expect(confirm()?.textContent).toContain("Your meeting keeps recording until you stop it.");
  });
});
