import { randomUUID } from "node:crypto";

import { clipboardSha256, textEditTarget } from "../../../scripts/targets.mjs";
import {
  assert,
  dictateFixture,
  insert,
  prepareAsr,
  refuseIfVoiceIsRunning,
  settle,
  withHelper,
} from "./helper.mjs";

const mode = process.argv[2];
assert(mode === "ax" || mode === "paste", `usage: insert-smoke.mjs ax|paste (got ${mode})`);
refuseIfVoiceIsRunning();

const clipboardBefore = clipboardSha256();
const textEdit = textEditTarget(`insert-${mode}`);
try {
  await textEdit.open();
  await withHelper(
    { env: mode === "paste" ? { VOICE_HELPER_FORCE_PASTE: "1" } : {} },
    async (helper) => {
      await prepareAsr(helper);
      const id = `insert-${mode}`;
      const expected = `Voice ${mode} insert ${randomUUID()}`;
      const capture = await dictateFixture(helper, "short.wav", id);
      assert(capture.transcript.text.trim() !== "", "capture returned an empty transcript");
      const result = await insert(helper, id, expected);
      const expectedMethod = mode === "ax" ? "accessibility" : "paste";
      assert(
        result.method === expectedMethod,
        `insert.result method ${result.method} reason ${result.reason ?? ""}`,
      );
      // insert.result can arrive before TextEdit handles the pasted Cmd+V, and the helper
      // restores the clipboard only after that, so both are awaited rather than read once.
      const actual = await settle(() => textEdit.read(), expected);
      assert(
        actual === expected,
        `document text ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`,
      );
      const clipboardAfter = await settle(clipboardSha256, clipboardBefore);
      assert(
        clipboardAfter === clipboardBefore,
        `clipboard sha256 changed ${clipboardBefore} -> ${clipboardAfter}`,
      );
      console.log(
        JSON.stringify({
          mode,
          method: result.method,
          documentText: actual,
          clipboardSha256: clipboardAfter,
        }),
      );
    },
  );
} finally {
  textEdit.close();
}
