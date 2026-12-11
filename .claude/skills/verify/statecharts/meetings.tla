---- MODULE meetings ----
\* One meeting from Start to its final transcript, as apps/desktop/src/main/meeting-lifecycle.ts
\* steps it, meeting-recorder.ts runs its effects, and the helper records into mic.pcm and system.pcm.
\* meeting.json saves the meeting's audio state as one field: present, deleting or gone. Every delete
\* saves deleting first, removes every audio file, then saves gone, and recovery runs that delete again.
\* Deleting the whole meeting removes meeting.json first, then removes its folder on its own, and
\* every launch removes a meeting folder that has no meeting.json.
\* With the meetings setting Recognize voices on, the final pass also saves the meeting's speaker
\* voiceprints in voices.json in its folder. Turning the setting off removes every voices.json, and
\* so does each launch while it is off.

VARIABLES
    status,    \* the meeting's status; "resuming" and "reopening" are the code's starting from paused and from ready
    helper,    \* idle, opening (the last meeting.start is wanted and not answered) or capturing (appends to the files)
    late,      \* the last meeting.start is unanswered, the meeting no longer wants it, and it can make mic.pcm
    old,       \* an answer to an older meeting.start, one sent before the last, is still on its way
    intent,    \* you pressed Start or Resume and have not stopped or paused since
    audio,     \* meeting.json's audio field: none (no meeting.json), present, deleting or gone
    files,     \* the audio files on disk: none, empty, audio, or part (a failed delete removed some)
    removing,  \* a delete of every audio file, or the removal of a deleted meeting's folder, runs (memory only)
    after,     \* none, or resume: Resume waits for this delete, then starts new files
    final,     \* everything recorded has a final transcript saved
    failed,    \* finalPassFailed: the notice offers Try again and Delete audio
    lost,      \* Voice dropped audio that had no final transcript without you asking
    tray,      \* the tray item's label
    stale,     \* the helper began appending to audio that has its final transcript and no Try again
    stray,     \* a resume of a finished meeting ended and did not start deleting its files
    cut,       \* an answer to an older meeting.start ended a start you still wanted
    orphan,    \* a delete or a launch left files without meeting.json and nothing removing them
    recognize, \* the Recognize voices setting is on
    voices,    \* voices.json is on disk in the meeting's folder
    sweep,     \* a removal of every voices.json runs, after you turn the setting off or at a launch while it is off
    voicing,   \* a final pass read the setting on and its voices.json write has not landed
    voicesLeft \* a delete or a launch left voices.json without meeting.json and nothing removing it

vars == <<status, helper, late, old, intent, audio, files, removing, after, final, failed, lost, tray, stale, stray, cut, orphan,
          recognize, voices, sweep, voicing, voicesLeft>>
meeting == <<status, helper, late, old, intent, audio, files, removing, after, final, failed>>
voiceVars == <<recognize, voices, sweep, voicing>>

Live == {"recording", "paused"}
Opening == {"starting", "resuming", "reopening"}
Finishing == {"finishing", "draining", "confirming", "finalizing"}
capturing == helper = "capturing"
Idle == removing = "idle"

TrayFor(s) ==
    IF s \in Live THEN "Stop meeting"
    ELSE IF s \in Opening THEN "Starting meeting..."
    ELSE "Start meeting"

\* Every step ends with this, after status', audio', files' and removing' are set. byYou marks your
\* own deletions, and launch marks a relaunch.
Seen(byYou, launch) ==
    /\ tray' = TrayFor(status')
    /\ lost' = (lost \/ (files = "audio" /\ ~final' /\ ~byYou /\
                  ((audio = "present" /\ audio' \in {"deleting", "gone", "none"})
                   \/ (audio \in {"present", "gone"} /\ files' # "audio"))))
    /\ stale' = (stale \/ (~capturing /\ helper' = "capturing" /\ files = "audio" /\ final /\ ~failed))
    /\ stray' = (stray \/ (status = "reopening" /\ status' = "ready" /\ ~failed /\ audio' # "deleting"))
    /\ orphan' = (orphan \/ ((launch \/ audio # "none") /\ audio' = "none" /\ files' # "none"
                                /\ removing' # "running"))
    /\ voicesLeft' = (voicesLeft \/ ((launch \/ audio # "none") /\ audio' = "none" /\ voices'
                                     /\ removing' # "running"))

\* Every step except a relaunch ends with Touched, or with Moved when it leaves voices.json and its
\* setting alone. Main takes an answer to an older start in the step that makes old FALSE.
Touched(byYou) ==
    /\ Seen(byYou, FALSE)
    /\ cut' = (cut \/ (old /\ ~old' /\ status \in Opening /\ status' \in {"paused", "ready"}))

Moved(byYou) == UNCHANGED voiceVars /\ Touched(byYou)

\* Each meeting.start carries a new number, and the helper's answers to it repeat that number.
\* Sending one makes a start that is still unanswered an older start.
Sent == old' = (old \/ late) /\ late' = FALSE

Init ==
    /\ status = "none" /\ helper = "idle" /\ late = FALSE /\ old = FALSE /\ intent = FALSE
    /\ audio = "none" /\ files = "none" /\ removing = "idle" /\ after = "none"
    /\ final = TRUE /\ failed = FALSE /\ lost = FALSE /\ tray = "Start meeting"
    /\ stale = FALSE /\ stray = FALSE /\ cut = FALSE /\ orphan = FALSE
    /\ recognize = FALSE /\ voices = FALSE /\ sweep = FALSE /\ voicing = FALSE /\ voicesLeft = FALSE

\* Tray Start meeting, the meeting shortcut, or the hub's Start meeting button.
YouStart ==
    /\ status = "none"
    /\ status' = "starting" /\ helper' = "opening" /\ intent' = TRUE /\ audio' = "present"
    /\ Sent
    /\ UNCHANGED <<files, removing, after, final, failed>>
    /\ Moved(FALSE)

HelperStarts ==
    /\ status \in Opening /\ helper = "opening"
    /\ helper' = "capturing" /\ files' = "audio" /\ final' = FALSE
    /\ UNCHANGED <<status, late, old, intent, audio, removing, after, failed>>
    /\ Moved(FALSE)

\* The helper answers each start before it reads the next, so its meeting.started for the last
\* start comes after every answer to an older one.
RecordingBegins ==
    /\ status \in Opening /\ capturing /\ ~old
    /\ status' = "recording"
    /\ UNCHANGED <<helper, late, old, intent, audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

\* Deleting a whole meeting removes meeting.json, which is the delete, then removes its folder on its
\* own. A removal of meeting.json that fails changes nothing, so the model has no step for it. The
\* helper stops, and a start it has not answered stays late, so it can still make the folder.
Delete(unanswered) ==
    /\ status' = "gone" /\ audio' = "none" /\ final' = TRUE /\ removing' = "running" /\ after' = "none"
    /\ helper' = "idle" /\ intent' = FALSE /\ late' = (late \/ unanswered)
    /\ UNCHANGED <<old, files, failed>>
    /\ Moved(TRUE)

\* A new meeting whose start fails is deleted. The helper answered the start.
StartFails ==
    /\ status = "starting" /\ helper = "opening"
    /\ Delete(FALSE)

\* Stop on a new meeting that is starting deletes it. A start watchdog that fires does the same.
YouStopWhileStarting ==
    /\ status = "starting"
    /\ Delete(helper = "opening")

\* Delete in the hub, in any state.
YouDelete ==
    /\ status \notin {"none", "gone"}
    /\ Delete(helper = "opening")

\* You press Pause, or the helper loses the microphone or system audio.
PauseOrLoss ==
    /\ status = "recording"
    /\ status' = "paused" /\ helper' = "idle" /\ intent' = FALSE
    /\ UNCHANGED <<late, old, audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

\* Resume of a paused meeting, or of a finished one whose audio is kept for Try again, adds to its files.
YouResumeAppend ==
    /\ \/ status = "paused"
       \/ status = "ready" /\ failed /\ audio = "present" /\ Idle
    /\ status' = IF status = "paused" THEN "resuming" ELSE "reopening"
    /\ helper' = "opening" /\ intent' = TRUE
    /\ Sent
    /\ UNCHANGED <<audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

\* Resume of a finished meeting whose audio is gone starts new files with a fresh audio.json.
YouResumeFresh ==
    /\ status = "ready" /\ audio = "gone" /\ Idle
    /\ status' = "reopening" /\ audio' = "present" /\ files' = "empty"
    /\ helper' = "opening" /\ intent' = TRUE
    /\ Sent
    /\ UNCHANGED <<removing, after, final, failed>>
    /\ Moved(FALSE)

\* Resume of a finished meeting whose delete is unfinished finishes it first (finishDelete), while
\* meeting.json still says ready.
YouResumeAfterDelete ==
    /\ status = "ready" /\ audio = "deleting" /\ Idle
    /\ removing' = "running" /\ after' = "resume"
    /\ UNCHANGED <<status, helper, late, old, intent, audio, files, final, failed>>
    /\ Moved(FALSE)

\* The delete removes every file. deleting becomes gone, unless the last meeting.start is unanswered
\* and can still make a file, or a waiting Resume saves present and starts new files. While that
\* start is unanswered the audio stays deleting, so finishDelete refuses the waiting Resume.
AudioDeleted ==
    /\ removing = "running"
    /\ removing' = "idle" /\ after' = "none"
    /\ IF after = "resume" /\ ~late
         THEN /\ status' = "reopening" /\ audio' = "present" /\ files' = "empty"
              /\ helper' = "opening" /\ intent' = TRUE
              /\ Sent
         ELSE /\ files' = "none"
              /\ audio' = IF audio = "deleting" /\ ~late THEN "gone" ELSE audio
              /\ UNCHANGED <<status, helper, late, old, intent>>
    \* A delete of the audio keeps voices.json. The removal of a deleted meeting's folder takes it.
    /\ voices' = (voices /\ audio # "none")
    /\ UNCHANGED <<final, failed, recognize, sweep, voicing>>
    /\ Touched(FALSE)

FailedDelete(f) == IF f = "audio" THEN {"audio", "part"} ELSE {f}

\* The delete throws, possibly part way. audio stays deleting, and a waiting Resume is refused.
DeleteFails ==
    /\ removing = "running"
    /\ removing' = "idle" /\ after' = "none"
    /\ files' \in FailedDelete(files)
    /\ UNCHANGED <<status, helper, late, old, intent, audio, final, failed>>
    /\ Moved(FALSE)

\* Where a resume that ends before it records leaves the meeting. A finished meeting not kept for
\* Try again saves deleting in the same write as ready, and deletes.
Back(s, byYou) ==
    /\ status' = IF s = "resuming" THEN "paused" ELSE "ready"
    /\ helper' = "idle" /\ intent' = FALSE
    /\ late' = (late \/ helper = "opening")
    /\ IF s = "reopening" /\ ~failed
         THEN audio' = "deleting" /\ removing' = "running"
         ELSE UNCHANGED <<audio, removing>>
    /\ UNCHANGED <<old, files, after, final, failed>>
    /\ Moved(byYou)

ResumeFails ==
    /\ status \in {"resuming", "reopening"} /\ helper = "opening"
    /\ Back(status, FALSE)

YouPauseWhileResuming ==
    /\ status \in {"resuming", "reopening"}
    /\ Back(status, TRUE)

\* The unwanted meeting.start makes its empty mic.pcm after all, also in the folder of a deleted
\* meeting while its removal runs. The helper always answers a start, with meeting.started or
\* meeting.failed, or exits; main answers each on a meeting it deletes with the delete again, and
\* each on a deleted meeting with another removal of its folder. A helper that exits after it makes
\* the file leaves it without another removal, and so does the answer to the last start when an
\* answer to an older start came first and took that removal. Both end as a failed removal ends.
LateFile ==
    /\ late
    /\ late' = FALSE
    /\ files' = IF files = "none" THEN "empty" ELSE files
    /\ removing' = IF audio \in {"deleting", "none"} THEN "running" ELSE removing
    /\ UNCHANGED <<status, helper, old, intent, audio, after, final, failed>>
    /\ Moved(FALSE)

\* The unwanted start is answered without a file. A meeting still deleting deletes again, now that no
\* start can make a file, so it can save gone. A deleted meeting's folder is removed again.
LateAnswer ==
    /\ late
    /\ late' = FALSE
    /\ removing' = IF audio \in {"deleting", "none"} THEN "running" ELSE removing
    /\ UNCHANGED <<status, helper, old, intent, audio, files, after, final, failed>>
    /\ Moved(FALSE)

\* The helper answers an older start, or exits. The answer's number is not the last start's, so
\* main drops it. No status changes and no capture stops, also while the last start is
\* unanswered. The files an older start makes are on disk before the helper answers the last
\* start, so the model makes them with that answer.
OldAnswer ==
    /\ old
    /\ old' = FALSE
    /\ UNCHANGED <<status, helper, late, intent, audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

YouStop ==
    /\ status \in Live \cup {"resuming"}
    /\ status' = "finishing" /\ intent' = FALSE
    /\ helper' = "idle" /\ late' = (late \/ helper = "opening")
    /\ UNCHANGED <<old, audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

TimeLimit ==
    /\ status = "recording"
    /\ status' = "finishing" /\ helper' = "idle" /\ intent' = FALSE
    /\ UNCHANGED <<late, old, audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

CaughtUpShort ==
    /\ status = "finishing"
    /\ status' = "confirming"
    /\ UNCHANGED <<helper, late, old, intent, audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

CaughtUp ==
    /\ status \in {"finishing", "draining"}
    /\ status' = "finalizing"
    /\ UNCHANGED <<helper, late, old, intent, audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

YouKeep ==
    /\ status = "confirming"
    /\ status' = "finalizing"
    /\ UNCHANGED <<helper, late, old, intent, audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

YouDiscard ==
    /\ status = "confirming"
    /\ Delete(FALSE)

\* One write saves the final transcript, ready, finalPassFailed null and audio deleting. Then the delete.
\* While Recognize voices is on, the final pass also starts writing voices.json.
FinalSaved ==
    /\ status = "finalizing"
    /\ status' = "ready" /\ final' = TRUE /\ failed' = FALSE /\ audio' = "deleting" /\ removing' = "running"
    /\ voicing' = (voicing \/ recognize)
    /\ UNCHANGED <<helper, late, old, intent, files, after, recognize, voices, sweep>>
    /\ Touched(FALSE)

\* The voices.json write lands. It writes into the meeting's folder and does not make it, so it lands
\* only while meeting.json is there or the deleted meeting's folder is still being removed. Saves and
\* the off-removal share one queue, and a save reads the setting again when its turn comes, so a
\* save that finds the setting off writes nothing.
VoicesSaved ==
    /\ voicing
    /\ voicing' = FALSE
    /\ voices' = (voices \/ (recognize /\ (audio # "none" \/ removing = "running")))
    /\ UNCHANGED <<recognize, sweep>>
    /\ UNCHANGED meeting
    /\ Touched(FALSE)

\* Settings, Meetings, Recognize voices, at any time.
YouRecognizeOn ==
    /\ ~recognize
    /\ recognize' = TRUE
    /\ UNCHANGED <<voices, sweep, voicing>>
    /\ UNCHANGED meeting
    /\ Touched(FALSE)

\* Turning it off saves the setting, then removes every meeting's voices.json.
YouRecognizeOff ==
    /\ recognize
    /\ recognize' = FALSE /\ sweep' = TRUE
    /\ UNCHANGED <<voices, voicing>>
    /\ UNCHANGED meeting
    /\ Touched(FALSE)

\* The removal of every voices.json ends. It waits behind a save already writing on the same queue.
VoicesSwept ==
    /\ sweep /\ ~voicing
    /\ sweep' = FALSE /\ voices' = FALSE
    /\ UNCHANGED <<recognize, voicing>>
    /\ UNCHANGED meeting
    /\ Touched(FALSE)

FinalFails ==
    /\ status = "finalizing"
    /\ status' = "ready" /\ failed' = TRUE
    /\ UNCHANGED <<helper, late, old, intent, audio, files, removing, after, final>>
    /\ Moved(FALSE)

\* Try again is offered only while the audio is present.
YouTryAgain ==
    /\ status = "ready" /\ failed /\ audio = "present" /\ Idle
    /\ status' = "finalizing"
    /\ UNCHANGED <<helper, late, old, intent, audio, files, removing, after, final, failed>>
    /\ Moved(FALSE)

\* Delete audio on the "final pass failed" notice, or on the "could not delete" notice of an unfinished
\* delete. One write clears finalPassFailed and saves deleting, so a failed delete never offers Try again.
YouDeleteAudio ==
    /\ status = "ready" /\ Idle
    /\ \/ failed /\ audio = "present"
       \/ audio = "deleting"
    /\ failed' = FALSE /\ audio' = "deleting" /\ removing' = "running"
    /\ UNCHANGED <<status, helper, late, old, intent, files, after, final>>
    /\ Moved(TRUE)

\* A delete cut off by a quit can leave any part of the files.
CutOff(f) ==
    CASE f = "audio" -> {"audio", "part", "none"}
      [] f = "part" -> {"part", "none"}
      [] f = "empty" -> {"empty", "none"}
      [] OTHER -> {"none"}

\* recover() finishes an unfinished meeting from its files, as hasAudio = files hold audio.
RecStatus(s, f) ==
    CASE s = "starting" /\ f # "audio" -> "gone"
      [] s = "reopening" /\ f # "audio" -> "ready"
      [] s \in Opening \cup Live \cup Finishing -> "draining"
      [] OTHER -> s

\* Then it sends audioFound to each meeting whose audio is deleting, or gone with files on disk, and
\* each deletes again. A meeting recover() deletes, and a folder without meeting.json that the launch
\* finds, are removed on their own. Returns <<audio, removing>>.
RecAudio(s, a, f, fl) ==
    LET st == RecStatus(s, f) IN
    IF st = "gone" THEN <<"none", IF f = "none" THEN "idle" ELSE "running">>
    ELSE IF s = "reopening" /\ st = "ready" /\ ~fl THEN <<"deleting", "running">>
    ELSE IF a = "deleting" \/ (a = "gone" /\ f # "none") THEN <<"deleting", "running">>
    ELSE <<a, "idle">>

\* Voice quits or crashes, opens again, and runs recover().
VoiceRestarts ==
    /\ \/ status \in Opening \cup Live \cup Finishing
       \/ audio = "deleting" \/ (audio \in {"gone", "none"} /\ files # "none")
       \/ removing = "running" \/ late
       \/ voicing \/ sweep \/ (voices /\ (~recognize \/ audio = "none"))
    /\ \E f \in (IF removing = "running" THEN CutOff(files) ELSE {files}) :
         LET st == RecStatus(status, f)
             ra == RecAudio(status, audio, f, failed) IN
         /\ status' = st
         \* The launch removes a folder without meeting.json, also when voices.json is all it holds.
         /\ audio' = ra[1] /\ removing' = IF st = "gone" /\ voices THEN "running" ELSE ra[2]
         /\ files' = f
         /\ final' = IF st = "gone" THEN TRUE ELSE final
    /\ helper' = "idle" /\ late' = FALSE /\ old' = FALSE /\ intent' = FALSE /\ after' = "none"
    \* A quit drops a voices.json write that has not landed. A launch while the setting is off
    \* removes every voices.json.
    /\ voicing' = FALSE /\ sweep' = (~recognize /\ voices)
    /\ UNCHANGED <<failed, cut, recognize, voices>>
    /\ Seen(FALSE, TRUE)

Done ==
    /\ status \in {"ready", "gone"}
    /\ UNCHANGED vars

Next ==
    \/ YouStart \/ HelperStarts \/ RecordingBegins \/ StartFails \/ YouStopWhileStarting \/ YouDelete
    \/ PauseOrLoss \/ YouResumeAppend \/ YouResumeFresh \/ YouResumeAfterDelete
    \/ AudioDeleted \/ DeleteFails \/ ResumeFails \/ YouPauseWhileResuming \/ LateFile \/ LateAnswer
    \/ OldAnswer
    \/ YouStop \/ TimeLimit \/ CaughtUpShort \/ CaughtUp \/ YouKeep \/ YouDiscard
    \/ FinalSaved \/ FinalFails \/ YouTryAgain \/ YouDeleteAudio
    \/ VoicesSaved \/ YouRecognizeOn \/ YouRecognizeOff \/ VoicesSwept
    \/ VoiceRestarts \/ Done

Spec ==
    /\ Init /\ [][Next]_vars
    /\ WF_vars(StartFails) /\ WF_vars(ResumeFails) /\ WF_vars(RecordingBegins)
    /\ WF_vars(OldAnswer) /\ WF_vars(CaughtUp) /\ WF_vars(FinalFails)

\* The helper records only after you press Start meeting or Resume.
RecordsOnlyWhenAsked == capturing => intent

\* The tray reads Stop meeting exactly while a meeting records or is paused.
TrayStopExactlyWhileLive == (tray = "Stop meeting") <=> (status \in Live)

\* While the helper records, the tray never offers Start meeting.
TrayNeverOffersStartWhileRecording == capturing => tray # "Start meeting"

\* A meeting reads Recording only while the helper records.
RecordingMeansCapturing == status = "recording" => capturing

\* An answer to an older meeting.start never ends a start you still want.
OldAnswerNeverEndsNewStart == ~cut

\* Audio starts going only after its final transcript is saved.
AudioDeletedOnlyAfterFinal == audio \in {"deleting", "gone"} => final

\* Voice never drops audio that has no final transcript unless you asked.
VoiceKeepsUnfinishedAudio == ~lost

\* Once the final transcript is saved, files still on disk are being deleted or the next launch deletes them.
AudioGoneOnceFinal ==
    (status = "ready" /\ final /\ ~failed /\ files # "none")
        => (removing = "running" \/ RecAudio(status, audio, files, failed)[2] = "running")

\* A resume of a finished meeting that ends before it records deletes the files its start made.
EndedResumeDeletesItsFiles == ~stray

\* A resume never adds to audio that has its final transcript, unless it is kept for Try again.
NoStaleAppend == ~stale

\* Audio that a failed delete left part of only waits to be deleted.
PartialAudioIsOnlyDeleted == files = "part" => audio \in {"deleting", "none"}

\* No final pass runs over audio that a failed delete left part of.
NoFinalPassOnPartialAudio == status \in {"finalizing", "draining"} => files # "part"

\* The helper records only into audio that meeting.json says is present.
RecordsOnlyIntoPresentAudio == helper # "idle" => audio = "present"

\* A finished meeting keeps present audio only for Try again.
ReadyPresentOnlyForRetry == (status = "ready" /\ audio = "present") => failed

\* A meeting's audio files are on disk only while meeting.json says present or deleting, or a delete runs.
FilesOnlyWhenPresent ==
    (files # "none" /\ audio # "none") => (audio \in {"present", "deleting"} \/ removing = "running")

\* Files a deleted meeting leaves on disk are only ever being removed. Each delete and each launch
\* that leaves them starts removing them, so they wait for the next launch only after a removal fails.
DeletedMeetingFilesGo == ~orphan

\* voices.json is on disk only while Recognize voices is on, or while turning it off removes them.
VoicesOnlyWhileRecognizing == voices => (recognize \/ sweep)

\* voices.json a deleted meeting leaves on disk is only ever being removed.
DeletedMeetingVoicesGo == ~voicesLeft

StartEnds == status \in Opening ~> status \notin Opening

\* A stopped meeting always reaches ready or Started by mistake?, or you delete it, unless Voice keeps quitting.
StoppedMeetingFinishes ==
    <>[][~VoiceRestarts]_vars =>
        (status \in {"finishing", "draining", "finalizing"} ~> status \in {"ready", "confirming", "gone"})

\* Recovery as a function of what is on disk, then its delete succeeding or failing.
Saved == [s |-> status, a |-> audio, f |-> files, fl |-> failed]
RecOnce(p) ==
    LET st == RecStatus(p.s, p.f) ra == RecAudio(p.s, p.a, p.f, p.fl) IN
    [s |-> st, a |-> ra[1], f |-> p.f, fl |-> p.fl, r |-> ra[2]]
Deleted(q) ==
    IF q.r = "running"
      THEN [s |-> q.s, a |-> IF q.a = "deleting" THEN "gone" ELSE q.a, f |-> "none", fl |-> q.fl]
      ELSE [s |-> q.s, a |-> q.a, f |-> q.f, fl |-> q.fl]
NotDeleted(q) ==
    IF q.r = "running"
      THEN {[s |-> q.s, a |-> q.a, f |-> x, fl |-> q.fl] : x \in FailedDelete(q.f) \cup CutOff(q.f)}
      ELSE {[s |-> q.s, a |-> q.a, f |-> q.f, fl |-> q.fl]}
Recover(p) == Deleted(RecOnce(p))

\* Recovery twice ends where recovery once does, and a recovery whose delete fails or is cut off
\* ends there on the next launch.
RecoveryIdempotent ==
    /\ Recover(Recover(Saved)) = Recover(Saved)
    /\ \A q \in NotDeleted(RecOnce(Saved)) : Recover(q) = Recover(Saved)

====
