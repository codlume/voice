// Speaks a keyed meeting (test-fixtures/meetings/<name>.txt) into keyed-<name>-mic.wav,
// keyed-<name>-system.wav and keyed-<name>-turns.json in the gitignored audio fixtures dir. You is on
// the mic and every other speaker on system audio, each with its own `say` voice, turns end to end
// with a short gap. Zosia is the only Polish voice, so Polish speakers differ by pitch.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { fixturesDir } from "../../../../scripts/fixtures.mjs";

const meetingsDir = fileURLToPath(new URL("../../../../test-fixtures/meetings/", import.meta.url));
const RATE = 16000;
const GAP_SECONDS = 0.45;

const voices = {
  en: {
    you: ["Daniel", 1],
    others: ["Samantha", "Ralph", "Karen", "Fred", "Moira"].map((v) => [v, 1]),
  },
  pl: { you: ["Zosia", 1], others: [0.8, 1.2, 1, 0.9, 1.1].map((pitch) => ["Zosia", pitch]) },
};

export const parseTurns = (text) =>
  text.split("\n").flatMap((line) => {
    const match = line.match(/^\[\d+:\d+:\d+\]\s*([^:]+):\s*(.*)$/);
    return match ? [{ speaker: match[1].trim(), text: match[2].trim() }] : [];
  });

export function voiceOf(language, speakers) {
  const pool = voices[language] ?? fail(`no voices for language ${language}`);
  const others = speakers.filter((speaker) => speaker !== "You");
  if (others.length > pool.others.length) fail(`more than ${pool.others.length} other speakers`);
  return Object.fromEntries([
    ["You", pool.you],
    ...others.map((speaker, index) => [speaker, pool.others[index]]),
  ]);
}

function fail(message) {
  throw new Error(message);
}

const exec = (command, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    const chunks = [];
    let stderr = "";
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve(Buffer.concat(chunks))
        : reject(new Error(`${command} exited ${code}: ${stderr}`)),
    );
  });

async function speak(work, index, text, [voice, pitch]) {
  const aiff = join(work, `${index}.aiff`);
  await exec("say", ["-v", voice, "-o", aiff, text]);
  const filter =
    pitch === 1
      ? "aresample=16000"
      : `aresample=16000,asetrate=${Math.round(RATE * pitch)},aresample=16000,atempo=${(1 / pitch).toFixed(5)}`;
  const pcm = await exec("ffmpeg", [
    "-loglevel",
    "error",
    "-i",
    aiff,
    "-af",
    filter,
    "-ac",
    "1",
    "-ar",
    "16000",
    "-f",
    "s16le",
    "-",
  ]);
  return new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 2).slice();
}

function wav(samples) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples.length * 2, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples.length * 2, 40);
  return Buffer.concat([header, Buffer.from(samples.buffer)]);
}

async function generate(turns, voiceFor, prefix) {
  const work = mkdtempSync(join(tmpdir(), "voice-keyed-meeting-"));
  try {
    const pcms = Array.from({ length: turns.length });
    let next = 0;
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        while (next < turns.length) {
          const index = next++;
          const turn = turns[index];
          pcms[index] = await speak(work, index, turn.text, voiceFor[turn.speaker]);
        }
      }),
    );
    let cursor = Math.round(0.5 * RATE);
    const placed = turns.map((turn, index) => {
      const start = cursor;
      cursor += pcms[index].length + Math.round(GAP_SECONDS * RATE);
      return {
        ...turn,
        source: turn.speaker === "You" ? "mic" : "system",
        start,
        pcm: pcms[index],
      };
    });
    const total = cursor + RATE;
    const tracks = { mic: new Int16Array(total), system: new Int16Array(total) };
    for (const turn of placed) tracks[turn.source].set(turn.pcm, turn.start);
    for (const source of ["mic", "system"])
      writeFileSync(join(fixturesDir, `${prefix}-${source}.wav`), wav(tracks[source]));
    const ms = (samples) => Math.round((samples / RATE) * 1000);
    writeFileSync(
      join(fixturesDir, `${prefix}-turns.json`),
      `${JSON.stringify(
        placed.map((turn) => ({
          speaker: turn.speaker,
          source: turn.source,
          startMs: ms(turn.start),
          endMs: ms(turn.start + turn.pcm.length),
          text: turn.text,
        })),
        null,
        2,
      )}\n`,
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Generates the fixture's audio unless it is current; returns the file names in fixturesDir. */
export async function keyedMeeting(name) {
  const textPath = join(meetingsDir, `${name}.txt`);
  const keyPath = join(meetingsDir, `${name}.key.json`);
  if (!existsSync(textPath)) fail(`no keyed meeting ${textPath}`);
  const text = readFileSync(textPath, "utf8");
  const key = existsSync(keyPath) ? JSON.parse(readFileSync(keyPath, "utf8")) : null;
  const turns = parseTurns(text);
  const language = key?.language ?? (name.startsWith("pl") ? "pl" : "en");
  const speakers = [...new Set([...(key?.speakers ?? []), ...turns.map((turn) => turn.speaker)])];
  const voiceFor = voiceOf(language, speakers);
  const prefix = `keyed-${name}`;
  const files = { mic: `${prefix}-mic.wav`, system: `${prefix}-system.wav`, key };
  const stampPath = join(fixturesDir, `${prefix}.stamp`);
  const stamp = createHash("sha256")
    .update(text)
    .update(JSON.stringify(voiceFor))
    .update(readFileSync(fileURLToPath(import.meta.url)))
    .digest("hex");
  const current =
    existsSync(stampPath) &&
    readFileSync(stampPath, "utf8") === stamp &&
    ["mic.wav", "system.wav", "turns.json"].every((suffix) =>
      existsSync(join(fixturesDir, `${prefix}-${suffix}`)),
    );
  if (current) return files;
  mkdirSync(fixturesDir, { recursive: true });
  rmSync(stampPath, { force: true });
  await generate(turns, voiceFor, prefix);
  writeFileSync(stampPath, stamp);
  return files;
}
