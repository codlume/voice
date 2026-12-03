import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { clipboardSha256, electronTarget, osascript } from "../../../scripts/targets.mjs";
import {
  assert,
  dictateFixture,
  focusBaselineCaptured,
  insert,
  prepareAsr,
  refuseIfVoiceIsRunning,
  settle,
  withHelper,
} from "./helper.mjs";

refuseIfVoiceIsRunning();

function frontWindowTitle() {
  return osascript(
    'tell application "System Events" to get name of window 1 of (first process whose frontmost is true)',
  );
}

const clipboardBefore = clipboardSha256();
const userData = mkdtempSync(join(tmpdir(), "voice-title-tick-"));
const target = await electronTarget(userData);
try {
  await target.open();
  const titleBefore = frontWindowTitle();
  const titleDuring = `${titleBefore} (3)`;
  await withHelper({}, async (helper) => {
    await prepareAsr(helper);
    const id = "title-tick";
    const expected = `Voice title tick ${randomUUID()}`;
    const from = helper.events.length;
    const capture = await dictateFixture(helper, "short.wav", id, "en", {
      onStarted: async () => {
        assert(
          await settle(() => focusBaselineCaptured(helper, from), true),
          "the focus baseline was not captured",
        );
        await target.setTitle(titleDuring);
        const seen = await settle(frontWindowTitle, titleDuring);
        assert(seen === titleDuring, `window title is ${JSON.stringify(seen)} during capture`);
      },
    });
    assert(capture.transcript.text.trim() !== "", "capture returned an empty transcript");
    const result = await insert(helper, id, expected);
    assert(
      result.method === "paste",
      `insert.result method ${result.method} reason ${result.reason ?? ""}`,
    );
    const actual = await settle(() => target.read(), expected);
    assert(
      actual === expected,
      `target text ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`,
    );
    const restored = await settle(clipboardSha256, clipboardBefore);
    assert(restored === clipboardBefore, "clipboard was not restored after the insert");
    console.log(
      JSON.stringify({ titleBefore, titleDuring, method: result.method, inserted: true }),
    );
  });
} finally {
  await target.close();
  rmSync(userData, { recursive: true, force: true });
}
