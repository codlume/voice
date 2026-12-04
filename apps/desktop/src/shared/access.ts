import type { AccountState, Access } from "./api.ts";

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
