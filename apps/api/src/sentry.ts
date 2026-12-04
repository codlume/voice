import {
  httpServerIntegration,
  type Breadcrumb,
  type CloudflareOptions,
  type Event,
} from "@sentry/cloudflare";

// The OAuth callback URL carries the code and state, and the session cookie rides in the headers,
// so a report keeps only the request's method and its URL without the query.
const withoutQuery = (url: string) => url.replace(/[?#].*$/s, "");

// Drizzle appends a failed query's bound values (client IPs, emails, session tokens) to its message.
const withoutQueryParams = (message: string) => message.replace(/\nparams: .*$/s, "");

export function scrubEvent<E extends Event>(event: E): E {
  const scrubbed = { ...event };
  if (event.request) {
    const { method, url } = event.request;
    scrubbed.request = { ...(method && { method }), ...(url && { url: withoutQuery(url) }) };
  }
  if (event.exception?.values) {
    scrubbed.exception = {
      values: event.exception.values.map((exception) =>
        exception.value ? { ...exception, value: withoutQueryParams(exception.value) } : exception,
      ),
    };
  }
  // Cloudflare derives the timezone from the client's location.
  if (event.contexts?.["culture"]) {
    const { culture: _, ...contexts } = event.contexts;
    scrubbed.contexts = contexts;
  }
  return scrubbed;
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const url = breadcrumb.data?.["url"];
  if (typeof url !== "string") return breadcrumb;
  return { ...breadcrumb, data: { ...breadcrumb.data, url: withoutQuery(url) } };
}

// The SDK reads SENTRY_DSN, SENTRY_ENVIRONMENT and SENTRY_RELEASE from the Worker env itself.
// Without SENTRY_DSN it sends nothing, which keeps local dev, tests and the verify Worker offline.
export const sentryOptions = (): CloudflareOptions => ({
  sendDefaultPii: false,
  // The body would be read only to be dropped, and it holds OAuth codes and PKCE verifiers.
  integrations: [httpServerIntegration({ maxRequestBodySize: "none" })],
  beforeSend: scrubEvent,
  beforeBreadcrumb: scrubBreadcrumb,
});
