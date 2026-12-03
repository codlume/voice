import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { stopChildrenOnSignal } from "../../../scripts/voice-app.mjs";

import { chromeTarget } from "../../../scripts/targets.mjs";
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
stopChildrenOnSignal();

const userData = mkdtempSync(join(tmpdir(), "voice-page-navigation-"));
const target = await chromeTarget(userData);
try {
  await target.open();
  const firstUrl = await target.url();
  await target.navigate("location.href = location.pathname + '?page=2'");
  const secondUrl = await target.url();
  await withHelper({}, async (helper) => {
    await prepareAsr(helper);
    const id = "page-navigation";
    const text = `Voice page navigation ${randomUUID()}`;
    const from = helper.events.length;
    const capture = await dictateFixture(helper, "short.wav", id, "en", {
      onStarted: async () => {
        assert(
          await settle(() => focusBaselineCaptured(helper, from), true),
          "the focus baseline was not captured",
        );
        // A two-finger swipe back arrives as scroll events, so the page changes with no counted
        // press. history.back() stands in for the swipe.
        await target.navigate("history.back()");
        const seen = await target.url();
        assert(seen === firstUrl, `target URL is ${JSON.stringify(seen)} after history.back()`);
      },
    });
    assert(capture.transcript.text.trim() !== "", "capture returned an empty transcript");
    const result = await insert(helper, id, text);
    assert(
      result.method === "none" && result.reason === "focusChanged",
      `insert.result method ${result.method} reason ${result.reason ?? ""}`,
    );
    const branch = await helper.waitFor(
      (event) => event.type === "log" && event.message.startsWith(`insert ${id}: `),
      { timeoutMs: 2_000, label: "insert branch log line" },
    );
    assert(
      branch.message.startsWith(`insert ${id}: refused focusChanged (focus `),
      `the refusal did not come from the focus comparison: ${branch.message}`,
    );
    const landed = await target.read();
    assert(
      landed === "",
      `refused insert still wrote ${JSON.stringify(landed)} into the first page`,
    );
    console.log(
      JSON.stringify({
        from: secondUrl,
        to: firstUrl,
        method: result.method,
        reason: result.reason,
      }),
    );
  });
} finally {
  await target.close();
  rmSync(userData, { recursive: true, force: true });
}
