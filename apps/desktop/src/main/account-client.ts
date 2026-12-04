import { writeFileSync } from "node:fs";

import { electronClient } from "@better-auth/electron/client";
import { storage } from "@better-auth/electron/storage";
import { createAuthClient, type BetterAuthClientPlugin } from "better-auth/client";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { cookieNameRegex, getSessionCookie, parseSetCookieHeader } from "better-auth/cookies";
import { safeStorage, shell } from "electron";

import {
  VOICE_URL_SCHEME,
  type AccountIdentity,
  type AccountName,
  type UpdateChannel,
} from "../shared/api.ts";
import type {
  AuthClient,
  AuthSessionCheck,
  OpenBrowserResult,
  RedeemResult,
  ServerSignOut,
  UpdateNameResult,
} from "./account.ts";
import type { Log } from "./diagnostics-scrub.ts";
import { authStorageKeys, authStoragePrefix } from "./account-storage.ts";

const REQUEST_TIMEOUT_MS = 30_000;
const REACHABLE_TIMEOUT_MS = 10_000;

const authSessionEnded = (status: number) => status === 401 || status === 403;

function isGooglePicture(image: string) {
  const url = URL.parse(image);
  return url?.protocol === "https:" && url.hostname.endsWith(".googleusercontent.com");
}

function splitLegacyName(name: string): AccountName {
  const trimmed = name.trim();
  const space = trimmed.indexOf(" ");
  return space === -1
    ? { firstName: trimmed, lastName: "" }
    : { firstName: trimmed.slice(0, space), lastName: trimmed.slice(space + 1).trim() };
}

function cachedIdentityOf(user: unknown): AccountIdentity | null {
  if (
    typeof user !== "object" ||
    user === null ||
    !("id" in user) ||
    typeof user.id !== "string" ||
    !("name" in user) ||
    typeof user.name !== "string" ||
    !("email" in user) ||
    typeof user.email !== "string"
  ) {
    return null;
  }
  const { firstName, lastName } =
    "firstName" in user &&
    typeof user.firstName === "string" &&
    user.firstName !== "" &&
    "lastName" in user &&
    typeof user.lastName === "string"
      ? { firstName: user.firstName, lastName: user.lastName }
      : splitLegacyName(user.name);
  const identity: AccountIdentity = {
    id: user.id,
    name: user.name,
    firstName,
    lastName,
    email: user.email,
  };
  if ("image" in user && typeof user.image === "string" && isGooglePicture(user.image)) {
    identity.image = user.image;
  }
  return identity;
}

const userOf = (body: unknown) =>
  cachedIdentityOf(typeof body === "object" && body !== null && "user" in body ? body.user : null);

// The Cookie header the plugin sends for these cookies, as its own `getCookie` builds it.
function cookieHeader(cookies: Iterable<[string, { value: string }]>): string {
  const pairs: string[] = [];
  for (const [name, cookie] of cookies) {
    if (cookieNameRegex.test(name)) pairs.push(`${name}=${encodeURIComponent(cookie.value)}`);
  }
  return pairs.join("; ");
}

// The plugin filters expired entries from request headers, but crash recovery needs their identity.
function storedSessionToken(stored: unknown): string | null {
  if (typeof stored !== "string" || !safeStorage.isEncryptionAvailable()) return null;
  try {
    const parsed: unknown = JSON.parse(safeStorage.decryptString(Buffer.from(stored, "base64")));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const cookies: [string, { value: string }][] = [];
    for (const [name, cookie] of Object.entries(parsed)) {
      if (
        typeof cookie === "object" &&
        cookie !== null &&
        "value" in cookie &&
        typeof cookie.value === "string"
      ) {
        cookies.push([name, { value: cookie.value }]);
      }
    }
    return getSessionCookie(new Headers({ cookie: cookieHeader(cookies) }));
  } catch {
    return null;
  }
}

// The plugin's declared fetch hooks do not satisfy better-auth's own plugin type under
// exactOptionalPropertyTypes (optional request fields typed without `| undefined`). Only that
// property is widened, so the client keeps the plugin's typed actions.
type ElectronPlugin = Omit<ReturnType<typeof electronClient>, "fetchPlugins"> &
  Pick<BetterAuthClientPlugin, "fetchPlugins">;

// The plugin encrypts what it stores with safeStorage and keeps it in memory only when
// encryption is unavailable.
export function createVoiceAuthClient({
  apiUrl,
  installedChannel,
  log,
  signInUrlFile,
}: {
  apiUrl: string;
  installedChannel: UpdateChannel;
  log: Log;
  signInUrlFile?: string;
}): AuthClient {
  const keys = authStorageKeys(installedChannel);
  // Conf drops an unparseable config.json whole on its next write, both channels included.
  const store = storage({ clearInvalidConfig: true });
  let refusedCookie: string | null = null;
  let generation = 0;
  function makeClient() {
    const current = generation;
    const plugin = electronClient({
      protocol: VOICE_URL_SCHEME,
      // Required by the plugin's types, read only for sign-in without a provider.
      signInURL: apiUrl,
      storagePrefix: authStoragePrefix(installedChannel),
      storage: {
        getItem: store.getItem,
        setItem: (key, value) => {
          if (current === generation) store.setItem(key, value);
        },
      },
      disableCache: true,
      userImageProxy: { enabled: false },
    }) as ElectronPlugin;
    return createAuthClient({
      baseURL: apiUrl,
      plugins: [
        plugin,
        inferAdditionalFields({
          user: { firstName: { type: "string" }, lastName: { type: "string" } },
        }),
      ],
    });
  }
  let client = makeClient();
  const saveIdentity = (user: AccountIdentity) => {
    if (!safeStorage.isEncryptionAvailable()) return;
    store.setItem(
      keys.identity,
      safeStorage.encryptString(JSON.stringify(user)).toString("base64"),
    );
  };

  let serverSignOuts: string[] = [];
  const storedSignOuts = store.getItem(keys.serverSignOuts);
  if (typeof storedSignOuts === "string" && safeStorage.isEncryptionAvailable()) {
    try {
      const parsed: unknown = JSON.parse(
        safeStorage.decryptString(Buffer.from(storedSignOuts, "base64")),
      );
      if (!Array.isArray(parsed) || !parsed.every((cookie) => typeof cookie === "string")) {
        throw new Error("Invalid stored sign-outs.");
      }
      serverSignOuts = parsed;
    } catch {
      store.setItem(keys.serverSignOuts, null);
      log("account server sign-out queue discarded", {
        message: "account server sign-out queue discarded",
        level: "warn",
      });
    }
  }

  function saveServerSignOuts(next: string[]) {
    if (!safeStorage.isEncryptionAvailable()) return;
    store.setItem(
      keys.serverSignOuts,
      next.length ? safeStorage.encryptString(JSON.stringify(next)).toString("base64") : null,
    );
  }

  function queueServerSignOut(cookie: string) {
    if (!cookie || serverSignOuts.includes(cookie)) return;
    const next = [...serverSignOuts, cookie];
    saveServerSignOuts(next);
    serverSignOuts = next;
  }

  function dequeueServerSignOut(cookie: string) {
    const remaining = serverSignOuts.filter((value) => value !== cookie);
    saveServerSignOuts(remaining);
    serverSignOuts = remaining;
  }

  function forget() {
    refusedCookie = null;
    generation += 1;
    store.setItem(keys.cookie, null);
    store.setItem(keys.identity, null);
    // The plugin also has private memory storage when encryption is unavailable.
    client = makeClient();
  }

  if (serverSignOuts.length) {
    const stored = store.getItem(keys.cookie);
    const token = storedSessionToken(stored);
    if (
      stored === null ||
      stored === "" ||
      (token !== null &&
        serverSignOuts.some((cookie) => getSessionCookie(new Headers({ cookie })) === token))
    ) {
      forget();
    }
  }

  // The plugin overwrites a supplied Cookie header and clears active storage on /sign-out.
  async function endAuthSession(cookie: string): Promise<ServerSignOut> {
    const headers = { cookie, origin: `${VOICE_URL_SCHEME}:/`, "content-type": "application/json" };
    const request = (path: string, init: RequestInit = {}) =>
      fetch(`${apiUrl}/api/auth/${path}`, {
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
        headers,
        ...init,
      });
    try {
      const response = await request("sign-out", { method: "POST", body: "{}" });
      if (!response.ok) return { kind: "unknown", status: response.status };
      const result: unknown = await response.json();
      if (
        typeof result !== "object" ||
        result === null ||
        !("success" in result) ||
        result.success !== true
      )
        return { kind: "unknown", status: response.status };
      // Better Auth catches a failed database deletion and still returns success. Confirm it.
      const checked = await request("get-session");
      if (authSessionEnded(checked.status) || (checked.ok && (await checked.json()) === null)) {
        return { kind: "ended", status: checked.status };
      }
      return { kind: "unknown", status: checked.status };
    } catch (error) {
      return { kind: "unreachable", error };
    }
  }

  let ending: Promise<ServerSignOut[]> | null = null;
  async function drainServerSignOuts() {
    const attempted = new Set<string>();
    const answers: ServerSignOut[] = [];
    let cookie: string | undefined;
    while ((cookie = serverSignOuts.find((value) => !attempted.has(value))) !== undefined) {
      attempted.add(cookie);
      const answer = await endAuthSession(cookie);
      answers.push(answer);
      if (answer.kind === "ended") dequeueServerSignOut(cookie);
    }
    return answers;
  }
  // The plugin generates the OAuth state inside requestAuth and only hands it to the browser,
  // through `shell.openExternal`, so reading it off that URL is the one way to know which
  // attempt a code belongs to.
  const opened: URL[] = [];
  const apiOrigin = new URL(apiUrl).origin;
  const openExternal = shell.openExternal.bind(shell);
  shell.openExternal = (url, options) => {
    const parsed = URL.parse(url);
    if (parsed?.origin !== apiOrigin) return openExternal(url, options);
    opened.push(parsed);
    if (!signInUrlFile) return openExternal(url, options);
    writeFileSync(signInUrlFile, url);
    return Promise.resolve();
  };
  return {
    // requestAuth only opens the browser and never contacts the API, so without this request an
    // unreachable API surfaces as a browser error page while Voice waits for a code.
    openBrowser: async (wanted): Promise<OpenBrowserResult> => {
      try {
        await fetch(`${apiUrl}/health`, {
          method: "HEAD",
          credentials: "omit",
          signal: AbortSignal.timeout(REACHABLE_TIMEOUT_MS),
        });
      } catch (error) {
        return { kind: "offline", error };
      }
      if (!wanted()) return { kind: "abandoned" };
      opened.length = 0;
      await client.requestAuth({ provider: "google" });
      const state = opened.at(-1)?.searchParams.get("state");
      if (!state) throw new Error("The sign-in request carried no state.");
      return { kind: "opened", state };
    },
    redeem: async (code, signal): Promise<RedeemResult> => {
      const started = generation;
      signal.addEventListener("abort", forget, { once: true });
      let setCookie = null as string | null;
      let user: AccountIdentity | null = null;
      let error: unknown = null;
      try {
        // With `throw: true` the plugin resolves to the token endpoint's body, not the
        // `{ data, error }` pair its typings declare.
        user = userOf(
          await client.authenticate({
            token: code,
            fetchOptions: {
              throw: true,
              signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
              onResponse: ({ response }) => {
                setCookie = response.headers.get("set-cookie");
              },
            },
          }),
        );
        if (user === null) throw new Error("The sign-in response carried no user.");
      } catch (caught) {
        error = caught;
      } finally {
        signal.removeEventListener("abort", forget);
      }
      const abandoned = started !== generation;
      if (setCookie !== null && (abandoned || user === null)) {
        queueServerSignOut(cookieHeader(parseSetCookieHeader(setCookie)));
      }
      if (abandoned) return { kind: "abandoned" };
      // fetch rejects with a TypeError when the network fails; anything else came from the API.
      if (user === null)
        return { kind: error instanceof TypeError ? "offline" : "rejected", error };
      saveIdentity(user);
      return { kind: "signedIn", user };
    },
    cachedUser: () => {
      const stored = store.getItem(keys.identity);
      if (typeof stored !== "string" || !safeStorage.isEncryptionAvailable()) return null;
      try {
        return cachedIdentityOf(
          JSON.parse(safeStorage.decryptString(Buffer.from(stored, "base64"))),
        );
      } catch {
        return null;
      }
    },
    checkAuthSession: async (signal): Promise<AuthSessionCheck> => {
      const checkedGeneration = generation;
      if (!safeStorage.isEncryptionAvailable() && client.getCookie() === "") {
        return { kind: "unknown", status: 0 };
      }
      let result: Awaited<ReturnType<typeof client.getSession>>;
      try {
        // Aborting rejects the request if it lands before the response body is read, and the
        // plugin's hooks, which write the cookie, never run. A body already read still reaches them.
        result = await client.getSession({ fetchOptions: { signal } });
      } catch (error) {
        return { kind: "unreachable", error };
      }
      const { data, error } = result;
      if (error) {
        return authSessionEnded(error.status)
          ? { kind: "ended", status: error.status }
          : { kind: "unknown", status: error.status };
      }
      // Better Auth 1.7.7 answers 200 with null for an auth session it no longer has.
      if (data === null) return { kind: "ended", status: 200 };
      const user = userOf(data);
      if (user === null) return { kind: "unknown", status: 200 };
      if (!signal.aborted && checkedGeneration === generation) saveIdentity(user);
      return { kind: "active", user };
    },
    forget,
    queueServerSignOut,
    // Without encryption the stored cookie is unreadable, so this launch has no auth session.
    hasAuthSession: () => {
      const stored = store.getItem(keys.cookie);
      return (
        (typeof stored === "string" && stored !== "" && safeStorage.isEncryptionAvailable()) ||
        client.getCookie() !== ""
      );
    },
    retireAuthSession: () => {
      queueServerSignOut(client.getCookie());
      forget();
    },
    endServerSignOuts: () => {
      ending ??= drainServerSignOuts().finally(() => {
        ending = null;
      });
      return ending;
    },
    deleteAccount: async () => {
      try {
        const { data, error } = await client.deleteUser({
          fetchOptions: { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
        });
        if (!error)
          return data?.success === true && data.message === "User deleted"
            ? { kind: "deleted" }
            : { kind: "failed" };
        if (error.status !== 400 || error.code !== "SESSION_EXPIRED") return { kind: "failed" };
        refusedCookie = client.getCookie();
        return { kind: "reauthRequired" };
      } catch (error) {
        return { kind: error instanceof TypeError ? "offline" : "failed" };
      }
    },
    updateName: async (user): Promise<UpdateNameResult> => {
      const started = generation;
      try {
        const { error } = await client.updateUser({
          firstName: user.firstName,
          lastName: user.lastName,
          fetchOptions: { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
        });
        if (error) {
          return authSessionEnded(error.status)
            ? { kind: "ended", status: error.status }
            : { kind: "failed" };
        }
        if (started === generation) saveIdentity(user);
        return { kind: "updated" };
      } catch (error) {
        return { kind: error instanceof TypeError ? "offline" : "failed" };
      }
    },
    revokeOlderAuthSession: async () => {
      if (refusedCookie === null) return;
      const cookie = refusedCookie;
      queueServerSignOut(cookie);
      if ((await endAuthSession(cookie)).kind !== "ended") {
        throw new Error("Auth session revocation failed.");
      }
      dequeueServerSignOut(cookie);
      refusedCookie = null;
    },
  };
}
