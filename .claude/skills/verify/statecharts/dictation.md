# Dictation session

This chart follows one dictation session from the key press to the result on the Flow Bar, as main's session reducer (`apps/desktop/src/main/session.ts`) runs it together with the helper's capture and insertion. "You let go" also means the second tap of the toggle key, and "you press Escape" also covers another key pressed while you hold the hold key. [The Dictation feature map](../features/dictation.md) says how to drive each step.

```mermaid
---
title: "A dictation session"
---
stateDiagram-v2
  state "Legend" as legend {
    lg0: mic open
    lg1: processing
    lg2: says inserted
    lg3: says nothing inserted
    lg4: says not confirmed
  }
  class lg0 orange
  class lg1 blue
  class lg2 teal
  class lg3 tan
  class lg4 yellow
  s0: Idle
  state "Mic open, Flow Bar idle until Listening" as s1 {
    s2: Mic starting
    s3: Listening
  }
  state "Flow Bar shows the result" as s4 {
    s5: Too short, Nothing heard, or an error
    s6: Microphone is off. Click to allow
    s7: Inserted or Pasted
    s8: Not inserted
    s9: Not confirmed
  }
  state "Flow Bar shows processing" as s10 {
    s11: Transcribing
    s12: Cleaning up
    s13: Inserting
  }
  [*] --> s0
  s0 --> s2: you press the key
  s2 --> s5: you let go or the mic fails or takes 3 s
  s2 --> s6: macOS refuses the microphone
  s2 --> s3: the mic delivers audio
  s3 --> s5: you let go within 250 ms
  s3 --> s11: you let go or the mic changes or 10 min pass
  s11 --> s0: you press Escape
  s11 --> s5: Voice hears nothing or the helper crashes or transcription fails or transcription takes too long
  s11 --> s12: Voice hears words [cleanup on]
  s11 --> s13: Voice hears words [cleanup off]
  s12 --> s13: cleanup returns text, or fails and the raw text goes in
  s12 --> s5: cleanup returns nothing
  s12 --> s8: the helper crashes
  s13 --> s7: the app takes the text
  s13 --> s8: the app refuses the text or the helper crashes or 6.5 s pass with no answer
  s13 --> s9: the app does not answer the write in time
  s1 --> s0: you press Escape
  s1 --> s5: the helper crashes
  s4 --> s0: the Flow Bar clears
  class s2 orange
  class s3 orange
  class s5 tan
  class s6 tan
  class s7 teal
  class s8 tan
  class s9 yellow
  class s11 blue
  class s12 blue
  class s13 blue
```

The Flow Bar's `data-view` is `idle` while the mic starts, `listening` in Listening, and `processing` while Voice transcribes, cleans up, or inserts. After 30 s of transcribing, or 60 s while the speech model loads, it reads "Still transcribing". Escape in Transcribing, "Still transcribing" included, discards the session as it does in Listening. Inserted or Pasted shows `inserted`, and "Pasted" after a paste. When macOS refuses the microphone, the Flow Bar shows `allow`, a button that reads "Microphone is off. Click to allow", for 6 s instead of 2.5 s. A click shows the system prompt, or the Privacy & Security › Microphone pane once you have said no. Every other result shows `message`. After a focus change, Not inserted reads "Not inserted. Focus changed" with Copy to clipboard off, or "Focus changed. Copied to clipboard" once the copy worked. Not confirmed reads "Not confirmed. Check the app" with Copy to clipboard off, or "Not confirmed. Check before pasting" with it on. The last result reads "Too short. Hold to talk", "Nothing heard", or an error such as "Voice helper stopped".

## Rules

- `MicOnlyWhileYouAsk` holds. The microphone is open only while you hold the key, or between your two taps, and Escape closes it. A release before the mic starts closes it at once, as [Letting go before the mic starts](#letting-go-before-the-mic-starts) says.
- `ListeningMeansRecording` holds. The Flow Bar shows listening only while the microphone records.
- `InsertedMeansInApp` holds. The Flow Bar and history say inserted only after the helper reports that the text reached the app.
- `NotInsertedMeansNotInApp` holds. The Flow Bar and history say not inserted only when the text is not in the app. The helper starts no write later than 4 s after it received the insert, and main waits 6.5 s before it says not inserted. A write that the app does not answer in time says Not confirmed instead.
- `TranscriptKept` holds. A final transcript with words always ends up in the app, on the clipboard, or in history. A failed cleanup inserts the raw text. A failed insert, a helper crash, or a cleanup that returns nothing keeps the transcript in history as `notInserted`. A write the app does not answer in time keeps it as `unconfirmed`. A transcript that arrives after Voice stopped waiting goes into history as `notInserted`, as [Giving up on a transcription](#giving-up-on-a-transcription) says.
- `HistorySettled` holds. Once the Flow Bar shows a result or goes idle, the session's history entry is no longer pending. Every ending settles it to inserted, `notInserted`, or `unconfirmed`.
- `MicCloses` holds. The microphone never stays open for good, even while you hold the key. The 3 s start watchdog closes a mic that never delivers audio, and the helper's 10 minute cap ends a recording.
- `ProcessingEnds` holds. Transcribing, cleaning up, and inserting always end. The transcription watchdog, the cleanup budget, and the 6.5 s insert watchdog end their phase when the helper or the cleanup model does not answer.
- `ResultClears` holds. The Flow Bar never shows a result for good. It clears 1.3 s after an insert, 6 s after a refused microphone, and 2.5 s after anything else.

TLC checks the last three with weak fairness on the steps those timers take, and on nothing else. So you may hold the key forever, and the helper or the cleanup model may never answer. Without the timers each of the three breaks.

## Letting go before the mic starts

0. Idle
1. you press the key: Mic starting
2. you let go: Too short, Nothing heard, or an error

When you let go before the mic delivers its first audio, main sends `capture.cancel` at once, so the mic closes without waiting for audio or the 3 s start watchdog. The helper ignores `capture.stop` until its first audio, so only a cancel frees the mic. The session ends Too short under 250 ms and Nothing heard otherwise. The second tap of the toggle key does the same.

To check it, run `pnpm --filter @voice/desktop exec vp test run src/main/session.test.ts` and look for "release before capture.started cancels capture at once with nothing heard" and "a tap released before capture.started is tooShort and cancels capture at once".

## The insert deadline (`NotInsertedMeansNotInApp`)

0. Idle
1. you press the key: Mic starting
2. the mic delivers audio: Listening
3. you let go: Transcribing
4. Voice hears words [cleanup off]: Inserting
5. 6.5 s pass with no answer: Not inserted

After 6.5 s (`INSERT_TIMEOUT_MS`) with no `insert.result`, main ends the session `notInserted`, settles history to `notInserted`, and copies the text when Copy to clipboard is on. No command stops the helper's insert, so the helper holds a deadline of its own. It starts no write later than 4 s after it read the `insert` line (`InsertDeadline`), and it asks right before the accessibility write and right before the paste's clipboard write and Cmd+V. An insert that ran out of time writes nothing and answers `insert.result` with method `none` and reason `failed`. A slow target app, which can use up a 0.3 s timeout on each accessibility call before the write, or a slow clipboard save therefore ends as a true Not inserted.

A write that starts just before the deadline still has to answer before main gives up. The slowest answer is an accessibility write, the read after it, a 50 ms wait, and one re-read, 6.15 s after the helper read the line. `test-fixtures/helper-protocol.json` pins that bound as `insertMaxMs`, and main waits longer. The 350 ms between the two numbers covers the pipe in both directions and a busy helper main thread at the re-read.

To check it, run `swift test --package-path native/voice-helper --filter "PasteKeystrokeTests|AccessibilityWriteTests|InsertDeadlineTests|InsertBudgetTests"` and the test "main waits for an insert longer than the helper can take to answer" in `apps/desktop/src/main/protocol.test.ts`.

## Not confirmed

0. Idle
1. you press the key: Mic starting
2. the mic delivers audio: Listening
3. you let go: Transcribing
4. Voice hears words [cleanup off]: Inserting
5. the app does not answer the write in time: Not confirmed

The accessibility write has a 0.3 s timeout. When it runs out and nothing shows the text landed, the request was still sent, and a busy app can apply it later or never. The helper answers `insert.result` with method `none` and reason `unconfirmed`. Main ends the session `notInserted` with that reason, settles history to `unconfirmed`, and copies the text when Copy to clipboard is on. The hub row shows a "Not confirmed" badge with Copy. The text may be in the app now, later, or not at all, so the Flow Bar asks you to check the app. A refused write and a write past the insert deadline still answer their own reasons and mean the text is not in the app.

To check it, run `swift test --package-path native/voice-helper --filter "AccessibilityWriteTests|ProtocolTests"` and `pnpm --filter @voice/desktop exec vp test run src/main/dictation.test.ts src/renderer/pillView.test.ts src/renderer/History.test.tsx`.

## Microphone refused

0. Idle
1. you press the key: Mic starting
2. macOS refuses the microphone: Microphone is off. Click to allow

The helper answers `capture.failed` with reason `permission`. Main ends the session `permissionMissing` rather than `failed`, keeps the Flow Bar up for 6 s (`IDLE_AFTER_PERMISSION_MS`), and asks the helper for permissions again so the tray's Allow item appears even with the Voice window hidden. Any other reason, or one this build does not know, still ends `failed` with a sentence from the catalog. The helper's own text goes to the log.

To check it, run `pnpm --filter @voice/desktop exec vp test run src/main/session.test.ts src/main/dictation.test.ts src/renderer/pillView.test.ts src/renderer/PillCapsule.test.tsx`, and drive it live as [the Permissions feature map](../features/permissions.md) says.

## Giving up on a transcription

0. Idle
1. you press the key: Mic starting
2. the mic delivers audio: Listening
3. you let go: Transcribing
4. transcription takes too long: Too short, Nothing heard, or an error

The first `timedOut` in Transcribing marks the transcription overdue, and the Flow Bar reads "Still transcribing". The second ends the session `failed` with "Transcription did not finish" and sends `capture.detach`, not `capture.cancel`, so the helper keeps transcribing. Main is free at once, and a new press starts a new session. When the late transcript arrives, main saves it to history as `notInserted`, inserts nothing, and leaves the current session alone. A late transcript with no words or a late `transcript.failed` leaves no entry. A helper crash before it arrives loses it. The model holds this in `lateTranscript`, which a new session does not reset.

To check it, run `pnpm --filter @voice/desktop exec vp test run src/main/session.test.ts src/main/dictation.test.ts`, and drive it live with `vv dictate short.wav --key=toggle --asr-delay=75000` as [the Dictation feature map](../features/dictation.md#driving-it-with-voice-verify) says.

## What the model leaves out

- `capture.failed` and a transcript while Listening. `session.ts` handles both, but the helper sends `capture.failed` only before the first audio and sends `capture.stopped` before any transcript.
- Hold and toggle as separate modes. When the helper ends a toggle capture on its own, through a mic change, the 10 minute cap, or a crash, a tap you meant as stop does nothing while Voice processes and starts a new session once the result shows.
- The speech model missing, failed, or downloading. A press then ends at once with a message and opens no mic.
- Delays between main and the helper. Each command and each event is one step, except an insert and a transcription main gave up on. So the model never has a transcript in flight when you press Escape in Transcribing. In the code, a transcript the helper sent before `capture.cancel` reached it arrives after main went idle, and main keeps it in history as `notInserted`.
- "Still transcribing". The model folds it into Transcribing. Escape works the same in both, and Voice gives up at least 30 s later.
- The clipboard copy after a failed insert. The code waits up to 2 s for it in a phase that shows `processing`. The model makes it part of the failure step.
- Whether the app really took the text. The model trusts the helper's report, and a paste counts once Cmd+V is posted. An accessibility write that the app does not answer in time shows Not confirmed. The model decides at that answer whether the text is in the app, though the app can apply it later.
- Time. The model takes from the insert deadline that main gives up only after the helper can no longer write.
- A crash after the helper inserted but before it reported. That also shows Not inserted with the text in the app.
- A late refusal after the Flow Bar clears or a new session starts. The model forgets it, and history keeps `notInserted`.
- Snippets, the dictionary, auto-apply transforms, which take the cleanup path, styles, targets, history retention, the transform shortcut, meetings, and quitting the app.

## What the chart hides

The chart hides "you press the key" while the Flow Bar shows a result. It starts a new session the same way as from Idle. The chart also draws no arrow for a release after the helper already stopped capture, a late insert that fails, a late transcript that goes into history, or a helper crash while Idle or showing a result, because none of them changes what the Flow Bar shows.

## Regenerate

Run the sync check in [README.md](README.md#keep-the-charts-true).
