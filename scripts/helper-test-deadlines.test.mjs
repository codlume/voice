import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const testsDir = join(root, "native/voice-helper/Tests/VoiceHelperTests");
const owner = "HelperOutput.swift";
const hangGuardSeconds = 30;
const fix = `use EmittedLines.wait(for:) or waitUntil(_:) from ${owner} at its default, or EmittedLines.expectNothing(matching:within:) or expectNever(_:within:) to check that nothing arrives`;

const deadline =
  /\b(?:ContinuousClock|SuspendingClock)(?:\(\))?\.now\s*\+|\bDispatchTime\.now\(\)\s*\+|\.now(?:\(\))?\.advanced\(by:/;
const units = { minutes: 60, seconds: 1, milliseconds: 0.001 };

function timeoutSeconds(line) {
  const argument = line.match(/\btimeout:\s*(?:Duration\s*=\s*)?([^,]+)/)?.[1];
  if (!argument) return undefined;
  const duration = argument.match(/\.(minutes|seconds|milliseconds)\((\d+(?:\.\d+)?)\)/);
  if (duration) return Number(duration[2]) * units[duration[1]];
  const literal = argument.match(/^\s*(?:\.now\(\)\s*\+\s*)?(\d+(?:\.\d+)?)\b/);
  return literal ? Number(literal[1]) : undefined;
}

export function violations(dir) {
  const found = [];
  for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (!name.endsWith(".swift")) continue;
    const file = join(dir, name);
    if (file.endsWith(`/${owner}`)) continue;
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, index) => {
      const where = `${relative(root, file)}:${index + 1}`;
      if (deadline.test(line)) {
        found.push(`${where}: hand-rolled deadline; ${fix}`);
      }
      const seconds = timeoutSeconds(line);
      if (seconds !== undefined && seconds < hangGuardSeconds) {
        found.push(
          `${where}: ${seconds} s timeout; waits are hang guards of at least ${hangGuardSeconds} s, so ${fix}`,
        );
      }
    });
  }
  return found;
}

test("helper tests wait only through HelperOutput.swift with a hang-guard timeout", () => {
  const found = violations(testsDir);
  assert.deepEqual(found, [], `\n${found.join("\n")}`);
});

test("the check names each hand-rolled or short wait and leaves hang guards alone", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "voice-helper-deadlines-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bad = [
    "let deadline = ContinuousClock.now + .seconds(10)",
    "let deadline = ContinuousClock().now + .seconds(120)",
    "let deadline = SuspendingClock.now.advanced(by: .seconds(5))",
    "let deadline = DispatchTime.now() + 5",
    'try await lines.wait(for: "transcript", timeout: .seconds(5))',
    'try await waitUntil("drained", timeout: .milliseconds(500)) { done }',
    "_ = semaphore.wait(timeout: .now() + .seconds(2))",
    "_ = semaphore.wait(timeout: .now() + 5)",
    "#expect(await XCTWaiter.fulfillment(of: [audio], timeout: 3) == .completed)",
    "func wait(for type: String, timeout: Duration = .seconds(5)) async throws {",
    "#expect(await XCTWaiter.fulfillment(of: [probe], timeout: 0.1) == .completed) // negative: the probe never runs",
  ];
  const good = [
    'try await lines.wait(for: "transcript")',
    'try await waitUntil("the leg loses the mic", timeout: .seconds(120)) { lost }',
    "_ = semaphore.wait(timeout: .now() + 60)",
    "#expect(await XCTWaiter.fulfillment(of: [audio], timeout: 30) == .completed)",
    'try await lines.expectNothing(matching: "permissions", within: .milliseconds(200))',
    'try await expectNever("a permission query", within: .milliseconds(100)) { asked }',
    "private func settle(timeout: Duration) async throws {",
    "@Test(.timeLimit(.minutes(1))) func stalls() async throws {}",
    "let receivedAt = DispatchTime.now()",
  ];
  writeFileSync(join(dir, "BadTests.swift"), bad.join("\n"));
  writeFileSync(join(dir, "GoodTests.swift"), good.join("\n"));
  writeFileSync(
    join(dir, owner),
    "let deadline = ContinuousClock.now + timeout\nfunc settle(timeout: Duration = .milliseconds(100)) {}\n",
  );

  const found = violations(dir);
  const badFile = relative(root, join(dir, "BadTests.swift"));
  assert.deepEqual(
    found.map((message) => message.split(": ")[0]),
    bad.map((_, index) => `${badFile}:${index + 1}`),
  );
  for (const message of found) {
    assert.ok(message.includes("EmittedLines.wait") && message.includes("expectNothing"), message);
  }
});
