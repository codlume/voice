import type { MicrophoneTest, PermissionState } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";

export const HEARD_LEVEL = 0.2;
export const QUIET_AFTER_MS = 3000;

type MicrophoneTestStatus = { text: string; failed: boolean };

export function microphoneTestStatus(
  test: MicrophoneTest,
  permission: PermissionState,
  { heard, quiet, accessRequested }: { heard: boolean; quiet: boolean; accessRequested: boolean },
  locale?: string,
): MicrophoneTestStatus | null {
  if (test.kind === "starting")
    return { text: t(locale, "general.microphoneTestStarting"), failed: false };
  if (test.kind === "listening") {
    if (heard) return { text: t(locale, "general.microphoneTestHeard"), failed: false };
    if (quiet) return { text: t(locale, "general.microphoneTestQuiet"), failed: false };
    return { text: t(locale, "general.microphoneTestListening"), failed: false };
  }
  if (accessRequested && permission !== "granted")
    return { text: t(locale, "general.microphoneTestNeedsAccess"), failed: false };
  if (test.kind === "failed") return { text: test.message, failed: true };
  return null;
}

export type MicrophoneTestAction =
  | { kind: "stop"; label: string }
  | { kind: "requestAccess"; label: string }
  | { kind: "start"; label: string; disabled: boolean };

export function microphoneTestAction(
  test: MicrophoneTest,
  permission: PermissionState,
  canTest: boolean,
  locale?: string,
): MicrophoneTestAction {
  if (test.kind === "starting" || test.kind === "listening")
    return { kind: "stop", label: t(locale, "general.microphoneTestStop") };
  const label = t(locale, "general.microphoneTest");
  if (permission !== "granted") return { kind: "requestAccess", label };
  return { kind: "start", label, disabled: !canTest };
}
