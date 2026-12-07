export function rethrowUncaught(error: unknown) {
  queueMicrotask(() => {
    throw error;
  });
}
