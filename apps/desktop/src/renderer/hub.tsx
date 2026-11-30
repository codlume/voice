import { createRoot } from "react-dom/client";

import "./style.css";
import { startRendererDiagnostics } from "./diagnostics.ts";
import { HubShell, HubShellSkeleton } from "./HubShell.tsx";
import { LocaleProvider } from "./locale.tsx";
import { useHistory } from "./useHistory.ts";
import { useSnapshot } from "./useSnapshot.ts";

function Hub() {
  const snapshot = useSnapshot();
  const history = useHistory();
  return snapshot && history ? (
    <LocaleProvider snapshot={snapshot}>
      <HubShell snapshot={snapshot} history={history} />
    </LocaleProvider>
  ) : (
    <HubShellSkeleton />
  );
}

startRendererDiagnostics();

createRoot(document.getElementById("root")!).render(<Hub />);
