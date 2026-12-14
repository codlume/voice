import { SignInGate } from "./account/SignInGate.tsx";
import { Card } from "./Card.tsx";
import { HubShell, HubShellSkeleton, type AppPage } from "./HubShell.tsx";
import { LocaleProvider } from "./locale.tsx";
import { ReadFailed } from "./ReadFailed.tsx";
import { useHistory } from "./useHistory.ts";
import { useSnapshot } from "./useSnapshot.ts";

/** The Voice window: the sign-in gate while access is locked, otherwise the hub. */
export function HubWindow(props: { initialPage?: AppPage }) {
  const snapshot = useSnapshot();
  const history = useHistory();
  if (!snapshot) return <HubShellSkeleton />;
  // The gate needs no history, so a locked window never waits on it.
  if (snapshot.access === "locked") {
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
  return (
    <LocaleProvider snapshot={snapshot}>
      {history.kind === "read" ? (
        <HubShell snapshot={snapshot} history={history.value} {...props} />
      ) : (
        <HubShellSkeleton
          page={
            history.kind === "failed" ? (
              <Card>
                <ReadFailed messageKey="shellHistoryLoadFailed" retry={history.retry} />
              </Card>
            ) : undefined
          }
        />
      )}
    </LocaleProvider>
  );
}
