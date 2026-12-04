import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as NodePath from "node:path";
import { storage } from "@better-auth/electron/storage";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vite-plus/test";
import type { UpdateChannel } from "../shared/api.ts";
import type { OpenBrowserResult } from "./account.ts";
import { createVoiceAuthClient } from "./account-client.ts";
import { USER, harness } from "./account.test-harness.ts";
import { authSessionStored, authStorageKeys, authStored } from "./account-storage.ts";

const electron = vi.hoisted(() => {
  const state = { userData: "", encryption: true };
  const api = {
    app: {
      getPath: () => state.userData,
      getName: () => "Voice",
      getVersion: () => "0.0.1",
      userAgentFallback: "Voice test",
    },
    safeStorage: {
      isEncryptionAvailable: () => state.encryption,
      encryptString: (text: string) => Buffer.from(`enc:${text}`),
      decryptString: (bytes: Buffer) => bytes.toString().replace(/^enc:/, ""),
    },
    shell: { openExternal: async (_url: string, _options?: object) => {} },
    webContents: { getFocusedWebContents: () => null },
  };
  return { state, api };
});
vi.mock("electron", () => ({ default: electron.api, ...electron.api }));
export { electron };
export { GRACE, USER } from "./account.test-harness.ts";

export const API = {
  stable: "https://api.example.com",
  nightly: "https://api-nightly.example.com",
};
export const PICTURED = { ...USER, image: "https://lh3.googleusercontent.com/a/ada-picture=s96-c" };

type Sent = { url: string; cookie: string | null; body: string };
type Answer = (url: string) => Response | Promise<Response>;
export const log = vi.fn();
const reachable: Answer = () => new Response(null);
// `health` answers the reachability request a sign-in start makes; `sent` holds the rest.
export const http: { sent: Sent[]; probes: Sent[]; answer: Answer; health: Answer } = {
  sent: [],
  probes: [],
  answer: () => {
    throw new Error("Unexpected auth request");
  },
  health: reachable,
};

export const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
  });
export const signedIn = (token: string, user: Record<string, unknown> = USER) =>
  json(
    { token, session: { token }, user },
    { headers: { "set-cookie": `better-auth.session_token=${token}; Max-Age=3600; Path=/` } },
  );
export const confirmsSignOut = (url: string) =>
  url.endsWith("/sign-out") ? json({ success: true }) : json(null);
export const client = (channel: UpdateChannel) =>
  createVoiceAuthClient({ apiUrl: API[channel], installedChannel: channel, log });

beforeAll(() => {
  // The plugin refuses to send requests outside Electron's main process.
  Object.assign(process, { type: "browser" });
});
afterAll(() => {
  Object.assign(process, { type: undefined });
});
beforeEach(() => {
  electron.state.userData = mkdtempSync(NodePath.join(tmpdir(), "voice-account-client-"));
  electron.state.encryption = true;
  http.sent = [];
  http.probes = [];
  http.health = reachable;
  log.mockClear();
  vi.stubGlobal("fetch", async (input: Request | string | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const health = new URL(request.url).pathname === "/health";
    (health ? http.probes : http.sent).push({
      url: request.url,
      cookie: request.headers.get("cookie") || null,
      body: await request.text(),
    });
    return new Promise<Response>((resolve, reject) => {
      // As real fetch does, an aborted signal rejects, before or during the request. The caller's
      // own signal, because the copy a Request makes follows it only weakly and can be collected.
      const signal = init?.signal ?? request.signal;
      if (signal.aborted) reject(signal.reason);
      signal.addEventListener("abort", () => reject(signal.reason));
      Promise.resolve((health ? http.health : http.answer)(request.url)).then(resolve, reject);
    });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(electron.state.userData, { recursive: true, force: true });
});

export const requests = () =>
  http.sent.map(({ url, cookie }) => [new URL(url).pathname, cookie] as const);

export const config = () =>
  readFileSync(NodePath.join(electron.state.userData, "config.json"), "utf8");
export const storedIdentity = (channel: UpdateChannel) =>
  (JSON.parse(config()) as Record<string, Record<string, Record<string, unknown>>>).voice?.[channel]
    ?.identity;
export const writeCachedIdentity = (identity: unknown) =>
  storage().setItem(
    authStorageKeys("nightly").identity,
    electron.api.safeStorage.encryptString(JSON.stringify(identity)).toString("base64"),
  );

export async function openedState(opening: Promise<OpenBrowserResult>) {
  const result = await opening;
  if (result.kind !== "opened") throw new Error("Sign-in did not open the browser");
  return result.state;
}

export async function signIn(auth: ReturnType<typeof client>) {
  const state = await openedState(auth.openBrowser(() => true));
  const code = Buffer.from(JSON.stringify({ identifier: "code-1", state })).toString("base64url");
  return auth.redeem(code, new AbortController().signal);
}

export async function signedInClient(token = "old-token") {
  http.answer = () => signedIn(token);
  const active = client("nightly");
  await active.checkAuthSession(new AbortController().signal);
  return active;
}

export function snapshotAccount(auth: ReturnType<typeof client>) {
  return harness({
    apiUrl: API.nightly,
    createClient: async () => auth,
    hasStoredAuthSession: () => authSessionStored(electron.state.userData, "nightly"),
    hasStoredAuth: () => authStored(electron.state.userData, "nightly"),
  });
}

export async function signInCode(h: ReturnType<typeof harness>, auth: ReturnType<typeof client>) {
  const opened = vi.spyOn(auth, "openBrowser");
  await h.account.signIn();
  const opening = opened.mock.results.at(-1);
  if (!opening) throw new Error("Sign-in did not open the browser");
  const state = await openedState(opening.value);
  return Buffer.from(JSON.stringify({ identifier: "reauth-code", state })).toString("base64url");
}
