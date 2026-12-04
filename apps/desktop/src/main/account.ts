import {
  ACCOUNT_NAME_MAX_LENGTH,
  VOICE_URL_SCHEME,
  fullName,
  type AccountDeletion,
  type AccountFailure,
  type AccountIdentity,
  type AccountName,
  type AccountState,
  type UpdateChannel,
} from "../shared/api.ts";
import { errorType, type Log } from "./diagnostics-scrub.ts";
import { uiText, type PlainMessageKey } from "./ui-text.ts";
import type { ReleaseConfig } from "./updates.ts";

export const API_URLS: Record<UpdateChannel, string> = {
  stable: "https://api.voice.codlume.com",
  nightly: "https://api-nightly.voice.codlume.com",
};

export const SIGN_IN_TIMEOUT_MS = 10 * 60 * 1000;
type SignInFailure = Exclude<AccountFailure, "sessionEnded">;

export const SIGN_IN_ERRORS: Record<SignInFailure, PlainMessageKey> = {
  browser: "accountSignInBrowserFailed",
  offline: "accountSignInOffline",
  rejected: "accountSignInRejected",
};
export const AUTH_SESSION_CHECK_INTERVAL_MS = 60 * 60 * 1000;
// Timers count awake time only, so a wake asks again instead of waiting out the rest of the
// interval.
export const AUTH_SESSION_RECHECK_MS = 6 * 60 * 60 * 1000;
export const AUTH_SESSION_RETRY_MS = 60 * 1000;

export type OpenBrowserResult =
  | { kind: "opened"; state: string }
  | { kind: "offline"; error: unknown }
  | { kind: "abandoned" };

export type RedeemResult =
  | { kind: "signedIn"; user: AccountIdentity }
  | { kind: "offline" | "rejected"; error: unknown }
  | { kind: "abandoned" };

export type DeleteAccountResult = { kind: "deleted" | "reauthRequired" | "failed" | "offline" };

export type UpdateNameResult =
  | { kind: "updated" | "offline" | "failed" }
  | { kind: "ended"; status: number };

type DeletionOutcome = DeleteAccountResult | { kind: "otherAccount"; user: AccountIdentity };

export type AuthClient = {
  /** `wanted` is asked once the API answered, so a sign-in cancelled meanwhile opens no browser. */
  openBrowser(wanted: () => boolean): Promise<OpenBrowserResult>;
  redeem(code: string, signal: AbortSignal): Promise<RedeemResult>;
  cachedUser(): AccountIdentity | null;
  checkAuthSession(signal: AbortSignal): Promise<AuthSessionCheck>;
  forget(): void;
  queueServerSignOut(cookie: string): void;
  hasAuthSession(): boolean;
  retireAuthSession(): void;
  endServerSignOuts(): Promise<ServerSignOut[]>;
  deleteAccount(): Promise<DeleteAccountResult>;
  revokeOlderAuthSession(): Promise<void>;
  updateName(user: AccountIdentity): Promise<UpdateNameResult>;
};

export type AuthSessionCheck =
  | { kind: "active"; user: AccountIdentity }
  | { kind: "ended"; status: number }
  | { kind: "unknown"; status: number }
  | { kind: "unreachable"; error: unknown };

export type ServerSignOut = Exclude<AuthSessionCheck, { kind: "active" }>;

type SignInCode = { code: string; state: string };

const sameIdentity = (a: AccountIdentity, b: AccountIdentity) =>
  a.id === b.id &&
  a.name === b.name &&
  a.firstName === b.firstName &&
  a.lastName === b.lastName &&
  a.email === b.email &&
  a.image === b.image;

function identityOf({
  kind: _kind,
  deletion: _deletion,
  notice: _notice,
  ...identity
}: SignedInState): AccountIdentity {
  return identity;
}

function parseHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return url.href.replace(/\/$/, "");
  } catch {
    return null;
  }
}

export function resolveApiUrl({
  development,
  release,
  env,
}: {
  development: boolean;
  release: ReleaseConfig | null;
  env: NodeJS.ProcessEnv;
}): string | null {
  if (development) return env.VOICE_API_URL ? parseHttpUrl(env.VOICE_API_URL) : null;
  return release ? API_URLS[release.channel] : null;
}

// The code is the `better-auth.electron` cookie value: base64url JSON with the identifier and
// state, possibly percent-encoded by the cookie serializer. The plugin decodes it the same way.
export function parseSignInCode(value: string): SignInCode | null {
  const code = value.trim();
  let text: string;
  try {
    text = decodeURIComponent(code);
  } catch {
    return null;
  }
  if (!/^[A-Za-z0-9_-]+=*$/.test(text)) return null;
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(text, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  return typeof decoded === "object" &&
    decoded !== null &&
    "identifier" in decoded &&
    typeof decoded.identifier === "string" &&
    "state" in decoded &&
    typeof decoded.state === "string"
    ? { code, state: decoded.state }
    : null;
}

// A stored auth session reads as restoring until restore() decides, so the page never offers a
// sign-in that would retire it.
function initialAccountState(
  apiUrl: string | null,
  development: boolean,
  authSessionStored: boolean,
): Extract<AccountState, { kind: "unavailable" | "restoring" | "signedOut" }> {
  if (apiUrl !== null) return authSessionStored ? { kind: "restoring" } : { kind: "signedOut" };
  return {
    kind: "unavailable",
    reason: development
      ? "Set VOICE_API_URL to sign in from a development build."
      : uiText("accountUnavailable"),
  };
}

export function parseCallbackUrl(url: string): SignInCode | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== `${VOICE_URL_SCHEME}:`) return null;
  if (`/${parsed.hostname}${parsed.pathname}` !== "/auth/callback") return null;
  if (!parsed.hash.startsWith("#token=")) return null;
  return parseSignInCode(parsed.hash.slice("#token=".length));
}

export function parseAccountName(value: unknown): AccountName {
  if (
    typeof value !== "object" ||
    value === null ||
    !("firstName" in value && typeof value.firstName === "string") ||
    !("lastName" in value && typeof value.lastName === "string")
  ) {
    throw new Error(uiText("accountNameShape"));
  }
  const name = { firstName: value.firstName.trim(), lastName: value.lastName.trim() };
  if (!name.firstName) throw new Error(uiText("accountFirstNameRequired"));
  if (
    name.firstName.length > ACCOUNT_NAME_MAX_LENGTH ||
    name.lastName.length > ACCOUNT_NAME_MAX_LENGTH
  ) {
    throw new Error(uiText("accountNameTooLong", { max: String(ACCOUNT_NAME_MAX_LENGTH) }));
  }
  return name;
}

export function callbackUrlFromArgv(argv: readonly string[]): string | undefined {
  return argv.find((arg) => arg.startsWith(`${VOICE_URL_SCHEME}:`));
}

// The plugin keeps every attempt's verifier, so an attempt redeems only a code that carries its
// own OAuth state.
type Attempt = {
  kind: "signingIn";
  attempt: number;
  client: Promise<AuthClient>;
  timer: NodeJS.Timeout;
  oauthState: string | null;
  exchange: AbortController | null;
  resumeAs: AccountIdentity | null;
};
type SignedInState = Extract<AccountState, { kind: "signedIn" }>;
type State = Exclude<AccountState, { kind: "signingIn" }> | Attempt;

function toAccountState(state: State): AccountState {
  if (state.kind === "signingIn") {
    return {
      kind: "signingIn",
      purpose: state.resumeAs === null ? "signIn" : "deleteAccount",
      phase: state.exchange ? "finishing" : "browser",
    };
  }
  return state;
}

export function createAccount({
  apiUrl,
  development,
  hasStoredAuthSession,
  hasStoredAuth,
  checkIntervalMs = AUTH_SESSION_CHECK_INTERVAL_MS,
  createClient,
  idle,
  signInTimeoutMs,
  onChange,
  log,
}: {
  apiUrl: string | null;
  development: boolean;
  hasStoredAuthSession: () => boolean;
  hasStoredAuth: () => boolean;
  checkIntervalMs?: number;
  createClient: (apiUrl: string) => Promise<AuthClient>;
  idle: () => boolean;
  signInTimeoutMs: number;
  onChange: (state: AccountState) => void;
  log: Log;
}) {
  let state: State = initialAccountState(apiUrl, development, hasStoredAuthSession());
  let attempts = 0;
  let cachedClient: Promise<AuthClient> | null = null;
  let loadedClient: AuthClient | null = null;
  let lastCheck = Date.now();
  let restoreStarted = false;
  let resuming: Promise<void> | null = null;
  let checking: AbortController | null = null;
  let saving = false;
  let recheck: NodeJS.Timeout | undefined;
  let retryMs = AUTH_SESSION_RETRY_MS;
  if (apiUrl !== null) scheduleCheck(AUTH_SESSION_RECHECK_MS);

  function scheduleCheck(delayMs: number) {
    clearTimeout(recheck);
    recheck = setTimeout(() => void scheduledCheck(), delayMs);
    recheck.unref();
  }

  async function scheduledCheck() {
    if (!idle()) return scheduleCheck(AUTH_SESSION_RETRY_MS);
    if (state.kind === "restoring" && restoreStarted && apiUrl !== null) return resume(apiUrl);
    if (state.kind !== "signedIn" || state.deletion || saving || loadedClient === null) {
      return scheduleCheck(AUTH_SESSION_RECHECK_MS);
    }
    await checkAuthSession(loadedClient);
  }

  function retryLater() {
    scheduleCheck(retryMs);
    retryMs = Math.min(retryMs * 2, AUTH_SESSION_RECHECK_MS);
  }

  function abortCheck() {
    checking?.abort();
    checking = null;
  }

  function publish(next: State) {
    state = next;
    onChange(toAccountState(state));
  }

  function leave(attempt: number, next: Exclude<State, { kind: "signingIn" }>) {
    if (state.kind !== "signingIn" || state.attempt !== attempt) return;
    clearTimeout(state.timer);
    state.exchange?.abort();
    publish(next);
  }

  function loadClient(url: string): Promise<AuthClient> {
    if (!cachedClient) {
      cachedClient = createClient(url).then((client) => {
        loadedClient = client;
        return client;
      });
      cachedClient.catch(() => {
        cachedClient = null;
      });
    }
    return cachedClient;
  }

  function refusedWhileCapturing(current: SignedInState) {
    if (idle()) return false;
    publish({
      kind: "signedIn",
      ...identityOf(current),
      deletion: { kind: "failed", message: uiText("accountDeleteCapturing") },
    });
    return true;
  }

  function requestDeletion() {
    if (state.kind !== "signedIn" || (state.deletion && state.deletion.kind !== "failed")) return;
    if (saving || refusedWhileCapturing(state)) return;
    abortCheck();
    publish({
      kind: "signedIn",
      ...identityOf(state),
      deletion: { kind: "confirming" },
    });
  }

  function failed(attempt: number, error: unknown, failure: SignInFailure) {
    if (state.kind !== "signingIn" || state.attempt !== attempt) return;
    log("account sign-in failed", {
      message: "account sign-in failed",
      level: "warn",
      attributes: { "error.type": errorType(error), "account.failure": failure },
    });
    const message = uiText(SIGN_IN_ERRORS[failure]);
    const resumeAs = state.resumeAs;
    leave(
      attempt,
      resumeAs === null
        ? { kind: "error", reason: failure, message }
        : {
            kind: "signedIn",
            ...resumeAs,
            deletion: {
              kind: "reauthFailed",
              message,
            },
          },
    );
  }

  async function revokeOlderAuthSession(current: SignedInState) {
    if (apiUrl === null) return;
    let deletion: AccountDeletion = { kind: "confirming" };
    try {
      await (await loadClient(apiUrl)).revokeOlderAuthSession();
    } catch (error) {
      log("account auth session revocation failed", {
        message: "account auth session revocation failed",
        level: "warn",
        attributes: { "error.type": errorType(error) },
      });
      deletion = { kind: "revocationFailed", message: uiText("accountRevokeFailed") };
    }
    if (state === current && current.deletion?.kind === "revoking")
      publish({ ...current, deletion });
  }

  async function endServerSignOuts(client: AuthClient) {
    for (const answer of await client.endServerSignOuts()) {
      if (answer.kind === "ended") continue;
      log("account server sign-out failed", {
        message: "account server sign-out failed",
        level: "warn",
        attributes:
          answer.kind === "unknown"
            ? { "http.response.status_code": answer.status }
            : { "error.type": errorType(answer.error) },
      });
    }
  }

  function complete(current: Attempt, { code, state: oauthState }: SignInCode) {
    if (oauthState !== current.oauthState) {
      log("account: code from another sign-in ignored");
      return null;
    }
    if (current.exchange) {
      log("account: code ignored while one is being redeemed");
      return Promise.resolve();
    }
    current.exchange = new AbortController();
    onChange(toAccountState(current));
    return redeem(current, code, current.exchange.signal);
  }

  async function redeem(current: Attempt, code: string, signal: AbortSignal) {
    let result: RedeemResult;
    try {
      const client = await current.client;
      if (signal.aborted) return;
      if (current.resumeAs === null) {
        client.retireAuthSession();
        void endServerSignOuts(client);
      }
      result = await client.redeem(code, signal);
    } catch (error) {
      result = { kind: "rejected", error };
    }
    if (result.kind === "abandoned") return;
    if (result.kind === "signedIn") {
      const { user } = result;
      if (current.resumeAs === null) {
        leave(current.attempt, { kind: "signedIn", ...user });
      } else {
        const next: SignedInState =
          current.resumeAs.id === user.id
            ? { kind: "signedIn", ...user, deletion: { kind: "revoking" } }
            : {
                kind: "signedIn",
                ...user,
                notice: uiText("accountSignedInAsOther", {
                  email: user.email,
                  otherEmail: current.resumeAs.email,
                }),
              };
        leave(current.attempt, next);
        if (state === next) await revokeOlderAuthSession(next);
      }
    } else {
      failed(current.attempt, result.error, result.kind);
    }
  }

  async function askAuthSession(
    client: AuthClient,
    deadline?: AbortSignal,
  ): Promise<AuthSessionCheck | null> {
    const controller = new AbortController();
    abortCheck();
    checking = controller;
    const answer = await client.checkAuthSession(
      deadline ? AbortSignal.any([controller.signal, deadline]) : controller.signal,
    );
    if (checking === controller) checking = null;
    if (controller.signal.aborted) return null;
    return deadline?.aborted ? { kind: "unreachable", error: deadline.reason } : answer;
  }

  function forgetEndedAuthSession(client: AuthClient, status: number) {
    log("account auth session ended", {
      message: "account auth session ended",
      level: "warn",
      attributes: { "http.response.status_code": status },
    });
    client.forget();
    publish({ kind: "error", reason: "sessionEnded", message: uiText("accountSessionEnded") });
  }

  async function checkAuthSession(client: AuthClient) {
    const checked = state;
    lastCheck = Date.now();
    scheduleCheck(AUTH_SESSION_RECHECK_MS);
    const answer = await askAuthSession(client);
    if (answer === null || state !== checked) return;
    if (answer.kind === "unreachable") {
      retryLater();
    } else {
      retryMs = AUTH_SESSION_RETRY_MS;
    }
    switch (answer.kind) {
      case "active":
        if (checked.kind !== "signedIn" || !sameIdentity(answer.user, checked)) {
          publish({ kind: "signedIn", ...answer.user });
        }
        return;
      case "ended":
        forgetEndedAuthSession(client, answer.status);
        return;
      case "unknown":
        log("account auth session check failed", {
          message: "account auth session check failed",
          level: "warn",
          attributes: { "http.response.status_code": answer.status },
        });
        return;
      case "unreachable":
        log("account auth session check failed", {
          message: "account auth session check failed",
          level: "warn",
          attributes: { "error.type": errorType(answer.error) },
        });
        return;
      default: {
        const exhaustive: never = answer;
        return exhaustive;
      }
    }
  }

  // Only a stored item with no auth session in it restores to signed out. Anything else that keeps
  // restore from deciding leaves it restoring, and a hub focus or a scheduled check tries again.
  async function restoreAuthSession(url: string) {
    let client: AuthClient;
    try {
      client = await loadClient(url);
    } catch (error) {
      log("account restore failed", {
        message: "account restore failed",
        level: "warn",
        attributes: { "error.type": errorType(error) },
      });
      retryLater();
      return;
    }
    void endServerSignOuts(client);
    if (state.kind !== "restoring") return;
    if (!client.hasAuthSession()) {
      publish({ kind: "signedOut" });
      return;
    }
    const user = client.cachedUser();
    if (user !== null) publish({ kind: "signedIn", ...user });
    await checkAuthSession(client);
  }

  function resume(url: string) {
    resuming ??= restoreAuthSession(url).finally(() => {
      resuming = null;
    });
    return resuming;
  }

  return {
    get state(): AccountState {
      return toAccountState(state);
    },
    async restore() {
      if (restoreStarted) return;
      restoreStarted = true;
      if (apiUrl === null) return;
      if (state.kind !== "restoring" && (state.kind !== "signedOut" || !hasStoredAuth())) return;
      await resume(apiUrl);
    },
    async refresh() {
      if (state.kind === "restoring") {
        if (restoreStarted && apiUrl !== null) await resume(apiUrl);
        return;
      }
      if (state.kind !== "signedIn" || cachedClient === null) return;
      if (state.deletion || saving) return;
      if (Date.now() - lastCheck < checkIntervalMs) return;
      const refreshing = state;
      lastCheck = Date.now();
      const client = await cachedClient;
      if (state !== refreshing) return;
      await checkAuthSession(client);
    },
    checkAfterWake() {
      if (apiUrl === null) return;
      retryMs = AUTH_SESSION_RETRY_MS;
      scheduleCheck(0);
    },
    async signIn() {
      const resumeAs =
        state.kind === "signedIn" &&
        (state.deletion?.kind === "reauthRequired" || state.deletion?.kind === "reauthFailed")
          ? identityOf(state)
          : null;
      if (
        apiUrl === null ||
        (state.kind !== "signedOut" && state.kind !== "error" && resumeAs === null)
      ) {
        log(`account: sign-in ignored while ${state.kind}`);
        return;
      }
      abortCheck();
      attempts += 1;
      const attempt = attempts;
      const timer = setTimeout(() => {
        if (state.kind === "signingIn" && state.resumeAs !== null && state.exchange) return;
        log("account sign-in timed out", { message: "account sign-in timed out", level: "warn" });
        leave(
          attempt,
          resumeAs === null ? { kind: "signedOut" } : { kind: "signedIn", ...resumeAs },
        );
      }, signInTimeoutMs);
      timer.unref();
      const client = loadClient(apiUrl);
      const current: Attempt = {
        kind: "signingIn",
        attempt,
        client,
        timer,
        oauthState: null,
        exchange: null,
        resumeAs,
      };
      publish(current);
      try {
        const loaded = await client;
        if (state !== current) return;
        const opened = await loaded.openBrowser(() => state === current);
        if (opened.kind === "offline") failed(attempt, opened.error, "offline");
        else if (opened.kind === "opened") current.oauthState = opened.state;
      } catch (error) {
        failed(attempt, error, "browser");
      }
    },
    async submitSignInCode(value: string) {
      if (state.kind !== "signingIn") {
        log(`account: code ignored while ${state.kind}`);
        return;
      }
      const code = parseSignInCode(value);
      if (code === null) throw new Error(uiText("accountPasteCode"));
      const redeeming = complete(state, code);
      if (redeeming === null) throw new Error(uiText("accountStaleCode"));
      await redeeming;
    },
    // Any app or web page can open a Voice URL, so a callback without an attempt must change
    // nothing.
    handleCallbackUrl(url: string): "accepted" | "ignored" {
      if (state.kind !== "signingIn") {
        log("account: sign-in callback ignored: no attempt");
        return "ignored";
      }
      const code = parseCallbackUrl(url);
      if (code === null) {
        log("account: malformed callback URL");
        return "ignored";
      }
      return complete(state, code) === null ? "ignored" : "accepted";
    },
    cancelSignIn() {
      if (state.kind !== "signingIn") return;
      if (state.resumeAs !== null && state.exchange) return;
      leave(
        state.attempt,
        state.resumeAs === null ? { kind: "signedOut" } : { kind: "signedIn", ...state.resumeAs },
      );
    },
    async updateName(name: AccountName) {
      if (state.kind !== "signedIn" || loadedClient === null) {
        throw new Error(uiText("accountNameSignedOut"));
      }
      if (state.deletion) throw new Error(uiText("accountNameDeleting"));
      if (saving) throw new Error(uiText("accountNameSaving"));
      abortCheck();
      const client = loadedClient;
      const started = state;
      const renamed = { ...identityOf(started), ...name, name: fullName(name) };
      let result: UpdateNameResult;
      saving = true;
      try {
        result = await client.updateName(renamed);
      } finally {
        saving = false;
      }
      if (result.kind === "updated") {
        if (state === started) publish({ kind: "signedIn", ...renamed });
        return;
      }
      if (result.kind === "ended") {
        if (state === started) forgetEndedAuthSession(client, result.status);
        throw new Error(uiText("accountSessionEnded"));
      }
      log("account name update failed", {
        message: "account name update failed",
        level: "warn",
        attributes: { "account.failure": result.kind },
      });
      throw new Error(
        uiText(result.kind === "offline" ? "accountNameOffline" : "accountNameSaveFailed"),
      );
    },
    requestDeletion,
    cancelDeletion() {
      if (state.kind !== "signedIn" || !state.deletion) return;
      if (state.deletion.kind === "deleting" || state.deletion.kind === "revoking") return;
      publish({ kind: "signedIn", ...identityOf(state) });
    },
    async confirmDeletion() {
      if (state.kind !== "signedIn" || state.deletion?.kind !== "confirming" || apiUrl === null)
        return;
      if (refusedWhileCapturing(state)) return;
      let user = identityOf(state);
      const deleting: SignedInState = { kind: "signedIn", ...user, deletion: { kind: "deleting" } };
      publish(deleting);
      let outcome: DeletionOutcome;
      try {
        const client = await loadClient(apiUrl);
        if (state !== deleting) return;
        const answer = await askAuthSession(client, AbortSignal.timeout(30_000));
        if (state !== deleting || answer === null) return;
        if (answer.kind === "ended") {
          forgetEndedAuthSession(client, answer.status);
          return;
        }
        if (answer.kind !== "active") {
          outcome = { kind: answer.kind === "unreachable" ? "offline" : "failed" };
        } else if (user.id !== answer.user.id) {
          outcome = { kind: "otherAccount", user: answer.user };
        } else {
          user = answer.user;
          outcome = await client.deleteAccount();
          if (outcome.kind === "deleted" && state === deleting) client.forget();
        }
      } catch (error) {
        log("account deletion failed", {
          message: "account deletion failed",
          level: "warn",
          attributes: { "error.type": errorType(error) },
        });
        outcome = { kind: "failed" };
      }
      if (state !== deleting) return;
      switch (outcome.kind) {
        case "deleted":
          publish({ kind: "signedOut" });
          return;
        case "otherAccount":
          publish({
            kind: "signedIn",
            ...outcome.user,
            notice: uiText("accountStillSignedInAs", {
              email: outcome.user.email,
              otherEmail: user.email,
            }),
          });
          return;
        case "reauthRequired":
          publish({
            kind: "signedIn",
            ...user,
            deletion: { kind: "reauthRequired", message: uiText("accountDeleteReauth") },
          });
          return;
        case "failed":
        case "offline":
          publish({
            kind: "signedIn",
            ...user,
            deletion: {
              kind: "failed",
              message: uiText(
                outcome.kind === "offline" ? "accountDeleteOffline" : "accountDeleteFailed",
              ),
            },
          });
          return;
        default: {
          const exhaustive: never = outcome;
          return exhaustive;
        }
      }
    },
    async retryDeletion() {
      if (state.kind !== "signedIn") return;
      const { deletion } = state;
      if (deletion?.kind === "revocationFailed") {
        const revoking: SignedInState = {
          kind: "signedIn",
          ...identityOf(state),
          deletion: { kind: "revoking" },
        };
        publish(revoking);
        await revokeOlderAuthSession(revoking);
      } else if (deletion?.kind === "failed") {
        requestDeletion();
      }
    },
    async signOut() {
      if (state.kind !== "signedIn" || loadedClient === null) return;
      abortCheck();
      loadedClient.retireAuthSession();
      publish({ kind: "signedOut" });
      await endServerSignOuts(loadedClient);
    },
    dismissError() {
      if (state.kind === "error") publish({ kind: "signedOut" });
    },
    dispose() {
      abortCheck();
      clearTimeout(recheck);
      if (state.kind !== "signingIn") return;
      clearTimeout(state.timer);
      state = { kind: "signedOut" };
    },
  };
}
