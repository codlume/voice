import { createRoot } from "react-dom/client";

import "./style.css";
import { startRendererDiagnostics } from "./diagnostics.ts";
import { HubWindow } from "./HubWindow.tsx";

startRendererDiagnostics();

createRoot(document.getElementById("root")!).render(<HubWindow />);
