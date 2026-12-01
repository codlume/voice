import type { AccountIdentity, AccountName, AccountState } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";

const GOOGLE_INITIAL = "G";

export function initials({ firstName, lastName }: AccountName): string {
  const letters = [firstName, lastName].map((part) => [...part.trim()][0] ?? "").join("");
  return (letters || GOOGLE_INITIAL).toUpperCase();
}

export function accountName(identity: AccountIdentity, locale?: string): string {
  return identity.name.trim() || t(locale, "accountUnnamed");
}

export function accountRow(
  state: Exclude<AccountState, { kind: "signedIn" }>,
  locale?: string,
): {
  title: string;
  detail: string;
} {
  switch (state.kind) {
    case "unavailable":
      return { title: t(locale, "account.unavailable"), detail: state.reason };
    case "restoring":
      return {
        title: t(locale, "account.restoringTitle"),
        detail: t(locale, "account.restoringDetail"),
      };
    case "signedOut":
      return {
        title: t(locale, "account.signedOutTitle"),
        detail: t(locale, "account.signedOutDetail"),
      };
    case "signingIn":
      return {
        title:
          state.purpose === "deleteAccount"
            ? t(locale, "account.signInToDelete")
            : t(locale, "account.finishSigningIn"),
        detail: t(locale, "account.signingInDetail"),
      };
    case "error":
      return { title: state.message, detail: t(locale, "account.errorDetail") };
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

const DECOY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function emailDecoy(email: string): string {
  return Array.from(email, (char, index) =>
    "@.-_".includes(char) ? char : DECOY_ALPHABET[(index * 7) % DECOY_ALPHABET.length],
  ).join("");
}
