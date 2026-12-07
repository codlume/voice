/**
 * For a failure with nothing to show the user. Rethrows it as an uncaught error, which diagnostics
 * reports and a test fails on.
 */
export function report(error: unknown) {
  queueMicrotask(() => {
    throw error;
  });
}
