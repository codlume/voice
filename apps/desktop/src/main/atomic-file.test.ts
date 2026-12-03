import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as NodePath from "node:path";

import { afterEach, beforeEach, expect, test } from "vite-plus/test";

import { writeFileAtomic } from "./atomic-file.ts";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(NodePath.join(tmpdir(), "voice-atomic-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

test("overlapping writes of one file all succeed and the last one called is what stays", async () => {
  const file = NodePath.join(dir, "notepad.json");
  const writes = Array.from({ length: 20 }, (_, index) =>
    writeFileAtomic(file, JSON.stringify({ x: index, padding: "x".repeat(index * 5000) })),
  );
  await expect(Promise.all(writes)).resolves.toBeDefined();
  expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({ x: 19 });
  expect(await readdir(dir)).toEqual(["notepad.json"]);
});

test("a failed write does not stop the next one", async () => {
  const file = NodePath.join(dir, "settings.json");
  const failed = writeFileAtomic(file, "first", { mode: -1 });
  const next = writeFileAtomic(file, "second");
  await expect(failed).rejects.toThrow();
  await next;
  expect(await readFile(file, "utf8")).toBe("second");
  expect(await readdir(dir)).toEqual(["settings.json"]);
});

async function crashMidWrite(file: string, mark: number) {
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
import { closeSync, openSync, readdirSync, readSync } from "node:fs";
import * as NodePath from "node:path";
import { writeFileAtomic } from ${JSON.stringify(new URL("./atomic-file.ts", import.meta.url).href)};
const file = ${JSON.stringify(file)};
const mark = ${JSON.stringify(`{"mark":${mark},`)};
void writeFileAtomic(file, mark + '"pad":"' + "x".repeat(32 * 1024 * 1024) + '"}').then(() => process.exit(3));
const head = (path) => {
  const buffer = Buffer.alloc(mark.length);
  const fd = openSync(path, "r");
  try { readSync(fd, buffer, 0, mark.length, 0); } finally { closeSync(fd); }
  return buffer.toString();
};
const poll = () => {
  for (const name of readdirSync(NodePath.dirname(file)).filter((name) => name.endsWith(".tmp"))) {
    try { if (head(NodePath.join(NodePath.dirname(file), name)) === mark) process.kill(process.pid, "SIGKILL"); } catch {}
  }
  setImmediate(poll);
};
poll();
`,
    ],
    { stdio: "inherit" },
  );
  const [code, signal] = await once(child, "exit");
  expect({ code, signal }).toEqual({ code: null, signal: "SIGKILL" });
}

test("writes killed part-way through leave at most one temp file, and the next write clears it", async () => {
  const file = NodePath.join(dir, "settings.json");
  for (const mark of [1, 2, 3]) await crashMidWrite(file, mark);
  const left = await readdir(dir);
  expect(left).not.toContain("settings.json");
  expect(left.length).toBeLessThanOrEqual(1);

  await writeFileAtomic(file, "saved");
  expect(await readFile(file, "utf8")).toBe("saved");
  expect(await readdir(dir)).toEqual(["settings.json"]);
}, 30_000);
