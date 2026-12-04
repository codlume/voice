import { readFileSync } from "node:fs";
import * as NodePath from "node:path";

import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { parse } from "yaml";

import { VOICE_URL_SCHEME } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";
import {
  API_URLS,
  AUTH_SESSION_CHECK_INTERVAL_MS,
  SIGN_IN_ERRORS,
  SIGN_IN_TIMEOUT_MS,
  callbackUrlFromArgv,
  parseCallbackUrl,
  parseSignInCode,
  resolveApiUrl,
} from "./account.ts";
import { whenIdle } from "./activity.ts";
import { createDictation } from "./dictation.ts";
import type { HelperCommand } from "./protocol.ts";
import {
  API_URL,
  CODE,
  SECOND_CODE,
  USER,
  callbackUrl,
  encode,
  expectNoSecrets,
  flush,
  harness,
  restore,
  refresh,
  signedIn,
  startSignIn,
  withStoredAuthSession,
} from "./account.test-harness.ts";
import { idle } from "./session.ts";
import { noAutoApply } from "./testing/no-auto-apply.ts";

describe("resolveApiUrl", () => {
  const release = { channel: "nightly" as const, updateUrl: "https://downloads.example.com" };

  test("a development build reads VOICE_API_URL only", () => {
    expect(
      resolveApiUrl({
        development: true,
        release,
        env: { VOICE_API_URL: "http://localhost:8787/" },
      }),
    ).toBe("http://localhost:8787");
    expect(resolveApiUrl({ development: true, release, env: {} })).toBeNull();
    expect(
      resolveApiUrl({ development: true, release: null, env: { VOICE_API_URL: "" } }),
    ).toBeNull();
    for (const value of [
      "localhost:8787",
      "ftp://localhost:8787",
      "http://user:secret@localhost:8787",
      "http://localhost:8787?token=x",
      "http://localhost:8787#x",
      "not a url",
    ]) {
      expect(
        resolveApiUrl({ development: true, release, env: { VOICE_API_URL: value } }),
      ).toBeNull();
    }
  });

  test("a packaged build uses its channel's entry and ignores the environment", () => {
    const env = { VOICE_API_URL: "http://localhost:8787" };
    expect(resolveApiUrl({ development: false, release, env })).toBe(API_URLS.nightly);
    expect(API_URLS.nightly).toBe(API_URL);
    expect(
      resolveApiUrl({ development: false, release: { ...release, channel: "stable" }, env }),
    ).toBe("https://api.voice.codlume.com");
    expect(resolveApiUrl({ development: false, release: null, env })).toBeNull();
  });

  test("the initial state names the fix for a development build", () => {
    expect(harness({ development: true }).state).toEqual({ kind: "signedOut" });
    expect(harness({ apiUrl: null, development: true }).state).toEqual({
      kind: "unavailable",
      reason: expect.stringContaining("VOICE_API_URL"),
    });
    expect(harness({ apiUrl: null }).state).toEqual({
      kind: "unavailable",
      reason: "Accounts are unavailable in this build.",
    });
  });
});

describe("parseSignInCode", () => {
  test("accepts the cookie value, trimmed, padded or percent-encoded", () => {
    expect(parseSignInCode(CODE)).toEqual({ code: CODE, state: "state1" });
    expect(parseSignInCode(`  ${CODE}\n`)).toEqual({ code: CODE, state: "state1" });
    const padded = Buffer.from(JSON.stringify({ identifier: "i", state: "st" })).toString("base64");
    expect(padded.endsWith("=")).toBe(true);
    expect(parseSignInCode(padded)).toEqual({ code: padded, state: "st" });
    const encoded = encodeURIComponent(padded);
    expect(encoded).toContain("%3D");
    expect(parseSignInCode(encoded)).toEqual({ code: encoded, state: "st" });
  });

  test("rejects anything that is not base64url JSON with an identifier and a state", () => {
    for (const value of [
      "",
      "   ",
      "electron_authorization_code_1",
      encode({ identifier: "i" }),
      encode({ state: "s" }),
      encode({ identifier: 1, state: "s" }),
      encode("text"),
      encode(null),
      `${CODE}!`,
      "%E0%A4%A",
    ]) {
      expect(parseSignInCode(value)).toBeNull();
    }
  });
});

describe("callbackUrlFromArgv", () => {
  test("finds the callback URL in a second copy's command line", () => {
    const url = callbackUrl(CODE);
    expect(
      callbackUrlFromArgv(["/Applications/Voice.app/Contents/MacOS/Voice", "--flag", url]),
    ).toBe(url);
    expect(callbackUrlFromArgv(["/path/Electron", ".", "--remote-debugging-port=9355"])).toBe(
      undefined,
    );
    expect(callbackUrlFromArgv(["/path/Electron", `https://example.com/#token=${CODE}`])).toBe(
      undefined,
    );
  });
});

describe("parseCallbackUrl", () => {
  test("accepts only the app scheme, the callback path and a valid token", () => {
    expect(parseCallbackUrl(callbackUrl(CODE))).toEqual({ code: CODE, state: "state1" });
    const padded = Buffer.from(JSON.stringify({ identifier: "i", state: "st" })).toString("base64");
    const encoded = encodeURIComponent(padded);
    expect(parseCallbackUrl(callbackUrl(encoded))).toEqual({ code: encoded, state: "st" });
    for (const url of [
      `https://auth/callback#token=${CODE}`,
      `${VOICE_URL_SCHEME}://auth/other#token=${CODE}`,
      `${VOICE_URL_SCHEME}://other/callback#token=${CODE}`,
      `${VOICE_URL_SCHEME}://auth/callback`,
      `${VOICE_URL_SCHEME}://auth/callback#token=`,
      `${VOICE_URL_SCHEME}://auth/callback?token=${CODE}`,
      callbackUrl("electron_authorization_code_1"),
      callbackUrl("%E0%A4%A"),
      "not a url",
    ]) {
      expect(parseCallbackUrl(url)).toBeNull();
    }
  });
});

describe("createAccount", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("signs in through the callback URL and keeps the token out of the snapshot", async () => {
    const h = harness();
    expect(h.state).toEqual({ kind: "signedOut" });
    await startSignIn(h);
    expect(h.requests).toHaveLength(1);
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    expect(h.exchanges.map((call) => call.code)).toEqual([CODE]);
    h.exchanges[0]?.resolve();
    await flush();
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expect(h.states).toEqual([
      { kind: "signingIn", purpose: "signIn", phase: "browser" },
      { kind: "signingIn", purpose: "signIn", phase: "finishing" },
      { kind: "signedIn", ...USER },
    ]);
    expectNoSecrets(h);
  });

  test("signs in through a pasted code with surrounding whitespace", async () => {
    const h = harness();
    await startSignIn(h);
    const submitted = h.account.submitSignInCode(`  ${CODE}\n`);
    await flush();
    expect(h.exchanges[0]?.code).toBe(CODE);
    h.exchanges[0]?.resolve();
    await submitted;
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expectNoSecrets(h);
  });

  test("a callback after cancel is ignored and never redeemed", async () => {
    const h = harness();
    await startSignIn(h);
    h.account.cancelSignIn();
    expect(h.state).toEqual({ kind: "signedOut" });
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await h.account.submitSignInCode(CODE);
    await flush();
    expect(h.exchanges).toEqual([]);
    expect(h.state).toEqual({ kind: "signedOut" });
    await vi.advanceTimersByTimeAsync(SIGN_IN_TIMEOUT_MS);
    expect(h.states.filter((state) => state.kind === "signedOut")).toHaveLength(1);
    expectNoSecrets(h);
  });

  test("times out back to signed out and ignores a later callback", async () => {
    const h = harness();
    await startSignIn(h);
    await vi.advanceTimersByTimeAsync(SIGN_IN_TIMEOUT_MS - 1);
    expect(h.state).toEqual({ kind: "signingIn", purpose: "signIn", phase: "browser" });
    await vi.advanceTimersByTimeAsync(1);
    expect(h.state).toEqual({ kind: "signedOut" });
    expect(h.entries).toContainEqual({ message: "account sign-in timed out", level: "warn" });
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    expect(h.exchanges).toEqual([]);
    expect(h.state).toEqual({ kind: "signedOut" });
    expectNoSecrets(h);
  });

  test.each(["cancel", "timeout"] as const)(
    "%s while the client is still loading never opens the browser",
    async (ending) => {
      const h = harness();
      h.fake.setStored(true);
      let loaded!: (client: typeof h.fake.client) => void;
      h.createClient.mockImplementationOnce(
        () =>
          new Promise<typeof h.fake.client>((resolve) => {
            loaded = resolve;
          }),
      );
      const signIn = h.account.signIn();
      await flush();
      expect(h.state).toEqual({ kind: "signingIn", purpose: "signIn", phase: "browser" });
      if (ending === "cancel") h.account.cancelSignIn();
      else await vi.advanceTimersByTimeAsync(SIGN_IN_TIMEOUT_MS);
      expect(h.state).toEqual({ kind: "signedOut" });
      loaded(h.fake.client);
      await flush();
      expect(h.fake.stored).toBe(true);
      expect(h.fake.forgotten).toBe(0);
      expect(h.fake.serverSignOuts).toBe(0);
      expect(h.requests).toEqual([]);
      await signIn;
      expect(h.state).toEqual({ kind: "signedOut" });
      expectNoSecrets(h);
    },
  );

  test.each([
    ["a fresh launch", async () => harness()],
    [
      "a cancelled attempt",
      async () => {
        const h = harness();
        await startSignIn(h);
        h.account.cancelSignIn();
        return h;
      },
    ],
    [
      "a failed attempt",
      async () => {
        const h = harness();
        await startSignIn(h);
        h.account.handleCallbackUrl(callbackUrl(CODE));
        await flush();
        h.exchanges[0]?.fail("rejected", new Error("invalid code"));
        await flush();
        return h;
      },
    ],
    ["a signed-in account", signedIn],
    [
      "a stored session still restoring",
      async () => harness({ hasStoredAuthSession: withStoredAuthSession }),
    ],
    ["a build without accounts", async () => harness({ apiUrl: null })],
  ])("a callback after %s changes nothing and shows nothing", async (_, setUp) => {
    const h = await setUp();
    const before = h.state;
    const published = h.states.length;
    const exchanges = h.exchanges.length;
    const shown = vi.fn();
    const runWhenIdle = whenIdle(h.store);

    for (const url of [
      callbackUrl(SECOND_CODE),
      `${VOICE_URL_SCHEME}://auth/callback#token=xxxx`,
    ]) {
      if (h.account.handleCallbackUrl(url) === "accepted") runWhenIdle(shown);
    }
    await flush();

    expect(h.state).toBe(before);
    expect(h.states).toHaveLength(published);
    expect(h.exchanges).toHaveLength(exchanges);
    expect(shown).not.toHaveBeenCalled();
    expect(
      h.logs.filter((line) => line === "account: sign-in callback ignored: no attempt"),
    ).toHaveLength(2);
    expectNoSecrets(h);
    for (const line of h.logs) expect(line).not.toContain(SECOND_CODE);
  });

  test("a callback with another attempt's state keeps waiting and shows nothing", async () => {
    const h = harness();
    await startSignIn(h, "state2");
    const shown = vi.fn();
    const runWhenIdle = whenIdle(h.store);

    if (h.account.handleCallbackUrl(callbackUrl(CODE)) === "accepted") runWhenIdle(shown);
    await flush();

    expect(h.state).toEqual({ kind: "signingIn", purpose: "signIn", phase: "browser" });
    expect(h.states).toHaveLength(1);
    expect(h.exchanges).toEqual([]);
    expect(shown).not.toHaveBeenCalled();
    expect(h.logs).toContain("account: code from another sign-in ignored");

    h.account.handleCallbackUrl(callbackUrl(SECOND_CODE));
    await flush();
    h.exchanges[0]?.resolve();
    await flush();
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expectNoSecrets(h);
  });

  test("malformed callbacks and pastes leave the attempt open", async () => {
    const h = harness();
    await startSignIn(h);
    for (const url of [
      `https://auth/callback#token=${CODE}`,
      `${VOICE_URL_SCHEME}://auth/other#token=${CODE}`,
      `${VOICE_URL_SCHEME}://auth/callback`,
      callbackUrl("electron_authorization_code_1"),
    ]) {
      h.account.handleCallbackUrl(url);
    }
    await expect(h.account.submitSignInCode("electron_authorization_code_1")).rejects.toThrow(
      t("en", "accountPasteCode"),
    );
    await flush();
    expect(h.exchanges).toEqual([]);
    expect(h.state).toEqual({ kind: "signingIn", purpose: "signIn", phase: "browser" });
    expect(h.logs.filter((line) => line === "account: malformed callback URL")).toHaveLength(4);
    expectNoSecrets(h);
  });

  test.each([
    ["offline", new TypeError("fetch failed")],
    ["rejected", Object.assign(new Error("NOT_FOUND"), { name: "BetterFetchError" })],
  ] as const)(
    "a %s exchange shows its own message, and Retry opens a new browser",
    async (kind, error) => {
      const h = harness();
      await startSignIn(h);
      h.account.handleCallbackUrl(callbackUrl(CODE));
      await flush();
      h.exchanges[0]?.fail(kind, error);
      await flush();
      expect(h.state).toEqual({
        kind: "error",
        reason: kind,
        message: t("en", SIGN_IN_ERRORS[kind]),
      });
      expect(h.entries).toContainEqual({
        message: "account sign-in failed",
        level: "warn",
        attributes: { "error.type": error.name, "account.failure": kind },
      });

      // The plugin spent the verifier on the failed exchange, so Retry must not redeem again.
      await startSignIn(h, "state2");
      expect(h.requests).toHaveLength(2);
      h.account.handleCallbackUrl(callbackUrl(CODE));
      await flush();
      expect(h.exchanges).toHaveLength(1);
      h.account.handleCallbackUrl(callbackUrl(SECOND_CODE));
      await flush();
      h.exchanges[1]?.resolve();
      await flush();
      expect(h.state).toEqual({ kind: "signedIn", ...USER });
      expect(h.createClient).toHaveBeenCalledOnce();
      expectNoSecrets(h);
    },
  );

  test("offline and rejected read differently, and an error dismisses to signed out", async () => {
    expect(t("en", SIGN_IN_ERRORS.offline)).not.toBe(t("en", SIGN_IN_ERRORS.rejected));
    const h = harness();
    await startSignIn(h);
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    h.exchanges[0]?.fail("rejected", new Error("NOT_FOUND"));
    await flush();
    h.account.dismissError();
    expect(h.state).toEqual({ kind: "signedOut" });
  });

  test("a browser that cannot open lands in error", async () => {
    const h = harness();
    const signIn = h.account.signIn();
    await flush();
    h.requests[0]?.reject(new Error("no handler"));
    await signIn;
    expect(h.state).toEqual({
      kind: "error",
      reason: "browser",
      message: t("en", SIGN_IN_ERRORS.browser),
    });
    expectNoSecrets(h);
  });

  test("an API unreachable at sign-in start lands in the offline error, and Retry starts again", async () => {
    const h = harness();
    const signIn = h.account.signIn();
    await flush();
    h.requests[0]?.offline(new TypeError("fetch failed"));
    await signIn;
    expect(h.state).toEqual({
      kind: "error",
      reason: "offline",
      message: t("en", SIGN_IN_ERRORS.offline),
    });
    expect(h.entries).toContainEqual({
      message: "account sign-in failed",
      level: "warn",
      attributes: { "error.type": "TypeError", "account.failure": "offline" },
    });
    await startSignIn(h);
    expect(h.requests).toHaveLength(2);
    expectNoSecrets(h);
  });

  test("a cancelled attempt's code never signs in during a newer attempt (the plugin keeps every verifier)", async () => {
    const h = harness();
    await startSignIn(h, "state1");
    h.account.cancelSignIn();
    await startSignIn(h, "state2");
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await expect(h.account.submitSignInCode(CODE)).rejects.toThrow(t("en", "accountStaleCode"));
    await flush();
    expect(h.exchanges).toEqual([]);
    expect(h.state).toEqual({ kind: "signingIn", purpose: "signIn", phase: "browser" });
    expect(
      h.logs.filter((line) => line === "account: code from another sign-in ignored"),
    ).toHaveLength(2);
    h.account.handleCallbackUrl(callbackUrl(SECOND_CODE));
    await flush();
    expect(h.exchanges.map((call) => call.code)).toEqual([SECOND_CODE]);
    h.exchanges[0]?.resolve();
    await flush();
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expectNoSecrets(h);
  });

  test("a timed-out attempt's callback is ignored by the retry that followed it", async () => {
    const h = harness();
    await startSignIn(h, "state1");
    await vi.advanceTimersByTimeAsync(SIGN_IN_TIMEOUT_MS);
    expect(h.state).toEqual({ kind: "signedOut" });
    await startSignIn(h, "state2");
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    expect(h.exchanges).toEqual([]);
    expect(h.state).toEqual({ kind: "signingIn", purpose: "signIn", phase: "browser" });
    expectNoSecrets(h);
  });

  test("a code arriving before the browser opened is ignored, not redeemed against the wrong attempt", async () => {
    const h = harness();
    const signIn = h.account.signIn();
    await flush();
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    expect(h.exchanges).toEqual([]);
    h.requests[0]?.resolve("state1");
    await signIn;
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    expect(h.exchanges.map((call) => call.code)).toEqual([CODE]);
  });

  test("a paste and a callback for the same code redeem once and keep the first result", async () => {
    const h = harness();
    await startSignIn(h);
    h.account.handleCallbackUrl(callbackUrl(CODE));
    const pasted = h.account.submitSignInCode(CODE);
    await flush();
    expect(h.exchanges).toHaveLength(1);
    await pasted;
    expect(h.state).toEqual({ kind: "signingIn", purpose: "signIn", phase: "finishing" });
    h.exchanges[0]?.resolve();
    await flush();
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expect(h.logs).toContain("account: code ignored while one is being redeemed");
    expectNoSecrets(h);
  });

  test.each(["cancel", "timeout"] as const)(
    "%s while a code is being redeemed abandons the exchange, so a late success persists nothing",
    async (ending) => {
      const h = harness();
      await startSignIn(h);
      const submitted = h.account.submitSignInCode(CODE);
      await flush();
      expect(h.exchanges[0]?.signal.aborted).toBe(false);
      if (ending === "cancel") h.account.cancelSignIn();
      else await vi.advanceTimersByTimeAsync(SIGN_IN_TIMEOUT_MS);
      expect(h.state).toEqual({ kind: "signedOut" });
      expect(h.exchanges[0]?.signal.aborted).toBe(true);
      h.exchanges[0]?.resolve();
      await submitted;
      expect(h.state).toEqual({ kind: "signedOut" });
      expect(h.fake.stored).toBe(false);
      expect(h.fake.client.cachedUser()).toBeNull();
      expect(h.entries.map((entry) => entry.message)).not.toContain("account sign-in failed");
      h.account.dispose();

      const relaunched = harness({ fake: h.fake });
      await relaunched.account.restore();
      await flush();
      expect(relaunched.state).toEqual({ kind: "signedOut" });
      expect(relaunched.states).toEqual([]);
      expect(relaunched.checks).toEqual([]);
      expectNoSecrets(h);
    },
  );

  test("a result from an older attempt is dropped", async () => {
    const h = harness();
    await startSignIn(h);
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    h.account.cancelSignIn();
    await startSignIn(h);
    h.exchanges[0]?.resolve();
    await flush();
    expect(h.state).toEqual({ kind: "signingIn", purpose: "signIn", phase: "browser" });
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    h.setUser({
      id: "second-id",
      name: "Second",
      firstName: "Second",
      lastName: "",
      email: "second@example.com",
    });
    h.exchanges[1]?.resolve();
    await flush();
    expect(h.state).toEqual({
      kind: "signedIn",
      id: "second-id",
      name: "Second",
      firstName: "Second",
      lastName: "",
      email: "second@example.com",
    });
    expectNoSecrets(h);
  });

  test("a build without an API URL is unavailable and never builds a client", async () => {
    const h = harness({ apiUrl: null });
    expect(h.state).toEqual({
      kind: "unavailable",
      reason: "Accounts are unavailable in this build.",
    });
    await h.account.signIn();
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await h.account.submitSignInCode(CODE);
    h.account.cancelSignIn();
    h.account.dismissError();
    expect(h.createClient).not.toHaveBeenCalled();
    expect(h.states).toEqual([]);
    expectNoSecrets(h);
  });

  test("builds the client on the first sign-in only", async () => {
    const h = harness();
    expect(h.createClient).not.toHaveBeenCalled();
    await startSignIn(h);
    expect(h.createClient).toHaveBeenCalledWith(API_URL);
    h.account.cancelSignIn();
    await startSignIn(h);
    expect(h.createClient).toHaveBeenCalledOnce();
    expect(h.requests).toHaveLength(2);
  });

  test("a failed client build lands in error and is retried on the next sign-in", async () => {
    const h = harness();
    h.createClient.mockRejectedValueOnce(new Error("import failed"));
    await h.account.signIn();
    expect(h.state).toEqual({
      kind: "error",
      reason: "browser",
      message: t("en", SIGN_IN_ERRORS.browser),
    });
    await startSignIn(h);
    expect(h.createClient).toHaveBeenCalledTimes(2);
  });

  test("sign-in while signing in or signed in does nothing", async () => {
    const h = harness();
    await startSignIn(h);
    await h.account.signIn();
    expect(h.requests).toHaveLength(1);
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    h.exchanges[0]?.resolve();
    await flush();
    await h.account.signIn();
    expect(h.requests).toHaveLength(1);
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
  });

  test("dispose drops a pending attempt without a late result", async () => {
    const h = harness();
    await startSignIn(h);
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    h.account.dispose();
    h.exchanges[0]?.resolve();
    await vi.advanceTimersByTimeAsync(SIGN_IN_TIMEOUT_MS);
    expect(h.states).toEqual([
      { kind: "signingIn", purpose: "signIn", phase: "browser" },
      { kind: "signingIn", purpose: "signIn", phase: "finishing" },
    ]);
  });

  test("reports whether each callback changed the account", async () => {
    const h = harness();
    expect(h.account.handleCallbackUrl(callbackUrl("electron_authorization_code_1"))).toBe(
      "ignored",
    );
    expect(h.account.handleCallbackUrl(callbackUrl(CODE))).toBe("ignored");
    await startSignIn(h, "state2");
    expect(h.account.handleCallbackUrl(callbackUrl(CODE))).toBe("ignored");
    expect(h.account.handleCallbackUrl(callbackUrl(SECOND_CODE))).toBe("accepted");
    await flush();
    h.exchanges[0]?.resolve();
    await flush();
    expect(h.account.handleCallbackUrl(callbackUrl(SECOND_CODE))).toBe("ignored");
  });

  test("a callback during dictation shows Voice only after the session's outcome", async () => {
    const h = harness();
    const commands: HelperCommand[] = [];
    const dictation = createDictation({
      store: h.store,
      refuseWhenLocked: () => false,
      send: (command) => commands.push(command),
      cleanup: {
        loaded: () => true,
        clean: async (raw) => ({ text: raw, chunks: 1, cleaned: 1, queueMs: 0, generateMs: 0 }),
      },
      transform: noAutoApply,
      onLevel: () => {},
      log: () => {},
      onSessionDone: () => {},
      onDictated: () => {},
      history: { remember: () => {}, settle: () => {} },
      copy: async () => {},
    });
    const shownDuring: string[] = [];
    const runWhenIdle = whenIdle(h.store);
    const takeCallback = (url: string) => {
      if (h.account.handleCallbackUrl(url) === "accepted")
        runWhenIdle(() => shownDuring.push(h.store.state.session.phase));
    };

    await startSignIn(h);
    h.account.cancelSignIn();
    takeCallback(callbackUrl(CODE));
    takeCallback(callbackUrl("electron_authorization_code_1"));
    expect(shownDuring).toEqual([]);

    await startSignIn(h, "state2");
    dictation.onHelperEvent({ type: "hotkey", action: "down", uptimeMs: null });
    const session = h.store.state.session;
    if (session.phase === "idle") throw new Error("no session");
    const id = session.id;
    dictation.onHelperEvent({
      type: "capture.started",
      id,
      startMs: 40,
      relayMs: null,
      asrState: null,
    });
    takeCallback(callbackUrl(SECOND_CODE));
    await flush();
    h.exchanges[0]?.resolve();
    await flush();
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expect(shownDuring).toEqual([]);

    vi.advanceTimersByTime(800);
    dictation.onHelperEvent({ type: "hotkey", action: "up", uptimeMs: null });
    dictation.onHelperEvent({
      type: "transcript",
      id,
      text: "hello world",
      audioMs: 800,
      asrMs: 1,
      speechMs: 600,
      relayMs: null,
      target: null,
    });
    await flush();
    expect(shownDuring).toEqual([]);
    dictation.onHelperEvent({
      type: "insert.result",
      id,
      method: "accessibility",
      route: "direct",
    });
    expect(h.store.state.session).toEqual({
      phase: "done",
      id,
      outcome: { kind: "inserted", method: "accessibility" },
    });
    expect(commands.map((command) => command.type)).toEqual([
      "capture.start",
      "capture.stop",
      "insert",
    ]);
    await flush();
    expect(shownDuring).toEqual(["done"]);
  });

  test("sign-in never starts or resumes capture", async () => {
    const h = harness();
    const commands: HelperCommand[] = [];
    createDictation({
      store: h.store,
      refuseWhenLocked: () => false,
      send: (command) => commands.push(command),
      cleanup: {
        loaded: () => true,
        clean: async (raw) => ({ text: raw, chunks: 1, cleaned: 1, queueMs: 0, generateMs: 0 }),
      },
      transform: noAutoApply,
      onLevel: () => {},
      log: () => {},
      onSessionDone: () => {},
      onDictated: () => {},
      history: { remember: () => {}, settle: () => {} },
      copy: async () => {},
    });

    h.account.handleCallbackUrl(callbackUrl(CODE));
    await startSignIn(h);
    h.account.cancelSignIn();
    await startSignIn(h);
    await vi.advanceTimersByTimeAsync(SIGN_IN_TIMEOUT_MS);
    await startSignIn(h);
    h.account.handleCallbackUrl(callbackUrl(CODE));
    await flush();
    h.exchanges[0]?.fail("offline", new TypeError("fetch failed"));
    await flush();
    await startSignIn(h, "state2");
    const pasted = h.account.submitSignInCode(SECOND_CODE);
    await flush();
    h.exchanges[1]?.resolve();
    await pasted;

    expect(h.states.map((state) => state.kind)).toEqual([
      "signingIn",
      "signedOut",
      "signingIn",
      "signedOut",
      "signingIn",
      "signingIn",
      "error",
      "signingIn",
      "signingIn",
      "signedIn",
    ]);
    expect(commands).toEqual([]);
    expect(h.store.state.session).toBe(idle);
  });
});

describe("restore", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("a launch without a stored auth session builds no client", async () => {
    const h = harness();
    await h.account.restore();
    await h.account.refresh();
    expect(h.createClient).not.toHaveBeenCalled();
    expect(h.states).toEqual([]);
  });

  test("without a cached identity, a restore stays restoring until the API confirms the auth session", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    h.fake.setCached(null);
    const restored = await restore(h);
    expect(h.state).toEqual({ kind: "restoring" });
    await h.account.signIn();
    expect(h.requests).toEqual([]);
    expect(h.checks[0]?.signal.aborted).toBe(false);
    h.checks[0]?.answer({ kind: "unreachable", error: new TypeError("fetch failed") });
    await restored.done;
    expect(h.state).toEqual({ kind: "restoring" });

    const unknown = await refresh(h);
    h.checks[1]?.answer({ kind: "unknown", status: 503 });
    await unknown.done;
    expect(h.state).toEqual({ kind: "restoring" });

    void h.account.refresh();
    const online = await refresh(h);
    expect(h.checks).toHaveLength(3);
    h.checks[2]?.answer({ kind: "active", user: USER });
    await online.done;
    expect(h.states).toEqual([{ kind: "signedIn", ...USER }]);
    expect(h.fake.stored).toBe(true);
    expect(h.fake.forgotten).toBe(0);
    expect(h.fake.serverSignOuts).toBe(0);
    expectNoSecrets(h);
  });

  test("a hub focus before the launch restore starts does not restore early", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    await h.account.refresh();
    expect(h.createClient).not.toHaveBeenCalled();
    expect(h.state).toEqual({ kind: "restoring" });
  });

  test("a callback before restore leaves a stored auth session to restore", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    expect(h.account.handleCallbackUrl(callbackUrl(CODE))).toBe("ignored");
    await restore(h);
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
  });

  test("signs in from the cached identity, then takes the API's answer", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    const restored = await restore(h);
    expect(h.createClient).toHaveBeenCalledWith(API_URL);
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expect(h.checks).toHaveLength(1);
    h.checks[0]?.answer({
      kind: "active",
      user: { ...USER, name: "Ada King", lastName: "King" },
    });
    await restored.done;
    expect(h.states).toEqual([
      { kind: "signedIn", ...USER },
      { kind: "signedIn", ...USER, name: "Ada King", lastName: "King" },
    ]);
    expectNoSecrets(h);
  });

  test("stays signed in with the cached identity while the API cannot answer", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    const restored = await restore(h);
    h.checks[0]?.answer({ kind: "unreachable", error: new TypeError("fetch failed") });
    await restored.done;
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expect(h.entries).toContainEqual({
      message: "account auth session check failed",
      level: "warn",
      attributes: { "error.type": "TypeError" },
    });
    for (const status of [500, 503, 429]) {
      await vi.advanceTimersByTimeAsync(AUTH_SESSION_CHECK_INTERVAL_MS);
      const refreshed = await refresh(h);
      h.checks.at(-1)?.answer({ kind: "unknown", status });
      await refreshed.done;
      expect(h.state).toEqual({ kind: "signedIn", ...USER });
    }
    expect(h.entries).toContainEqual({
      message: "account auth session check failed",
      level: "warn",
      attributes: { "http.response.status_code": 503 },
    });
    expect(h.checks).toHaveLength(4);
    expect(h.fake.forgotten).toBe(0);
    expectNoSecrets(h);
  });

  test.each([401, 403, 200])(
    "an auth session the API reports ended (status %i) is deleted, explained, and dismissed to signed out",
    async (status) => {
      const h = harness({ hasStoredAuthSession: withStoredAuthSession });
      const restored = await restore(h);
      h.checks[0]?.answer({ kind: "ended", status });
      await restored.done;
      expect(h.state).toEqual({
        kind: "error",
        reason: "sessionEnded",
        message: t("en", "accountSessionEnded"),
      });
      expect(h.fake.forgotten).toBe(1);
      expect(h.entries).toContainEqual({
        message: "account auth session ended",
        level: "warn",
        attributes: { "http.response.status_code": status },
      });
      h.account.dismissError();
      expect(h.state).toEqual({ kind: "signedOut" });
      expectNoSecrets(h);
    },
  );

  test("checks again at most once an hour, when the window is shown", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    const restored = await restore(h);
    h.checks[0]?.answer({ kind: "active", user: USER });
    await restored.done;
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_CHECK_INTERVAL_MS - 1);
    await h.account.refresh();
    expect(h.checks).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    const refreshed = await refresh(h);
    await h.account.refresh();
    expect(h.checks).toHaveLength(2);
    h.checks[1]?.answer({ kind: "ended", status: 401 });
    await refreshed.done;
    expect(h.state).toEqual({
      kind: "error",
      reason: "sessionEnded",
      message: t("en", "accountSessionEnded"),
    });
  });

  test("a show and an unminimize in the same moment send one check", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    const restored = await restore(h);
    h.checks[0]?.answer({ kind: "active", user: USER });
    await restored.done;
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_CHECK_INTERVAL_MS);
    void h.account.refresh();
    void h.account.refresh();
    await flush();
    expect(h.checks).toHaveLength(2);
  });

  test("restores once per launch", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    const restored = await restore(h);
    h.checks[0]?.answer({ kind: "ended", status: 200 });
    await restored.done;
    h.account.dismissError();
    await h.account.restore();
    expect(h.createClient).toHaveBeenCalledOnce();
    expect(h.checks).toHaveLength(1);
  });

  test.each(["the browser cannot open", "Cancel", "the sign-in times out"] as const)(
    "a stored item that holds no auth session is cleared only when a sign-in redeems its code, not when %s",
    async (ending) => {
      const h = harness({ hasStoredAuthSession: withStoredAuthSession });
      h.fake.setStored(false);
      await h.account.restore();
      expect(h.state).toEqual({ kind: "signedOut" });

      const signIn = h.account.signIn();
      await flush();
      if (ending === "the browser cannot open") {
        h.requests[0]?.reject(new TypeError("fetch failed"));
        await signIn;
        expect(h.state).toEqual({
          kind: "error",
          reason: "browser",
          message: t("en", SIGN_IN_ERRORS.browser),
        });
        h.account.dismissError();
      } else {
        h.requests[0]?.resolve();
        await signIn;
        if (ending === "Cancel") h.account.cancelSignIn();
        else await vi.advanceTimersByTimeAsync(SIGN_IN_TIMEOUT_MS);
        expect(h.state).toEqual({ kind: "signedOut" });
      }
      expect(h.fake.forgotten).toBe(0);

      await startSignIn(h);
      const submitted = h.account.submitSignInCode(CODE);
      await flush();
      expect(h.fake.forgotten).toBe(1);
      h.exchanges[0]?.resolve();
      await submitted;
      expect(h.fake.forgotten).toBe(1);
      expect(h.state).toEqual({ kind: "signedIn", ...USER });
    },
  );

  test("quitting aborts a check still in flight", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    await restore(h);
    h.account.dispose();
    expect(h.checks[0]?.signal.aborted).toBe(true);
  });

  test("a launch with a stored auth session reads as restoring, and a sign-in click cannot retire it", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    expect(h.state).toEqual({ kind: "restoring" });
    await h.account.signIn();
    h.account.cancelSignIn();
    const restored = h.account.restore();
    void h.account.signIn();
    await flush();
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    h.checks[0]?.answer({ kind: "active", user: USER });
    await restored;
    expect(h.states).toEqual([{ kind: "signedIn", ...USER }]);
    expect(h.fake.forgotten).toBe(0);
    expect(h.fake.serverSignOuts).toBe(0);
    expect(h.createClient).toHaveBeenCalledOnce();
  });

  test("a restore ends at signed out when the stored item holds no auth session", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    h.fake.setStored(false);
    expect(h.state).toEqual({ kind: "restoring" });
    await h.account.restore();
    expect(h.states).toEqual([{ kind: "signedOut" }]);
    expect(h.checks).toEqual([]);
  });

  test("a client that cannot load keeps restoring, and the next hub focus retries", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    h.fake.setCached(null);
    h.createClient.mockRejectedValueOnce(new Error("chunk"));
    await h.account.restore();
    expect(h.state).toEqual({ kind: "restoring" });
    expect(h.entries).toContainEqual({
      message: "account restore failed",
      level: "warn",
      attributes: { "error.type": "Error" },
    });
    expect(h.checks).toEqual([]);

    const retried = await refresh(h);
    expect(h.createClient).toHaveBeenCalledTimes(2);
    h.checks[0]?.answer({ kind: "active", user: USER });
    await retried.done;
    expect(h.states).toEqual([{ kind: "signedIn", ...USER }]);
    expect(h.fake.stored).toBe(true);
    expect(h.fake.forgotten).toBe(0);
    expectNoSecrets(h);
  });
});

describe("URL scheme", () => {
  test("electron-builder registers the scheme the account module expects", () => {
    const config = parse(
      readFileSync(NodePath.join(import.meta.dirname, "../../electron-builder.yml"), "utf8"),
    ) as { protocols: { schemes: string[] }[] };
    expect(config.protocols.flatMap((protocol) => protocol.schemes)).toEqual([VOICE_URL_SCHEME]);
  });
});
