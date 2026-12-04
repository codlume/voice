import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { scrubBreadcrumb, scrubEvent } from "../src/sentry.ts";

const dsn = "https://publickey@ingest.sentry.test/4510";
const envelopes: string[] = [];
const server = setupServer(
  http.post("https://ingest.sentry.test/api/4510/envelope/", async ({ request }) => {
    envelopes.push(await request.text());
    return HttpResponse.json({});
  }),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  envelopes.length = 0;
  vi.restoreAllMocks();
});
afterAll(() => server.close());

// A D1 outage: every statement fails, so the first auth request errors inside its route, and
// Drizzle wraps the failure in an error that quotes the query's bound values.
const unavailable = () => Promise.reject(new Error("D1_ERROR: database unavailable"));
const failingStatement = {
  bind: () => failingStatement,
  all: unavailable,
  raw: unavailable,
  first: unavailable,
  run: unavailable,
};
const failingDb = { prepare: () => failingStatement, batch: unavailable } as unknown as D1Database;

const callbackUrl =
  "https://api.test/api/auth/callback/google?code=oauth-code-7731&state=oauth-state-4410";

async function failCallback(sentryEnv: Record<string, string>) {
  // A fresh module, so Better Auth is created against the failing database instead of reusing
  // an instance an earlier request built.
  vi.resetModules();
  const { default: worker } = await import("../src/index.ts");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const ctx = createExecutionContext();
  const response = await worker.fetch(
    new Request(callbackUrl, {
      headers: {
        cookie: "better-auth.session_token=session-cookie-9912",
        "cf-connecting-ip": "198.18.77.31",
      },
    }),
    { ...env, DB: failingDb, ...sentryEnv },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

function parseEnvelope(text: string) {
  const [header, itemHeader, payload] = text.split("\n");
  return {
    header: JSON.parse(header ?? ""),
    itemType: JSON.parse(itemHeader ?? "").type,
    event: JSON.parse(payload ?? ""),
  };
}

describe("Sentry reporting", () => {
  it("sends a route error with the Worker's environment and release and without the URL query, cookie or Drizzle's bound values (catches errors Hono swallows, unlabelled reports and leaked OAuth codes or client IPs)", async () => {
    const response = await failCallback({
      SENTRY_DSN: dsn,
      SENTRY_ENVIRONMENT: "stable",
      SENTRY_RELEASE: "voice-api@0.21.0",
    });

    expect(response.status).toBe(500);
    expect(envelopes).toHaveLength(1);
    const raw = envelopes[0] ?? "";
    const { header, itemType, event } = parseEnvelope(raw);
    expect(itemType).toBe("event");
    expect(header.trace).toMatchObject({ environment: "stable", release: "voice-api@0.21.0" });
    expect(event).toMatchObject({ environment: "stable", release: "voice-api@0.21.0" });
    const values = event.exception.values.map((exception: { value: string }) => exception.value);
    expect(values).toContain("D1_ERROR: database unavailable");
    expect(values.some((value: string) => value.startsWith("Failed query: "))).toBe(true);
    expect(event.tags.requestId).toBe(response.headers.get("X-Request-Id"));
    expect(event.request).toEqual({
      method: "GET",
      url: "https://api.test/api/auth/callback/google",
    });
    for (const secret of [
      "oauth-code-7731",
      "oauth-state-4410",
      "session-cookie-9912",
      "198.18.77.31",
    ])
      expect(raw).not.toContain(secret);
  });

  it("sends nothing without SENTRY_DSN (catches local dev, tests or the verify Worker reporting)", async () => {
    const response = await failCallback({});

    expect(response.status).toBe(500);
    expect(envelopes).toEqual([]);
  });
});

describe("scrubEvent", () => {
  it("keeps only the method and the URL without its query or fragment", () => {
    const scrubbed = scrubEvent({
      type: undefined,
      request: {
        method: "POST",
        url: "https://api.test/api/auth/callback/google?code=c&state=s#frag",
        query_string: "code=c&state=s",
        cookies: { "better-auth.session_token": "t" },
        headers: { cookie: "t", authorization: "Bearer t", "user-agent": "Voice" },
        data: { code: "c", code_verifier: "v" },
        env: { REMOTE_ADDR: "198.18.0.1" },
      },
      tags: { requestId: "r" },
    });

    expect(scrubbed).toEqual({
      type: undefined,
      request: { method: "POST", url: "https://api.test/api/auth/callback/google" },
      tags: { requestId: "r" },
    });
  });

  it("drops Drizzle's bound values from exception messages and the client's timezone", () => {
    const scrubbed = scrubEvent({
      type: undefined,
      exception: {
        values: [
          { type: "Error", value: "D1_ERROR: no such table: session" },
          {
            type: "Error",
            value:
              'Failed query: select "id" from "session" where "token" = ?\nparams: token-5521,ada@example.com',
          },
        ],
      },
      contexts: { culture: { timezone: "Europe/Warsaw" }, runtime: { name: "cloudflare" } },
    });

    expect(scrubbed.exception?.values?.map((exception) => exception.value)).toEqual([
      "D1_ERROR: no such table: session",
      'Failed query: select "id" from "session" where "token" = ?',
    ]);
    expect(scrubbed.contexts).toEqual({ runtime: { name: "cloudflare" } });
  });

  it("leaves an event without a request unchanged", () => {
    const event = { type: undefined, message: "sweep failed" } as const;
    expect(scrubEvent(event)).toEqual(event);
  });
});

describe("scrubBreadcrumb", () => {
  it("drops the query from a fetch breadcrumb's URL and keeps the rest", () => {
    expect(
      scrubBreadcrumb({
        category: "fetch",
        data: { method: "GET", url: "https://oauth2.googleapis.com/x?token=t", status_code: 200 },
      }),
    ).toEqual({
      category: "fetch",
      data: { method: "GET", url: "https://oauth2.googleapis.com/x", status_code: 200 },
    });
  });

  it("leaves a breadcrumb without a URL unchanged", () => {
    const breadcrumb = { category: "console", message: '{"requestId":"r","status":500}' };
    expect(scrubBreadcrumb(breadcrumb)).toBe(breadcrumb);
  });
});
