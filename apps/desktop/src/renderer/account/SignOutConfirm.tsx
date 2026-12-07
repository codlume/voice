import { useState } from "react";

import { t } from "../../shared/i18n/catalog.ts";
import { liveMeeting } from "../../shared/meetings.ts";
import { ConfirmDialog } from "../ConfirmDialog.tsx";
import { useLocale } from "../locale.tsx";
import { hubApi } from "../voice.ts";

/**
 * With the sign-in gate on, signing out locks the window, so sign-out asks first. Without the gate
 * it signs out at once.
 */
export function useSignOutConfirm(signInGate: boolean, signOut: () => void) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const openFor = (live: boolean) => {
    setRecording(live);
    setOpen(true);
  };
  const ask = () => {
    if (!signInGate) return signOut();
    // Read when asked rather than subscribed, so the hub reads no meetings for a rare dialog.
    void hubApi()
      .getMeetings()
      .then(({ meetings }) => liveMeeting(meetings) !== null)
      .then(openFor, () => openFor(false));
  };
  const description = [
    t(locale, "account.signOutDialogDescription"),
    ...(recording ? [t(locale, "account.signOutDialogMeeting")] : []),
  ].join(" ");
  const dialog = signInGate && (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title={t(locale, "account.signOutDialogTitle")}
      description={description}
      actions={[{ label: t(locale, "account.signOut"), variant: "primary", onClick: signOut }]}
    />
  );
  return { ask, dialog };
}
