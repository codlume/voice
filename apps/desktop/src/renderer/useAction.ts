import { useCallback, useRef, useState } from "react";

import type { Handled } from "../shared/handled.ts";
import { actionErrorMessage } from "./actionError.ts";

type Run = (action: () => Promise<void>, fallback: string) => Handled<boolean>;

/**
 * Runs main-process actions. Each run starts a new attempt and clears the last error; only the
 * newest attempt's outcome sets `pending` and `error`, so a slow earlier attempt cannot overwrite it.
 */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const run = useCallback(async (action: () => Promise<void>, fallback: string) => {
    const id = ++latest.current;
    setError("");
    setPending(true);
    try {
      await action();
      return true;
    } catch (caught) {
      if (id === latest.current) setError(actionErrorMessage(caught, fallback));
      return false;
    } finally {
      if (id === latest.current) setPending(false);
    }
  }, []) as Run;

  return { pending, error, run, clearError: () => setError("") };
}
