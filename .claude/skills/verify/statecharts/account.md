# Account sign-in

This chart follows Settings > Account through Sign in with Google, the pasted code or callback URL (a second copy of Voice hands its URL to the running one), cancel, the 10-minute timeout, sign-in errors, a relaunch, a sign-in that expires or is revoked on the server, sign out, account deletion, and the unavailable build. [The Account feature map](../features/account.md) says how to drive each step.

```mermaid
---
title: "Account sign-in"
---
stateDiagram-v2
  state "Legend" as legend {
    lg0: Signed in
    lg1: Signing in
    lg2: Checking
    lg3: Error
    lg4: Signed out
    lg5: Breaks SignedOutKeepsNoToken
    lg6: Breaks SignedInOnlyWithLiveSignIn in some cases
    lg7: Path to the SignedInOnlyWithLiveSignIn or SignedOutKeepsNoToken bug
  }
  class lg0 teal
  class lg1 blue
  class lg2 blue
  class lg3 orange
  class lg4 tan
  class lg5 breaks
  class lg6 mayBreak
  class lg7 bugPath
  s0: Just launched, shows Signed out
  s1: Accounts unavailable
  s2: Signed out
  s3: Signing in
  s4: Error with Retry and Dismiss
  s5: Signed in
  s6: Signed out, old sign-in not yet ended on the server
  s7: Deleting account
  s8: Just launched, checking your sign-in
  [*] --> s0
  [*] --> s1
  s0 --> s2: Voice finds no stored sign-in
  s0 --> s3: you click Sign in with Google
  s2 --> s3: you click Sign in with Google
  s3 --> s0: you quit and reopen Voice
  s3 --> s2: you cancel, or 10 minutes pass
  s3 --> s4: the sign-in fails or the server cannot be reached
  s3 --> s3: your code arrives (paste, callback, or second copy)
  s4 --> s2: you click Dismiss
  s4 --> s3: you click Retry
  s3 --> s5: the server accepts your code
  s3 --> s6: you cancel, or 10 minutes pass
  s5 --> s7: you confirm Delete account
  s5 --> s8: you quit and reopen Voice
  s5 --> s5: the sign-in expires or is revoked on the server
  s5 --> s6: you click Sign out
  s6 --> s3: you click Sign in with Google
  s7 --> s2: the server deletes the account
  s7 --> s5: the deletion fails or the server cannot be reached
  s8 --> s5: Voice restores the stored sign-in
  s5 --> s4: Voice learns the sign-in ended
  s6 --> s2: Voice ends the old sign-in on the server
  s7 --> s4: Voice learns the sign-in ended
  classDef breaks fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834
  classDef mayBreak fill:#fff3e6,stroke:#e8730c,stroke-width:2.5px,color:#b85a06
  class s0 tan
  class s0 bugPath
  class s1 tan
  class s2 tan
  class s3 blue
  class s3 bugPath
  class s4 orange
  class s5 teal
  class s5 mayBreak
  class s5 bugPath
  class s6 tan
  class s6 breaks
  class s6 bugPath
  class s7 teal
  class s7 mayBreak
  class s8 blue
```

## Rules

- `SignedInOnlyWithStoredSignIn` holds. The page shows Signed in or Deleting account only while an auth session is stored.
- `SignedInOnlyWithLiveSignIn` breaks in Signed in and Deleting account. The page should show signed in only while the server still accepts the stored auth session.
- `LaunchShowsSignedOutOnlyWithoutStoredSignIn` holds. A launch with an auth session stored reads "Checking your sign-in" with no Sign in button until restore runs, so no click can retire the stored sign-in.
- `SignedOutOnlyWithoutStoredSignIn` holds. Once restore has run, Signed out means no auth session is stored. This covers cancel, the timeout, Dismiss, sign out, and a deleted account.
- `SignedOutKeepsNoToken` breaks in "Signed out, old sign-in not yet ended on the server". Sign out and cancel should leave no token on disk, but the token stays encrypted in `retired_auth_sessions` until the server confirms the old sign-in ended.
- `EndedSignInLeavesNothingStored` holds. An error, the expired or revoked message included, leaves no auth session stored, so Dismiss reaches a clean Signed out and Retry starts a fresh sign-in.
- `ErrorOffersRetryAndDismiss` holds. Every error offers both buttons, so no error is a dead end.
- `CancelReturnsToSignedOut` holds. Cancel works in both sign-in phases (waiting for the browser and redeeming the code) and lands on Signed out with no auth session stored.
- `OfflineNeverSignsOut` holds (a PROPERTY, so the chart does not mark it). While offline with an auth session stored, the page leaves Signed in, Deleting account, or "Just launched, checking your sign-in" only when you click Sign out or Sign in with Google.
- `NoStuckSigningIn` holds (a PROPERTY). With the sign-in timer running, Signing in always ends.
- `StrayCallbackChangesNothing` holds (a PROPERTY). A callback URL that arrives with no sign-in waiting, whether late, from before a restart, or forged by another app or a web page, leaves every page as it was.

## The `SignedInOnlyWithLiveSignIn` break

0. Just launched, shows Signed out
1. you click Sign in with Google: Signing in
2. your code arrives (paste, callback, or second copy): Signing in
3. the server accepts your code: Signed in
4. the sign-in expires or is revoked on the server: Signed in

Voice cannot see a server-side revocation until it asks. It asks at launch, when the hub gets focus at most once an hour, every 6 hours and after a wake while no dictation, transform or meeting runs, on a name save, and before a deletion. Until then the page stays Signed in, and while offline it stays Signed in indefinitely. This is the cost of `OfflineNeverSignsOut`. To verify, follow the Expired or revoked recipe. Focus within the check interval leaves the page signed in, and focus after it lands on "Your sign-in expired or was revoked."

## The `SignedOutKeepsNoToken` break

0. Just launched, shows Signed out
1. you click Sign in with Google: Signing in
2. your code arrives (paste, callback, or second copy): Signing in
3. you cancel, or 10 minutes pass: Signed out, old sign-in not yet ended on the server

If the server already set a session cookie when you cancel, Voice queues it for a server sign-out. Nothing drains the queue until the next launch, sign-in, or sign-out. Sign out while offline reaches the same state through "you click Sign out". The queued token never signs Voice back in. To verify, follow the Offline sign-out recipe and check `retired_auth_sessions` before and after the next launch.

## What the model leaves out

- The deletion confirmation dialog and its Cancel, the stale-session Sign in again flow, revoking the older session, and deleting while signed in as a different account. The model folds each into "the deletion fails".
- A stored auth session with no cached identity, from older builds or with safeStorage unavailable, and a restore whose auth client fails to load. Restore then reads Signed out until the server answers, and offline it stays Signed out. Sign in keeps that session until a code is redeemed, so a sign-in that fails, is cancelled, or times out leaves it for the next launch.
- Malformed codes and codes from another attempt. Pasted, they leave the attempt waiting with an alert. As a callback, they leave it waiting with nothing shown. Also a second code while one is redeemed.
- Name edits, except a save the server answers with 401, which counts as "Voice learns the sign-in ended".
- Quitting while a code is redeemed or a deletion runs, a sign-in blocked by "Voice is restarting", and how a callback with this attempt's state brings the hub forward. No other callback does.
- When checks run: the hourly limit on focus, the 6-hour timer, wakes, and waiting for idle. The model lets a check happen at any time.
- A session the server created whose response never reached Voice.

## What the chart hides

- "you quit and reopen Voice" from both Just launched states, Signed out, the old sign-in state, and the error.
- Restore, Dismiss, and a deleted account landing on "Signed out, old sign-in not yet ended on the server" while an older token is still queued.
- Steps that stay in one chart state: the network dropping or returning, a queued sign-out that fails or succeeds while another page shows, and a code arriving while Signing in (drawn only on a bug path).

## Regenerate

Run the sync check in [README.md](README.md#keep-the-charts-true).
