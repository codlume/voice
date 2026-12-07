import fc from "fast-check";
import { describe, expect, test, vi } from "vite-plus/test";

import type { AccountIdentity, AccountState } from "../shared/api.ts";
import { accessFor } from "../shared/access.ts";
import { AUTH_SESSION_RECHECK_MS, SIGN_IN_TIMEOUT_MS } from "./account.ts";
import {
  API_URL,
  CODE,
  GRACE,
  SECOND_CODE,
  USER,
  callbackUrl,
  fakeClient,
  flush,
  harness,
} from "./account.test-harness.ts";
import { fixtureText } from "../shared/testing/ui-text.ts";

const fixedSeed = { seed: 20261204, numRuns: 2_000 };

const identity: fc.Arbitrary<AccountIdentity> = fc.constantFrom(USER, GRACE);
const fromLatest = fc.nat({ max: 2 });
const code = fc.oneof(
  { arbitrary: fc.constant(CODE), weight: 4 },
  { arbitrary: fc.constantFrom(SECOND_CODE, "not-a-code"), weight: 1 },
);
const often = <T>(weight: number, arbitrary: fc.Arbitrary<T>) => ({ arbitrary, weight });
const event = <K extends string>(kind: K) => fc.constant({ kind });

const step = fc.oneof(
  often(3, event("restore")),
  often(1, event("refresh")),
  often(1, event("wake")),
  often(
    4,
    fc.record({
      kind: fc.constant("check" as const),
      fromLatest,
      answer: fc.oneof(
        often(
          3,
          identity.map((user) => ({ kind: "active" as const, user })),
        ),
        often(1, fc.constant({ kind: "ended" as const, status: 401 })),
        often(1, fc.constant({ kind: "unknown" as const, status: 500 })),
        often(1, fc.constant({ kind: "unreachable" as const, error: new TypeError("offline") })),
      ),
    }),
  ),
  often(3, event("signIn")),
  often(
    3,
    fc.record({
      kind: fc.constant("browser" as const),
      fromLatest,
      opened: fc.constantFrom("state1", "state1", "state1", "state2", "offline", null),
    }),
  ),
  often(2, fc.record({ kind: fc.constant("callback" as const), code })),
  often(2, fc.record({ kind: fc.constant("paste" as const), code })),
  often(
    3,
    fc.record({
      kind: fc.constant("exchange" as const),
      fromLatest,
      answer: fc.constantFrom("signedIn", "signedIn", "rejected", "offline"),
    }),
  ),
  often(1, event("cancel")),
  often(1, event("signOut")),
  often(
    1,
    fc.record({
      kind: fc.constant("serverSignOut" as const),
      fromLatest,
      answer: fc.constantFrom(
        { kind: "ended" as const, status: 200 },
        { kind: "unreachable" as const, error: new TypeError("offline") },
      ),
    }),
  ),
  often(1, event("dismissError")),
  often(2, event("requestDeletion")),
  often(1, event("cancelDeletion")),
  often(2, event("confirmDeletion")),
  often(1, event("retryDeletion")),
  often(1, event("revocationFails")),
  often(
    3,
    fc.record({
      kind: fc.constant("deletion" as const),
      fromLatest,
      answer: fc.constantFrom("deleted", "reauthRequired", "reauthRequired", "failed", "offline"),
    }),
  ),
  often(1, event("rename")),
  often(
    1,
    fc.record({
      kind: fc.constant("nameUpdate" as const),
      fromLatest,
      answer: fc.constantFrom(
        { kind: "updated" as const },
        { kind: "ended" as const, status: 401 },
        { kind: "offline" as const },
      ),
    }),
  ),
  often(1, fc.record({ kind: fc.constant("redeemAs" as const), user: identity })),
  often(
    1,
    fc.record({
      kind: fc.constant("elapse" as const),
      ms: fc.constantFrom(SIGN_IN_TIMEOUT_MS, AUTH_SESSION_RECHECK_MS),
    }),
  ),
);

type Step = typeof step extends fc.Arbitrary<infer T> ? T : never;

const script = fc.record({
  available: fc.oneof(often(7, fc.constant(true)), often(1, fc.constant(false))),
  stored: fc.boolean(),
  cachedIdentity: fc.boolean(),
  firstLoadFails: fc.boolean(),
  steps: fc.array(step, { minLength: 1, maxLength: 60, size: "max" }),
});

const settle = (work: Promise<unknown> | unknown) => {
  if (work instanceof Promise) void work.catch(() => {});
};
const at = <T>(queue: readonly T[], back: number): T | undefined =>
  queue.at(-1 - (back % Math.max(queue.length, 1)));

const seen = { lockedWithoutCookie: 0, openWithCookie: 0 };

async function run({
  available,
  stored,
  cachedIdentity,
  firstLoadFails,
  steps,
}: {
  available: boolean;
  stored: boolean;
  cachedIdentity: boolean;
  firstLoadFails: boolean;
  steps: Step[];
}) {
  const fake = fakeClient();
  fake.setStored(stored);
  let loads = 0;
  const h = harness({
    apiUrl: available ? API_URL : null,
    hasStoredAuthSession: () => stored,
    fake,
    createClient: async () => {
      loads += 1;
      if (firstLoadFails && loads === 1) throw new Error("client failed to load");
      return fake.client;
    },
  });
  const { account } = h;
  if (!cachedIdentity) fake.setCached(null);

  const check = (after: Step | "start") => {
    const state = account.state;
    const where = `after ${JSON.stringify(after)} in ${JSON.stringify(state)}`;
    expect(accessFor(state, false), `gate off ${where}`).toBe("open");
    if (fake.stored) {
      expect(accessFor(state, true), `cookie stored ${where}`).toBe("open");
      seen.openWithCookie += 1;
    } else if (accessFor(state, true) === "locked") {
      seen.lockedWithoutCookie += 1;
    }
  };

  try {
    check("start");
    for (const next of steps) {
      switch (next.kind) {
        case "restore":
          settle(account.restore());
          break;
        case "refresh":
          settle(account.refresh());
          break;
        case "wake":
          account.checkAfterWake();
          break;
        case "check":
          at(fake.checks, next.fromLatest)?.answer(next.answer);
          break;
        case "signIn":
          settle(account.signIn());
          break;
        case "browser": {
          const request = at(fake.requests, next.fromLatest);
          if (next.opened === null) request?.reject(new Error("browser failed"));
          else if (next.opened === "offline") request?.offline(new TypeError("fetch failed"));
          else request?.resolve(next.opened);
          break;
        }
        case "callback":
          account.handleCallbackUrl(callbackUrl(next.code));
          break;
        case "paste":
          settle(account.submitSignInCode(next.code));
          break;
        case "exchange": {
          const exchange = at(fake.exchanges, next.fromLatest);
          if (next.answer === "signedIn") exchange?.resolve();
          else if (next.answer === "rejected") exchange?.reject(new Error("rejected"));
          else exchange?.fail("offline", new TypeError("fetch failed"));
          break;
        }
        case "cancel":
          account.cancelSignIn();
          break;
        case "signOut":
          settle(account.signOut());
          break;
        case "serverSignOut":
          at(fake.signOuts, next.fromLatest)?.answer(next.answer);
          break;
        case "dismissError":
          account.dismissError();
          break;
        case "requestDeletion":
          account.requestDeletion();
          break;
        case "cancelDeletion":
          account.cancelDeletion();
          break;
        case "confirmDeletion":
          settle(account.confirmDeletion());
          break;
        case "retryDeletion":
          settle(account.retryDeletion());
          break;
        case "revocationFails":
          fake.revocations.mockRejectedValueOnce(new Error("revocation failed"));
          break;
        case "deletion":
          at(fake.deletions, next.fromLatest)?.answer({ kind: next.answer });
          break;
        case "rename":
          settle(account.updateName({ firstName: "Augusta", lastName: "King" }));
          break;
        case "nameUpdate":
          at(fake.nameUpdates, next.fromLatest)?.answer(next.answer);
          break;
        case "redeemAs":
          fake.setUser(next.user);
          break;
        case "elapse":
          await vi.advanceTimersByTimeAsync(next.ms);
          break;
        default: {
          const exhaustive: never = next;
          return exhaustive;
        }
      }
      await flush();
      check(next);
    }
    return true;
  } finally {
    account.dispose();
    vi.clearAllTimers();
  }
}

describe("access under any order of account events", () => {
  test("a stored auth session is never locked, and the gate off is always open", async () => {
    vi.useFakeTimers();
    try {
      await fc.assert(fc.asyncProperty(script, run), fixedSeed);
    } finally {
      vi.useRealTimers();
    }
    expect(seen.openWithCookie).toBeGreaterThan(0);
    expect(seen.lockedWithoutCookie).toBeGreaterThan(0);
  }, 120_000);
});

const accountState: fc.Arbitrary<AccountState> = fc.oneof(
  fc.record({ kind: fc.constant("unavailable" as const), reason: fc.string().map(fixtureText) }),
  fc.constant({ kind: "restoring" as const }),
  fc.constant({ kind: "signedOut" as const }),
  fc.record({
    kind: fc.constant("signingIn" as const),
    purpose: fc.constantFrom("signIn" as const, "deleteAccount" as const),
    phase: fc.constantFrom("browser" as const, "finishing" as const),
  }),
  fc.constantFrom({ kind: "signedIn" as const, ...USER }, { kind: "signedIn" as const, ...GRACE }),
  fc.record({
    kind: fc.constant("error" as const),
    reason: fc.constantFrom(
      "browser" as const,
      "offline" as const,
      "rejected" as const,
      "sessionEnded" as const,
    ),
    message: fc.string().map(fixtureText),
  }),
);

describe("access for any account state", () => {
  test("the gate off is open", () => {
    fc.assert(
      fc.property(accountState, (state) => accessFor(state, false) === "open"),
      fixedSeed,
    );
  });

  test("an unavailable account is open with the gate on", () => {
    fc.assert(
      fc.property(
        fc.string().map(fixtureText),
        (reason) => accessFor({ kind: "unavailable", reason }, true) === "open",
      ),
      fixedSeed,
    );
  });
});
