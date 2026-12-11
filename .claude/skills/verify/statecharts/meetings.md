# Meeting recording

This chart follows one meeting from Start meeting (the tray item, the meeting shortcut or the hub's button) to its final transcript. It covers recording the microphone and system audio, pause and resume, Stop or the time limit, the live transcript catching up, `Started by mistake?`, the final pass, deleting the audio, resuming a finished meeting, the Recognize voices setting with the meeting's `voices.json`, and a quit or crash at any point followed by the next launch. [The Meetings feature map](../features/meetings.md) says how to drive each step.

```mermaid
---
title: "Meeting recording"
---
stateDiagram-v2
  state "Legend" as legend {
    lg0: Capture
    lg1: Finishing
    lg2: Done
    lg3: No meeting
    lg4: Breaks AudioDeletedOnlyAfterFinal
    lg5: Path to the AudioDeletedOnlyAfterFinal bug
  }
  class lg0 orange
  class lg1 blue
  class lg2 teal
  class lg3 tan
  class lg4 breaks
  class lg5 bugPath
  s0: No meeting
  s1: Starting
  s2: Removed
  s3: Catching up the live transcript
  s4: Recording
  s5: Final pass
  s6: Paused
  s7: Started by mistake?
  s8: Ready, final pass failed, audio kept
  s9: Ready, deleting audio
  s10: Resuming
  s11: Ready, deleting audio, live transcript only
  s12: Ready, could not delete the audio
  s13: Ready, audio deleted
  s14: Resuming a finished meeting
  s15: Ready, could not delete the audio, live transcript only
  s16: Ready, audio deleted, live transcript only
  [*] --> s0
  s0 --> s1: you press Start meeting (tray, shortcut or hub)
  s1 --> s2: the start fails, you press Stop, or Voice closes before any audio
  s1 --> s1: the helper opens the microphone and system audio
  s1 --> s3: Voice quits or crashes after the audio began, then opens again
  s1 --> s4: recording begins
  s3 --> s5: the transcript catches up
  s4 --> s3: you press Stop, the time limit ends it, or Voice quits or crashes, then opens again
  s4 --> s6: you press Pause, or the audio stops
  s5 --> s8: the final pass fails
  s5 --> s9: the final transcript is saved
  s3 --> s7: the transcript catches up with under ten words
  s6 --> s3: you press Stop, or Voice quits or crashes, then opens again
  s6 --> s10: you press Resume
  s7 --> s2: you press Discard
  s7 --> s5: you press Keep
  s8 --> s5: you press Try again
  s8 --> s11: you press Delete audio
  s8 --> s14: you press Resume
  s9 --> s12: deleting fails or the old audio cannot be deleted, so Voice refuses the resume
  s9 --> s13: the audio files are deleted
  s10 --> s3: you press Stop, or Voice quits or crashes, then opens again
  s10 --> s6: the resume fails, or you press Pause
  s11 --> s15: deleting fails or the old audio cannot be deleted, so Voice refuses the resume
  s11 --> s16: the audio files are deleted
  s12 --> s9: Voice quits or crashes, then opens again or you press Delete audio or you press Resume or the helper answers the cancelled start, so Voice deletes again
  s13 --> s14: you press Resume
  s10 --> s4: recording begins
  s14 --> s3: Voice quits or crashes, then opens again
  s14 --> s8: the resume fails, or you press Pause or Stop
  s15 --> s11: Voice quits or crashes, then opens again or you press Delete audio or you press Resume or the helper answers the cancelled start, so Voice deletes again
  s16 --> s14: you press Resume
  s9 --> s14: the old audio is deleted, so the resume begins
  s14 --> s4: recording begins
  s14 --> s9: Voice quits or crashes, then opens again or the resume fails, or you press Pause or Stop
  s11 --> s14: the old audio is deleted, so the resume begins
  s14 --> s11: the resume fails, or you press Pause or Stop or Voice quits or crashes, then opens again
  classDef breaks fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834
  class s0 tan
  class s0 bugPath
  class s1 orange
  class s1 bugPath
  class s2 tan
  class s3 blue
  class s3 bugPath
  class s4 orange
  class s5 blue
  class s5 bugPath
  class s6 orange
  class s7 blue
  class s8 teal
  class s8 bugPath
  class s9 teal
  class s10 orange
  class s11 teal
  class s11 breaks
  class s11 bugPath
  class s12 teal
  class s13 teal
  class s14 orange
  class s15 teal
  class s15 breaks
  class s16 teal
  class s16 breaks
```

## Rules

- `RecordsOnlyWhenAsked` holds. The helper records only after you press Start meeting or Resume, and not after you stop or pause. A relaunch never records. It finishes an unfinished meeting from its files and sends no `meeting.start`.
- `TrayStopExactlyWhileLive` holds. The tray item reads "Stop meeting" exactly while a meeting is recording or paused. It also reads "Stop meeting" while paused, because Stop then ends the paused meeting (`meetingToggle` in `shared/meetings.ts`). While a meeting starts or resumes, it reads "Starting meeting…" and does nothing.
- `TrayNeverOffersStartWhileRecording` holds. While the helper records, the tray never offers Start meeting.
- `RecordingMeansCapturing` holds. A meeting reads Recording only while the helper records. A `meeting.started` that answers an older start does not show Recording while the helper still opens the devices for the last start.
- `OldAnswerNeverEndsNewStart` holds. An answer to an older `meeting.start` never ends a start you still want. After Resume, Pause and Resume again, a `meeting.failed` or a `meeting.lost` for the first Resume leaves the second Resume starting.
- `AudioDeletedOnlyAfterFinal` breaks, by design. Audio starts going only after its final transcript is saved, except when you press Delete audio on the "final pass failed" notice. That keeps the live transcript only.
- `VoiceKeepsUnfinishedAudio` holds. A quit, a crash, a relaunch or a failure never throws away audio that has no final transcript. Voice deletes such audio only after you delete the meeting (Delete, Discard, or Stop while it starts) or press Delete audio, or after you end a resume of a finished meeting before it records. Delete audio and the ended resume save `deleting`, so a relaunch that finishes the delete finishes your request.
- `AudioGoneOnceFinal` holds. Once the final transcript is saved, any audio file still on disk is being deleted, or the next launch deletes it.
- `EndedResumeDeletesItsFiles` holds. A resume of a finished meeting that ends before it records deletes the files that its start made, unless they hold audio kept for Try again (#456).
- `NoStaleAppend` holds. A resume never adds to audio that already has its final transcript, unless the final pass failed and the audio is kept for Try again.
- `PartialAudioIsOnlyDeleted` holds. Audio that a failed delete left part of is `deleting`, or belongs to a deleted meeting, so Voice only deletes it.
- `NoFinalPassOnPartialAudio` holds. No final pass runs over audio that a failed delete left part of, also after a quit while Resume deletes it (#451).
- `RecordsOnlyIntoPresentAudio` holds. The helper records only while `meeting.json` says the audio is `present`.
- `ReadyPresentOnlyForRetry` holds. A finished meeting keeps `present` audio only after a failed final pass, for Try again.
- `FilesOnlyWhenPresent` holds. A meeting's audio files are on disk only while its audio is `present` or `deleting`, or while a delete runs. `DeletedMeetingFilesGo` covers the files of a deleted meeting.
- `DeletedMeetingFilesGo` holds. Files a deleted meeting leaves on disk are only ever being removed. Delete, Discard, Stop while a new meeting starts, and a start that fails each remove `meeting.json` first, which is the delete, then remove the folder on their own. Every launch removes a meeting folder that has no `meeting.json`. So the files outlive a delete or a launch only while their removal runs, and after a removal fails or a quit cuts it off, the next launch removes them. The helper can still make the folder for a start that Stop or Delete cancelled while that removal runs. Its answer removes the folder again, and if the helper exits instead, the next launch does. A removal of `meeting.json` that fails changes nothing, so the meeting stays as it was.
- `VoicesOnlyWhileRecognizing` holds. With Recognize voices off, no meeting keeps its speakers' voiceprints in `voices.json`, except while turning the setting off removes them. Saving `voices.json` and removing every `voices.json` share one queue, and a save reads the setting again when its turn comes, so a final pass that started with the setting on cannot write after the removal. See [Recognize voices](#recognize-voices).
- `DeletedMeetingVoicesGo` holds. A deleted meeting's voiceprints never stay on disk unless Voice is removing them. Removing the meeting's folder removes `voices.json`, a write that lands while the folder is being removed goes with it, and a write after the folder is gone fails, because the save writes into the folder and does not make it. Every launch removes a folder without `meeting.json`, also when `voices.json` is all it holds.
- `RecoveryIdempotent` holds. Recovery run twice ends where recovery run once ends. A recovery whose delete fails or is cut off ends there on the next launch.
- `StartEnds` holds. Voice never stays starting or resuming a meeting forever. The helper answers the start, or the 10 s start watchdog ends it. The helper answers each start before it reads the next, so an answer to an older start arrives first.
- `StoppedMeetingFinishes` holds. A stopped meeting always reaches Ready or `Started by mistake?`, or you delete it, unless Voice keeps quitting. A live transcript that stops catching up moves on after 60 s, and a final pass that hangs fails after 20 min and offers Try again. Both watchdogs wait while the speech model loads.
- No state is a dead end. Every state has a way out, or is a finished or removed meeting. TLC's deadlock check proves it, so it has no rule in `meetings.cfg`.

## The `AudioDeletedOnlyAfterFinal` break

0. No meeting
1. you press Start meeting (tray, shortcut or hub): Starting
2. the helper opens the microphone and system audio: Starting
3. Voice quits or crashes after the audio began, then opens again: Catching up the live transcript
4. the transcript catches up: Final pass
5. the final pass fails: Ready, final pass failed, audio kept
6. you press Delete audio: Ready, deleting audio, live transcript only

The notice offers Try again and Delete audio. Delete audio saves `meeting.json` with `finalPassFailed: null` and `audio: { kind: "deleting" }` in one write. It then removes `mic.pcm`, `system.pcm`, `output.ndjson` and `audio.json`, saves `gone`, and keeps the live transcript. `meeting-recorder.test.ts` checks this in "a failed final pass can be tried again, or its audio deleted, after a relaunch too".

If `rm` throws, the audio stays `deleting`, and the command is refused with "The audio could not be deleted. Try again." The notice says Voice could not delete the audio and offers Delete audio only. Try again never comes back, because the audio is no longer `present`. The chart shows this as "Ready, could not delete the audio, live transcript only". The failed delete can be partial. It can remove `system.pcm` and keep `mic.pcm`. That changes nothing, because audio that is `deleting` is never transcribed or recorded onto. Resume finishes the delete first, and the next launch finishes it too. `meeting-recorder.test.ts` checks this in "Delete audio whose delete fails is refused, says so, and offers only Delete audio until it works", "after a partial Delete audio, Try again refuses and Resume deletes the rest before it records", "a relaunch finishes a Delete audio that failed part way, and runs no final pass" and "a relaunch whose delete fails again says so, and running recovery twice changes nothing more".

## Recognize voices

The final pass reads the setting when it starts saving `voices.json`, and the write lands later. Turning the setting off saves it, then queues the removal of every `voices.json` behind any save already queued. A save that gets its turn after the setting went off writes nothing, and a save already writing finishes before the removal starts. Without the shared queue the model breaks in 9 steps: the final pass reads the setting on, you turn it off, the removal ends, and only then the write lands. `meeting-voices.test.ts` checks the queue in "no save outlives turning Recognize voices off".

The same removal empties every remembered person's voice samples in `people.json`; the chart does not model people. A confirm that read the setting before it went off re-reads it when it writes the person, on the people file's own queue, so it adds no sample after the removal (`meeting-voices.test.ts`, "a confirm that began before Recognize voices went off leaves no sample behind").

A removal that runs when you turn the setting back on also removes a `voices.json` written after you turned it on. Those voiceprints are lost, and the next final pass with the setting on saves them again.

## The audio field

`meeting.json` saves the meeting's audio as one field: `present`, `deleting` or `gone`. Every delete saves `deleting` before it removes the first file, in the same write as the status change that asks for it. It then removes every audio file and saves `gone`. A delete that fails or is cut off by a quit leaves `deleting`, never `present`.

On `finalized`, main saves the final transcript, `ready` (or `summarizing` first when summaries are on), `finalPassFailed: null` and `deleting` in one write, and then it deletes the audio files. The chart shows this as "Ready, deleting audio". If `rm` throws, the chart shows "Ready, could not delete the audio". `meeting-recorder.test.ts` checks this in "stop transcribes the tail, asks for the final pass while the audio exists, then deletes the audio".

Resume on a finished meeting whose audio is `deleting` finishes the delete before it dispatches the resume (`finishDelete` in `meeting-recorder.ts`). If the delete throws, Resume is refused with "Voice could not clear this meeting's old audio. Try again." Nothing was saved, so the meeting stays `ready` and nothing records. Once the delete ends, the new leg starts new files with a fresh `audio.json`. `meeting-recorder.test.ts` checks this in "a resume after the audio delete failed starts new files instead of adding to the old ones" and "a resume whose leftover audio cannot be deleted does not record, and a later resume does". If Voice quits or crashes during that delete, the next launch deletes the audio. It never finishes that audio as a new leg, so no final pass runs over it (#451). `meeting-recorder.test.ts` checks this in "a relaunch after Voice quit while a resume cleared leftover audio does not transcribe that audio".

A resume that never records leaves files too. Resume on a finished meeting whose audio is gone saves `present` and writes a new `audio.json`, and the helper makes `mic.pcm` before it opens the microphone. That resume ends before it records when the start fails or times out, when the helper exits, and when you press Pause or Stop. The meeting then goes back to `ready`, saves `deleting` and deletes those files (`resumeEnded` in `meeting-lifecycle.ts`). Audio kept for Try again stays, and so does the audio of a paused meeting. `meeting-recorder.test.ts` checks this in "a resume that fails to start leaves the finished meeting without audio files" and "a resume that fails to start keeps the audio a failed final pass kept" (#456).

The helper can make files after that delete, because it makes `system.pcm` only after the microphone opens. So while a `meeting.start` is unanswered, the delete removes the files but does not save `gone`. The helper always answers a start with `meeting.started` or `meeting.failed`, or exits. Each answer to the last start runs the delete again, and that delete saves `gone`. The chart keeps the meeting in "Ready, deleting audio" until then. `meeting-recorder.test.ts` checks this in "a resume stopped before it records leaves no audio files, also when the helper opens the devices late" and "a resume stopped before it records ends gone even when the helper fails after opening a file late".

A Resume pressed in that moment is refused with "Voice could not clear this meeting's old audio. Try again.", because the audio is still `deleting`. Nothing failed, and Resume works once the helper answers. No watchdog bounds that wait, because the start watchdog ends with the resume. No test in the repository checks this refusal.

On the next launch, `recover()` finishes each unfinished meeting from its files. It then sends `audioFound` to each meeting whose audio is `deleting`, and to each meeting whose audio is `gone` but whose folder still holds an audio file. An empty file counts, and so does an `audio.json` alone. Each of those meetings deletes its audio again, unless a failed final pass keeps it `present`. Running the delete again changes nothing once the files are gone. `meeting-recorder.test.ts` checks this in the tests whose names start with "a relaunch deletes the audio of", in "a relaunch after the audio was deleted but meeting.json could not say so saves gone and says nothing", in "a relaunch deletes the empty audio files a resume that never recorded left on a finished meeting", and in "a relaunch after Voice quit while a finished meeting resumed leaves no audio files".

## Answers to an older start

Each `meeting.start` carries a `start` number, and `meeting.started`, `meeting.failed` and `meeting.lost` repeat it. Main takes an answer only when its number is the number of the last `meeting.start` that main sent for the meeting. An older start is a `meeting.start` sent before the last one.

An older start is unanswered when you press Resume, press Pause before the helper answers, and press Resume again. It is also unanswered when a resume times out and you press Resume again. The answer to the first Resume then arrives while the second Resume starts. Main drops that answer, so the meeting stays in "Resuming" until the helper answers the second start. An answer without the number cannot be told from the answer to the second start. A `meeting.started` would then show Recording while the helper still opens the devices, and a `meeting.failed` would put the meeting back to Paused and stop the second start. `meeting-recorder.test.ts` checks this in "a quick pause and resume waits for its own start, not the one the pause ended" and "a start that fails after a quick pause and resume does not end the resume".

The delete of a finished meeting's audio waits for the answer to the last start only. An answer to an older start does not run the delete again. `meeting-recorder.test.ts` checks this in "an answer to a start a quick pause ended does not count as the answer the audio delete waits for".

## What the model leaves out

- The summary and the title after the final pass, and resuming a meeting while it writes its summary.
- Retention expiry, and Discard sent by the API outside `Started by mistake?`.
- The silence prompt. Its 30 s stop is part of "the time limit ends it".
- A meeting that records the microphone only, because system audio is denied or unavailable.
- The echo gate and the voice detector. They decide which words reach the transcript, not which state the meeting is in. The `vv meeting` fixtures check them.
- The helper exit count. A drain or a final pass that loses the helper twice moves on or fails.
- A `meeting.started` that arrives after you paused. Main answers with `meeting.stop`. The model leaves out the audio the helper appends until then.
- A `meeting.json` write that fails. The model saves every write. In the code, a write that must land first (the start of a leg, and the `deleting` write before a delete, except the one that ends a resume) refuses the step. A `gone` write that fails is finished by the next launch.
- Meetings saved by older builds. They get the audio field once, at load, from their status and files. `meetings-store.test.ts` checks this in "a meeting saved before audio was a field reads it once from its status and files".
- One flag stands for the last `meeting.start` while it is unanswered and unwanted, and one flag stands for every older start. A helper exit answers them all at once. The model lets each answer come as its own step.
- The files an older start makes. They are on disk before the helper answers the last start, and the model makes them with that answer.
- An answer to an older start that arrives after the `meeting.started` of the last start. The helper answers each start before it reads the next. `meeting-recorder.test.ts` checks the other order in "audio lost by a start a quick pause ended does not pause the resume that records".
- A `meeting.lost` that the helper sends just before you press Pause and then Resume. It arrives while the new start is unanswered, and main drops it like every answer to an older start.
- The model lets a delete fail even when no file is left.
- Resume pressed while a delete runs. The code waits for that delete. The model lets you press Resume only after it ends.
- The moment between Resume and the new `audio.json`. The model writes that file in the Resume step, and the `startCapture` effect writes it moments later.
- A start watchdog that fires while the helper already writes audio. The meeting is removed with its folder.
- Power loss. The helper syncs the files every 5 s, so the last seconds can go.
- Dictation markers, the notepad, the Flow Bar, and a second meeting. Only one meeting can be live.
- A removal of every `voices.json` that fails. What it leaves stays until a launch while the setting is off.
- A `voices.json` write that lands in the folder a failed removal left. The next launch removes it with the rest of the folder.
- Other meetings. The removal of every `voices.json` treats each meeting as it treats this one.
- The model treats a quit, the next launch and `recover()` as one step. Start, Resume and the toggle wait behind `recover()`.

## What the chart hides

- A quit or crash in `Started by mistake?` or in Final pass. Both lead to "Catching up the live transcript", as from Paused.
- Delete in the hub. It leads from every state to "Removed".
- Recognize voices and `voices.json`. Turning the setting on or off, the write and the removal never change a meeting's state, so the chart draws none of them and does not mark where `VoicesOnlyWhileRecognizing` breaks. With them the model has 3,168 states, more than the 500 the statechart command draws in full, so a redraw draws only the bug paths. The chart is the full drawing from before these variables.

The chart does not draw steps that stay in one state. These are:

- A quit or crash while catching up. It stays in "Catching up the live transcript".
- A quit or crash while deleting the audio. The next launch deletes it again.
- A delete that ends while a cancelled start is unanswered, and a Resume refused for that reason. Both stay in "Ready, deleting audio".
- The helper answering a cancelled start on a paused meeting, or on audio kept for Try again. The audio stays, and main stops a capture that started.
- The helper answering an older start. Main drops the answer.
- Removing a deleted meeting's folder, a removal that fails, the helper making the folder again for a start it had not answered, and a relaunch that removes what is left. All stay in "Removed".

## Regenerate

Run the sync check in [README.md](README.md#keep-the-charts-true).
