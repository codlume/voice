import type { AccountState, Access } from "../shared/api.ts";
import type { Store } from "./store.ts";

export const SIGN_IN_NOTICE_MS = 1500;

export const signInGateEnabled = ({
  development,
  env,
}: {
  development: boolean;
  env: NodeJS.ProcessEnv;
}) => development && env.VOICE_SIGN_IN_GATE === "1";

export function accessFor(account: AccountState, gate: boolean): Access {
  if (!gate) return "open";
  switch (account.kind) {
    case "unavailable":
    case "restoring":
    case "signedIn":
      return "open";
    case "signingIn":
      // A re-auth for deletion keeps the stored session until the new sign-in redeems.
      return account.purpose === "deleteAccount" ? "open" : "locked";
    case "signedOut":
    case "error":
      return "locked";
  }
}

export function createStartGuard(store: Store) {
  let hide: NodeJS.Timeout | undefined;
  return function refuseWhenLocked(): boolean {
    if (store.state.access === "open") return false;
    clearTimeout(hide);
    store.update((s) => (s.signInNotice ? s : { ...s, signInNotice: true }));
    hide = setTimeout(
      () => store.update((s) => ({ ...s, signInNotice: false })),
      SIGN_IN_NOTICE_MS,
    );
    hide.unref?.();
    return true;
  };
}
