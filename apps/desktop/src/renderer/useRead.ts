import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

export type Read<T> =
  | { kind: "reading" }
  | { kind: "failed"; retry: () => void }
  | { kind: "read"; value: T };

export type Change<T> = (held: T | undefined) => T | undefined;

type Held<T> = { kind: "reading" } | { kind: "failed" } | { kind: "read"; value: T };

function ask<T>(get: () => Promise<T>, setHeld: Dispatch<SetStateAction<Held<T>>>) {
  void get().then(
    (value) => setHeld((current) => (current.kind === "read" ? current : { kind: "read", value })),
    () => setHeld((current) => (current.kind === "reading" ? { kind: "failed" } : current)),
  );
}

export function useRead<T>(
  get: () => Promise<T>,
  subscribe: (apply: (change: Change<T>) => void) => () => void,
): Read<T> {
  const [held, setHeld] = useState<Held<T>>({ kind: "reading" });
  useEffect(() => {
    const unsubscribe = subscribe((change) =>
      setHeld((current) => {
        const next = change(current.kind === "read" ? current.value : undefined);
        return next === undefined ? current : { kind: "read", value: next };
      }),
    );
    ask(get, setHeld);
    return unsubscribe;
  }, [get, subscribe]);
  if (held.kind !== "failed") return held;
  return {
    kind: "failed",
    retry: () => {
      setHeld({ kind: "reading" });
      ask(get, setHeld);
    },
  };
}
