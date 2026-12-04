import type { Store } from "./store.ts";
import type { ReleaseConfig } from "./updates.ts";

export const SIGN_IN_NOTICE_MS = 1500;

export const signInGateEnabled = ({
  development,
  release,
  env,
}: {
  development: boolean;
  release: ReleaseConfig | null;
  env: NodeJS.ProcessEnv;
}) => release?.channel === "nightly" || (development && env.VOICE_SIGN_IN_GATE === "1");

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
