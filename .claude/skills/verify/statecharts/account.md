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
  s0: Just launched, shows Signed out (locked by the sign-in gate)
  s1: Just launched, checking your sign-in
  s2: Accounts unavailable
  s3: Signed out (locked by the sign-in gate)
  s4: Signing in (locked by the sign-in gate)
  s5: Error with Retry and Dismiss (locked by the sign-in gate)
  s6: Signed in
  s7: Signed out, old sign-in not yet ended on the server (locked by the sign-in gate)
  s8: Deleting account
  [*] --> s0
  [*] --> s1
  [*] --> s2
  s0 --> s3: Voice finds no stored sign-in
  s0 --> s4: you click Sign in with Google
  s1 --> s3: Voice cannot read the stored sign-in
  s3 --> s4: you click Sign in with Google
  s4 --> s0: you quit and reopen Voice
  s4 --> s3: you cancel, or 10 minutes pass
  s4 --> s5: the sign-in fails or the server cannot be reached
  s4 --> s4: your code arrives (paste, callback, or second copy)
  s5 --> s3: you click Dismiss
  s5 --> s4: you click Retry
  s4 --> s6: the server accepts your code
  s4 --> s7: you cancel, or 10 minutes pass
  s6 --> s8: you confirm Delete account
  s6 --> s1: you quit and reopen Voice
  s6 --> s6: the sign-in expires or is revoked on the server
  s6 --> s7: you click Sign out
  s7 --> s4: you click Sign in with Google
  s8 --> s3: the server deletes the account
  s8 --> s6: the deletion fails or the server cannot be reached
  s1 --> s6: Voice restores the stored sign-in (cached identity, or the server confirms it)
  s6 --> s5: Voice learns the sign-in ended
  s7 --> s3: Voice ends the old sign-in on the server
  s8 --> s5: Voice learns the sign-in ended
  s1 --> s5: Voice learns the sign-in ended
  classDef breaks fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834
  classDef mayBreak fill:#fff3e6,stroke:#e8730c,stroke-width:2.5px,color:#b85a06
  class s0 tan
  class s0 bugPath
  class s1 blue
  class s2 tan
  class s3 tan
  class s4 blue
  class s4 bugPath
  class s5 orange
  class s6 teal
  class s6 mayBreak
  class s6 bugPath
  class s7 tan
  class s7 breaks
  class s7 bugPath
  class s8 teal
  class s8 mayBreak
```

## Access

The sign-in gate is a build flag. With it on, a dictation, transform, meeting, or mic test starts only while access is open: the account service is unavailable, or an auth session is stored. "Just launched, checking your sign-in", Signed in, and Deleting account are open. A state marked "locked by the sign-in gate" is locked when the gate is on. With the gate off, every state is open. Work that already runs keeps running through any account change, sign out and a deleted account included.

## Rules

- `SignedInOnlyWithStoredSignIn` holds. The page shows Signed in or Deleting account only while an auth session is stored.
- `SignedInOnlyWithLiveSignIn` breaks in Signed in and Deleting account. The page should show signed in only while the server still accepts the stored auth session.
- `LaunchShowsSignedOutOnlyWithoutStoredSignIn` holds. A launch with an auth session stored reads "Checking your sign-in" with no Sign in button until restore decides, so no click can retire the stored sign-in.
- `RestoreNeverSignsOutWithCookie` holds. While an auth session is stored, no step takes "Just launched, checking your sign-in" to Signed out. An auth client that fails to load, a missing cached identity, and a server that cannot be reached or gives no clear answer all leave the page checking, and a hub focus, a wake, or a backoff timer tries again. Restore reads Signed out only when this launch holds no auth session.
- `SignedOutOnlyWithoutStoredSignIn` holds. Once restore has run, Signed out means no auth session is stored. This covers cancel, the timeout, Dismiss, sign out, and a deleted account.
- `SignedOutKeepsNoToken` breaks in "Signed out, old sign-in not yet ended on the server". Sign out and cancel should leave no token on disk, but the token stays encrypted in `retired_auth_sessions` until the server confirms the old sign-in ended.
- `EndedSignInLeavesNothingStored` holds. An error, the expired or revoked message included, leaves no auth session stored, so Dismiss reaches a clean Signed out and Retry starts a fresh sign-in.
- `ErrorOffersRetryAndDismiss` holds. Every error offers both buttons, so no error is a dead end.
- `StoredCookieNeverLocked` holds. While an auth session is stored, new work can start, whether Voice is checking the sign-in, signed in, offline, or deleting the account.
- `CancelReturnsToSignedOut` holds. Cancel works in both sign-in phases (waiting for the browser and redeeming the code) and lands on Signed out with no auth session stored.
- `OfflineNeverSignsOut` holds (a PROPERTY, so the chart does not mark it). While offline with an auth session stored, the page leaves Signed in, Deleting account, or "Just launched, checking your sign-in" only when you click Sign out or Sign in with Google.
- `NoStuckSigningIn` holds (a PROPERTY). With the sign-in timer running, Signing in always ends.
- `StrayCallbackChangesNothing` holds (a PROPERTY). A callback URL that arrives with no sign-in waiting, whether late, from before a restart, or forged by another app or a web page, leaves every page as it was.
- `NoWorkStartsWhileLocked` holds (a PROPERTY). No step starts work while access is locked.
- `LockNeverStopsWork` holds (a PROPERTY). Only the work ending or quitting Voice stops running work. No sign out, deletion, expired sign-in, or error does.

## The `SignedInOnlyWithLiveSignIn` break

0. Just launched, shows Signed out (locked by the sign-in gate)
1. you click Sign in with Google: Signing in (locked by the sign-in gate)
2. your code arrives (paste, callback, or second copy): Signing in (locked by the sign-in gate)
3. the server accepts your code: Signed in
4. the sign-in expires or is revoked on the server: Signed in

Voice cannot see a server-side revocation until it asks. It asks at launch, when the hub gets focus at most once an hour, every 6 hours and after a wake while no dictation, transform or meeting runs, on a name save, and before a deletion. Until then the page stays Signed in, and while offline it stays Signed in indefinitely. This is the cost of `OfflineNeverSignsOut`. To verify, follow the Expired or revoked recipe. Focus within the check interval leaves the page signed in, and focus after it lands on "Your sign-in expired or was revoked."

## The `SignedOutKeepsNoToken` break

0. Just launched, shows Signed out (locked by the sign-in gate)
1. you click Sign in with Google: Signing in (locked by the sign-in gate)
2. your code arrives (paste, callback, or second copy): Signing in (locked by the sign-in gate)
3. you cancel, or 10 minutes pass: Signed out, old sign-in not yet ended on the server (locked by the sign-in gate)

If the server already set a session cookie when you cancel, Voice queues it for a server sign-out. Nothing drains the queue until the next launch, sign-in, or sign-out. Sign out while offline reaches the same state through "you click Sign out". The queued token never signs Voice back in. To verify, follow the Offline sign-out recipe and check `retired_auth_sessions` before and after the next launch.

## What the model leaves out

- The deletion confirmation dialog and its Cancel, the stale-session Sign in again flow, revoking the older session, and deleting while signed in as a different account. The model folds each into "the deletion fails".
- Whether an identity is cached and whether the auth client loads. The model lets restore show Signed in from the cache at any time. A missing identity, a client that fails to load, and an unreachable or unclear server answer are all the page staying on "Just launched, checking your sign-in".
- What becomes of a stored auth session that safeStorage cannot decrypt. The model has such a launch only as a start, with no auth session, and it goes to Signed out. In the app it can also follow Signed in, the item stays on disk, a later launch that can decrypt it restores it, and a sign-in retires it only once a code is redeemed.
- Malformed codes and codes from another attempt. Pasted, they leave the attempt waiting with an alert. As a callback, they leave it waiting with nothing shown. Also a second code while one is redeemed.
- Name edits, except a save the server answers with 401, which counts as "Voice learns the sign-in ended".
- Quitting while a code is redeemed or a deletion runs, a sign-in blocked by "Voice is restarting", and how a callback with this attempt's state brings the hub forward. No other callback does.
- When checks run: the hourly limit on focus, the 6-hour timer, wakes, and waiting for idle. The model lets a check happen at any time.
- A session the server created whose response never reached Voice.
- Which kind of work runs, and more than one at a time. The model has one flag for any dictation, transform, meeting, or mic test.
- The Sign in again for account deletion keeps the stored auth session until the new code redeems, so access stays open. The model folds that flow into "the deletion fails", where the page stays Signed in.

## What the chart hides

- "you quit and reopen Voice" from both Just launched states, Signed out, the old sign-in state, and the error.
- Restore, Dismiss, and a deleted account landing on "Signed out, old sign-in not yet ended on the server" while an older token is still queued.
- Steps that stay in one chart state: work starting or ending, the network dropping or returning, a queued sign-out that fails or succeeds while another page shows, and a code arriving while Signing in (drawn only on a bug path).

## Regenerate

Run the sync check in [README.md](README.md#keep-the-charts-true).
