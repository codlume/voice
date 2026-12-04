---- MODULE account ----
\* Settings > Account: Google sign-in, restore, sign out, and deletion.
\* Modeled from apps/desktop/src/main/account.ts and account-client.ts.

\* page is what the Account page shows. A new process starts in "restoring" when an item is stored
\* under the cookie key and in "launching", the signedOut state before restore() runs, when none is.
\* "waiting" and "finishing" are the two phases of signingIn.
\* cookie is the stored auth session: "live" while the server accepts it, "ended" once the
\* server expired or revoked it without Voice knowing yet. "restoring" with no cookie is a stored
\* item this launch cannot read as an auth session, because safeStorage cannot decrypt.
\* queue is the encrypted retired_auth_sessions list. "ending" means a drain runs in this process,
\* "waiting" means the next launch, sign-in, or sign-out tries again.
\* gate is the sign-in gate build flag, fixed for the process. working is a dictation, transform,
\* meeting, or microphone test that runs.
VARIABLES page, cookie, queue, online, gate, working

vars == <<page, cookie, queue, online, gate, working>>

SigningIn == {"waiting", "finishing"}
ShownSignedIn == {"signedIn", "deleting"}

Init ==
  /\ page \in {"unavailable", "launching", "restoring"}
  /\ cookie = "none"
  /\ queue = "empty"
  /\ online \in BOOLEAN
  /\ gate \in BOOLEAN
  /\ working = FALSE

\* accessFor() in access.ts: whether new work may start. Like the code, it reads the page as a
\* stand-in for a stored auth session, and StoredCookieNeverLocked checks that stand-in.
Access ==
  IF ~gate \/ page \in {"unavailable", "restoring"} \cup ShownSignedIn THEN "open" ELSE "locked"

\* restore(), run again while the page is "restoring" on hub focus, on wake, and by a backoff
\* timer. The loaded auth client drains queued sign-outs. No action covers a client that fails to
\* load, a missing cached identity, or a server that is unreachable or gives no clear answer: each
\* leaves the page "restoring" with the cookie kept.
Drained == IF queue = "empty" THEN "empty" ELSE "ending"

\* The only way restore reads signed out: this launch holds no auth session.
RestoreFindsNoSignIn ==
  /\ page \in {"restoring", "launching"}
  /\ cookie = "none"
  /\ page' = "signedOut"
  /\ queue' = Drained
  /\ UNCHANGED <<cookie, online, gate, working>>

\* A cached identity shows signed in before the server answers.
RestoreFromCache ==
  /\ page = "restoring"
  /\ cookie # "none"
  /\ page' = "signedIn"
  /\ queue' = Drained
  /\ UNCHANGED <<cookie, online, gate, working>>

\* With no cached identity, the server's answer signs in.
ServerConfirmsSignIn ==
  /\ page = "restoring"
  /\ online
  /\ cookie = "live"
  /\ page' = "signedIn"
  /\ queue' = Drained
  /\ UNCHANGED <<cookie, online, gate, working>>

\* signIn() from signedOut, or from error through Retry. restoring offers no button and signIn()
\* ignores it.
SignInStarts ==
  /\ page' = "waiting"
  /\ UNCHANGED <<cookie, queue, online, gate, working>>

\* A pasted code, a callback URL, or a second instance's argv, all with this attempt's state.
YourCodeArrives ==
  /\ page = "waiting"
  /\ page' = "finishing"
  /\ cookie' = "none"
  /\ queue' = IF cookie = "none" /\ queue = "empty" THEN "empty" ELSE "ending"
  /\ UNCHANGED <<online, gate, working>>

ServerAcceptsCode ==
  /\ page = "finishing"
  /\ online
  /\ page' = "signedIn"
  /\ cookie' = "live"
  /\ UNCHANGED <<queue, online, gate, working>>

\* The browser does not open, the server rejects the code, or the server cannot be reached.
SignInFails ==
  /\ page \in SigningIn
  /\ page' = "error"
  /\ UNCHANGED <<cookie, queue, online, gate, working>>

\* leave() aborts the exchange, and redeem() queues a cookie the server already set.
SignInLeft ==
  /\ page' = "signedOut"
  /\ cookie' = "none"
  /\ \/ queue' = queue
     \/ page = "finishing" /\ online /\ queue = "empty" /\ queue' = "waiting"
  /\ UNCHANGED <<online, gate, working>>

YouCancel == page \in SigningIn /\ SignInLeft
TimesOut == page \in SigningIn /\ SignInLeft

\* handleCallbackUrl() with no attempt waiting: a late, replayed, or forged callback, or one from
\* before a restart. The model leaves out the hub, which stays where it was.
StrayCallback ==
  /\ page \notin SigningIn
  /\ UNCHANGED vars

CallbackArrives == YourCodeArrives \/ StrayCallback

YouClickSignIn == page \in {"launching", "signedOut"} /\ SignInStarts
YouRetry == page = "error" /\ SignInStarts

YouDismiss ==
  /\ page = "error"
  /\ page' = "signedOut"
  /\ UNCHANGED <<cookie, queue, online, gate, working>>

\* signOut(): retireAuthSession() queues the cookie and forgets it, then the queue drains.
YouSignOut ==
  /\ page = "signedIn"
  /\ page' = "signedOut"
  /\ cookie' = "none"
  /\ queue' = "ending"
  /\ UNCHANGED <<online, gate, working>>

VoiceEndsOldSignIn ==
  /\ queue = "ending"
  /\ online
  /\ queue' = "empty"
  /\ UNCHANGED <<page, cookie, online, gate, working>>

OldSignInStaysQueued ==
  /\ queue = "ending"
  /\ queue' = "waiting"
  /\ UNCHANGED <<page, cookie, online, gate, working>>

ServerEndsSignIn ==
  /\ cookie = "live"
  /\ cookie' = "ended"
  /\ UNCHANGED <<page, queue, online, gate, working>>

\* checkAuthSession() at launch, on hub focus (at most hourly once signed in), every 6 hours while
\* idle, on wake, a name save answered 401, or the deletion pre-check. forget() clears the cookie and
\* the identity.
VoiceLearnsSignInEnded ==
  /\ page \in ShownSignedIn \cup {"restoring"}
  /\ online
  /\ cookie = "ended"
  /\ page' = "error"
  /\ cookie' = "none"
  /\ queue' = IF page = "restoring" THEN Drained ELSE queue
  /\ UNCHANGED <<online, gate, working>>

YouConfirmDeletion ==
  /\ page = "signedIn"
  /\ page' = "deleting"
  /\ UNCHANGED <<cookie, queue, online, gate, working>>

ServerDeletesAccount ==
  /\ page = "deleting"
  /\ online
  /\ cookie = "live"
  /\ page' = "signedOut"
  /\ cookie' = "none"
  /\ UNCHANGED <<queue, online, gate, working>>

\* Offline, a server error, a stale session that needs a new sign-in, or another account.
DeletionFails ==
  /\ page = "deleting"
  /\ page' = "signedIn"
  /\ UNCHANGED <<cookie, queue, online, gate, working>>

\* dispose() and a new process. Drains in flight die, the queue stays on disk, and quitting ends
\* any running work.
YouRestart ==
  /\ page \notin {"unavailable", "finishing", "deleting"}
  /\ page' = IF cookie # "none" \/ page = "restoring" THEN "restoring" ELSE "launching"
  /\ queue' = IF queue = "empty" THEN "empty" ELSE "waiting"
  /\ working' = FALSE
  /\ UNCHANGED <<cookie, online, gate>>

NetworkDrops == online /\ online' = FALSE /\ UNCHANGED <<page, cookie, queue, gate, working>>
NetworkReturns == ~online /\ online' = TRUE /\ UNCHANGED <<page, cookie, queue, gate, working>>

\* Work starts only on explicit user input, so the model needs no fairness for it.
StartWork ==
  /\ ~working
  /\ Access = "open"
  /\ working' = TRUE
  /\ UNCHANGED <<page, cookie, queue, online, gate>>

FinishWork ==
  /\ working
  /\ working' = FALSE
  /\ UNCHANGED <<page, cookie, queue, online, gate>>

Next ==
  \/ RestoreFindsNoSignIn
  \/ RestoreFromCache
  \/ ServerConfirmsSignIn
  \/ YouClickSignIn
  \/ CallbackArrives
  \/ ServerAcceptsCode
  \/ SignInFails
  \/ YouCancel
  \/ TimesOut
  \/ YouRetry
  \/ YouDismiss
  \/ YouSignOut
  \/ VoiceEndsOldSignIn
  \/ OldSignInStaysQueued
  \/ ServerEndsSignIn
  \/ VoiceLearnsSignInEnded
  \/ YouConfirmDeletion
  \/ ServerDeletesAccount
  \/ DeletionFails
  \/ YouRestart
  \/ NetworkDrops
  \/ NetworkReturns
  \/ StartWork
  \/ FinishWork

\* The sign-in timer always runs, so a waiting sign-in ends.
Spec == Init /\ [][Next]_vars /\ WF_vars(TimesOut)

\* Rules.

SignedInOnlyWithStoredSignIn == page \in ShownSignedIn => cookie # "none"

SignedInOnlyWithLiveSignIn == page \in ShownSignedIn => cookie = "live"

SignedOutOnlyWithoutStoredSignIn == page = "signedOut" => cookie = "none"

LaunchShowsSignedOutOnlyWithoutStoredSignIn == page = "launching" => cookie = "none"

SignedOutKeepsNoToken == page = "signedOut" => queue = "empty"

RestoreNeverSignsOutWithCookie ==
  (page = "restoring" /\ cookie # "none") => ~ENABLED (Next /\ page' = "signedOut")

EndedSignInLeavesNothingStored == page = "error" => cookie = "none"

ErrorOffersRetryAndDismiss == page = "error" => (ENABLED YouRetry /\ ENABLED YouDismiss)

CancelReturnsToSignedOut ==
  page \in SigningIn => ENABLED (YouCancel /\ page' = "signedOut" /\ cookie' = "none")

OfflineNeverSignsOut ==
  [][(~online /\ cookie # "none" /\ page \in ShownSignedIn \cup {"restoring"})
      => (page' \in ShownSignedIn \cup {"restoring"} \/ YouSignOut \/ YouClickSignIn)]_vars

NoStuckSigningIn == page \in SigningIn ~> page \notin SigningIn

StrayCallbackChangesNothing == [][page \notin SigningIn /\ CallbackArrives => UNCHANGED vars]_vars

StoredCookieNeverLocked == cookie # "none" => Access = "open"

NoWorkStartsWhileLocked == [][~working /\ working' => Access = "open"]_vars

LockNeverStopsWork == [][working /\ ~working' => FinishWork \/ YouRestart]_vars

====
