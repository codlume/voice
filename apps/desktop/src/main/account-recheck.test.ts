import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { t } from "../shared/i18n/catalog.ts";
import { AUTH_SESSION_RECHECK_MS, AUTH_SESSION_RETRY_MS } from "./account.ts";
import {
  USER,
  expectNoSecrets,
  flush,
  harness,
  restore,
  withStoredAuthSession,
} from "./account.test-harness.ts";
import { idle, type Session } from "./session.ts";

const recording: Session = { phase: "recording", id: "s1", mode: "hold", pressedAt: 0 };

async function restoredSignedIn(options: Parameters<typeof harness>[0] = {}) {
  const h = harness({ hasStoredAuthSession: withStoredAuthSession, ...options });
  const restored = await restore(h);
  h.checks[0]?.answer({ kind: "active", user: USER });
  await restored.done;
  return h;
}

describe("session re-check", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("asks the API again 6 hours after the last check, without the window", async () => {
    const h = await restoredSignedIn();
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RECHECK_MS - 1);
    expect(h.checks).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.checks).toHaveLength(2);
    h.checks[1]?.answer({ kind: "active", user: USER });
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RECHECK_MS);
    expect(h.checks).toHaveLength(3);
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
  });

  test("asks the API when the Mac wakes", async () => {
    const h = await restoredSignedIn();
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    h.account.checkAfterWake();
    await flush();
    expect(h.checks).toHaveLength(2);
  });

  test("never asks during a dictation, and asks once it ends", async () => {
    const h = await restoredSignedIn();
    h.store.update((s) => ({ ...s, session: recording }));
    h.account.checkAfterWake();
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RECHECK_MS);
    expect(h.checks).toHaveLength(1);
    h.store.update((s) => ({ ...s, session: idle }));
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RETRY_MS);
    expect(h.checks).toHaveLength(2);
  });

  test("never asks during a meeting, and asks once it ends", async () => {
    let meeting = true;
    const h = await restoredSignedIn({ idle: () => !meeting });
    h.account.checkAfterWake();
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RECHECK_MS);
    expect(h.checks).toHaveLength(1);
    meeting = false;
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RETRY_MS);
    expect(h.checks).toHaveLength(2);
  });

  test("an offline answer keeps the session and asks again sooner", async () => {
    const h = await restoredSignedIn();
    h.account.checkAfterWake();
    await flush();
    h.checks[1]?.answer({ kind: "unreachable", error: new TypeError("fetch failed") });
    await flush();
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expect(h.fake.stored).toBe(true);
    expect(h.fake.forgotten).toBe(0);
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RETRY_MS);
    expect(h.checks).toHaveLength(3);
    h.checks[2]?.answer({ kind: "active", user: USER });
    await flush();
    expect(h.state).toEqual({ kind: "signedIn", ...USER });
    expectNoSecrets(h);
  });

  test("a wake after a long offline spell asks again a minute later", async () => {
    const h = await restoredSignedIn();
    const offline = { kind: "unreachable", error: new TypeError("fetch failed") } as const;
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RECHECK_MS);
    for (let i = 0; i < 12; i += 1) {
      h.checks.at(-1)?.answer(offline);
      await vi.advanceTimersByTimeAsync(AUTH_SESSION_RECHECK_MS);
    }
    h.checks.at(-1)?.answer(offline);
    await flush();
    h.account.checkAfterWake();
    await flush();
    const asked = h.checks.length;
    h.checks.at(-1)?.answer(offline);
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RETRY_MS);
    expect(h.checks).toHaveLength(asked + 1);
  });

  test("an ended session clears the stored cookie and explains why", async () => {
    const h = await restoredSignedIn();
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RECHECK_MS);
    h.checks[1]?.answer({ kind: "ended", status: 401 });
    await flush();
    expect(h.fake.stored).toBe(false);
    expect(h.fake.forgotten).toBe(1);
    expect(h.state).toEqual({
      kind: "error",
      reason: "sessionEnded",
      message: t("en", "accountSessionEnded"),
    });
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RECHECK_MS);
    expect(h.checks).toHaveLength(2);
  });

  test("a restore that cannot decide retries on its own and after a wake, without the window", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    h.fake.setCached(null);
    h.createClient.mockRejectedValueOnce(new Error("chunk"));
    await h.account.restore();
    expect(h.state).toEqual({ kind: "restoring" });
    await vi.advanceTimersByTimeAsync(AUTH_SESSION_RETRY_MS);
    expect(h.createClient).toHaveBeenCalledTimes(2);
    expect(h.checks).toHaveLength(1);
    h.checks[0]?.answer({ kind: "unreachable", error: new TypeError("fetch failed") });
    await flush();
    expect(h.state).toEqual({ kind: "restoring" });

    h.account.checkAfterWake();
    await flush();
    expect(h.checks).toHaveLength(2);
    h.checks[1]?.answer({ kind: "active", user: USER });
    await flush();
    expect(h.states).toEqual([{ kind: "signedIn", ...USER }]);
    expect(h.fake.forgotten).toBe(0);
    expectNoSecrets(h);
  });

  test("a launch restore that has not started is not run by a timer or a wake", async () => {
    const h = harness({ hasStoredAuthSession: withStoredAuthSession });
    h.account.checkAfterWake();
    await vi.advanceTimersByTimeAsync(2 * AUTH_SESSION_RECHECK_MS);
    expect(h.createClient).not.toHaveBeenCalled();
    expect(h.state).toEqual({ kind: "restoring" });
  });

  test("sends nothing without a stored session", async () => {
    const h = harness();
    await restore(h);
    h.account.checkAfterWake();
    await vi.advanceTimersByTimeAsync(2 * AUTH_SESSION_RECHECK_MS);
    expect(h.createClient).not.toHaveBeenCalled();
    expect(h.checks).toHaveLength(0);
  });
});
