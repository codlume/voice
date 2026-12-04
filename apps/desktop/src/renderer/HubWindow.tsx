import { SignInGate } from "./account/SignInGate.tsx";
import { HubShell, HubShellSkeleton, type AppPage } from "./HubShell.tsx";
import { LocaleProvider } from "./locale.tsx";
import { useHistory } from "./useHistory.ts";
import { useSnapshot } from "./useSnapshot.ts";

/** The Voice window: the sign-in gate while access is locked, otherwise the hub. */
export function HubWindow(props: { initialPage?: AppPage }) {
  const snapshot = useSnapshot();
  const history = useHistory();
  // The gate needs no history, so a locked window never waits on it.
  if (snapshot?.access === "locked") {
    return (
      <LocaleProvider snapshot={snapshot}>
        <SignInGate
          account={snapshot.account}
          hotkey={snapshot.settings.hotkey}
          meetingShortcut={snapshot.settings.meetingShortcut}
        />
      </LocaleProvider>
    );
  }
  return snapshot && history ? (
    <LocaleProvider snapshot={snapshot}>
      <HubShell snapshot={snapshot} history={history} {...props} />
    </LocaleProvider>
  ) : (
    <HubShellSkeleton />
  );
}
