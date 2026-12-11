import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as NodePath from "node:path";

import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";

import type { MeetingId, PersonId, SpeakerId } from "../shared/meetings.ts";
import {
  addExemplar,
  deletePerson,
  EXEMPLAR_EXPIRY_MS,
  expireExemplars,
  findPerson,
  forgetVoice,
  MAX_EXEMPLARS,
  newPerson,
  openPeopleStore,
  rememberVoice,
  removeExemplar,
  renamePerson,
  touchExemplars,
  voiceCandidates,
  type PeopleCrypto,
  type Person,
  type StoredExemplar,
} from "./people-store.ts";
import { matchVoices, type ExemplarId } from "./voice-match.ts";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 11, 9, 0);
const MEETING = "11111111-1111-4111-8111-111111111111" as MeetingId;
const OTHER_MEETING = "22222222-2222-4222-8222-222222222222" as MeetingId;

function sample(
  id: string,
  addedAt: number,
  speakerId = id,
  meetingId = MEETING,
): Omit<StoredExemplar, "lastMatchedAt"> {
  return {
    id: id as ExemplarId,
    embedding: [1, 0, 0],
    voiceModel: "wespeaker-v2",
    addedAt,
    source: { meetingId, speakerId: speakerId as SpeakerId },
  };
}

const anna = (id = "person:anna") => newPerson("Anna Kowalska", [], NOW, id as PersonId);
const sampleIds = (person: Person | undefined) => person?.voice?.exemplars.map(({ id }) => id);

describe("people", () => {
  test("a new person remembers their voice from now, with lowercased aliases", () => {
    const person = newPerson("  Anna  ", ["Anna@Example.com", " ", "anna@example.com"], NOW);
    expect(person).toMatchObject({
      name: "Anna",
      aliases: ["anna@example.com"],
      voice: { consentedAt: NOW, exemplars: [] },
    });
    expect(person.id).toMatch(/^person:[0-9a-f-]{36}$/);
  });

  test("keeps at most eight samples, dropping the least recently used", () => {
    let person = anna();
    for (let i = 0; i < MAX_EXEMPLARS; i += 1)
      person = addExemplar(person, sample(`e${i}`, NOW + i));
    // e0 is the oldest sample but matched lately; e1 is now the least recently used.
    const [touched] = touchExemplars(
      [person],
      [{ personId: person.id, exemplarId: "e0" as ExemplarId }],
      NOW + 100,
    );
    const full = addExemplar(touched!, sample("e8", NOW + 200));
    expect(sampleIds(full)).toEqual(["e0", "e2", "e3", "e4", "e5", "e6", "e7", "e8"]);
  });

  test("confirming the same speaker twice keeps one sample, the newer one", () => {
    const once = addExemplar(anna(), sample("first", NOW, "S1"));
    const twice = addExemplar(once, { ...sample("second", NOW + 1, "S1"), embedding: [0, 1, 0] });
    expect(twice.voice?.exemplars).toEqual([
      expect.objectContaining({ id: "second", embedding: [0, 1, 0], lastMatchedAt: null }),
    ]);
    const elsewhere = addExemplar(twice, sample("third", NOW + 2, "S1", OTHER_MEETING));
    expect(sampleIds(elsewhere)).toEqual(["second", "third"]);
  });

  test("a person whose voice was forgotten gains no sample", () => {
    const [forgotten] = forgetVoice(
      [addExemplar(anna(), sample("e0", NOW))],
      "person:anna" as PersonId,
    );
    expect(forgotten?.voice).toBeNull();
    expect(addExemplar(forgotten!, sample("e1", NOW))).toBe(forgotten);
    expect(voiceCandidates([forgotten!])).toEqual([]);
  });

  test("rejecting a voice-backed name removes the sample that matched", () => {
    let person = addExemplar(anna(), { ...sample("near", NOW), embedding: [1, 0, 0] });
    person = addExemplar(person, { ...sample("far", NOW), embedding: [0, 1, 0] });
    const [match] = matchVoices(
      [{ speakerId: "S9" as SpeakerId, embedding: [0.95, 0.31, 0], voiceModel: "wespeaker-v2" }],
      voiceCandidates([person]),
    );
    expect(match?.exemplarId).toBe("near");
    const [rejected] = removeExemplar([person], match!.personId, match!.exemplarId);
    expect(sampleIds(rejected)).toEqual(["far"]);
  });

  test("a sample that has not matched for a year expires, unless it matched lately", () => {
    let person = addExemplar(anna(), sample("old", NOW - 400 * DAY));
    person = addExemplar(person, sample("used", NOW - 400 * DAY));
    person = addExemplar(person, sample("recent", NOW - 300 * DAY));
    const used = touchExemplars(
      [person],
      [{ personId: person.id, exemplarId: "used" as ExemplarId }],
      NOW - 10 * DAY,
    );
    expect(sampleIds(expireExemplars(used, NOW)[0])).toEqual(["used", "recent"]);
    expect(sampleIds(expireExemplars(used, NOW - 400 * DAY + EXEMPLAR_EXPIRY_MS)[0])).toEqual([
      "old",
      "used",
      "recent",
    ]);
  });

  test("rename, forget voice and delete change only the named person", () => {
    const people = [anna(), newPerson("Bob", [], NOW, "person:bob" as PersonId)];
    const renamed = renamePerson(people, "person:anna" as PersonId, " Ania ");
    expect(renamed.map(({ name }) => name)).toEqual(["Ania", "Bob"]);
    expect(renamePerson(people, "person:anna" as PersonId, "  ")).toEqual(people);
    expect(
      forgetVoice(people, "person:bob" as PersonId).map(({ voice }) => voice === null),
    ).toEqual([false, true]);
    expect(deletePerson(people, "person:anna" as PersonId).map(({ id }) => id)).toEqual([
      "person:bob",
    ]);
  });
  test("remembering a forgotten voice starts with no sample, and the next confirm keeps one", () => {
    const people = [
      addExemplar(anna(), sample("e0", NOW)),
      newPerson("Bob", [], NOW, "person:bob" as PersonId),
    ];
    const forgotten = forgetVoice(people, "person:anna" as PersonId);
    const remembered = rememberVoice(forgotten, "person:anna" as PersonId, NOW + DAY);
    expect(remembered[0]?.voice).toEqual({ consentedAt: NOW + DAY, exemplars: [] });
    expect(remembered[1]).toBe(forgotten[1]);
    expect(sampleIds(addExemplar(remembered[0]!, sample("e1", NOW + DAY)))).toEqual(["e1"]);
  });

  test("remembering a voice already remembered keeps its consent and samples", () => {
    const people = [addExemplar(anna(), sample("e0", NOW))];
    expect(rememberVoice(people, "person:anna" as PersonId, NOW + DAY)).toEqual(people);
  });
});

describe("findPerson", () => {
  const people = [
    newPerson("Łukasz Żak", ["lukasz@example.com"], NOW, "person:lukasz" as PersonId),
    newPerson("Anna Nowak", [], NOW, "person:anna-n" as PersonId),
    newPerson("Anna Kowalska", ["Ania"], NOW, "person:anna-k" as PersonId),
    newPerson("Ania", [], NOW, "person:ania" as PersonId),
  ];

  test("finds a person by id first", () => {
    expect(findPerson(people, "Someone Else", "person:anna-n" as PersonId)?.id).toBe(
      "person:anna-n",
    );
  });

  test("finds the one person whose name or alias matches, ignoring case and accents", () => {
    expect(findPerson(people, "  lukasz zak ", null)?.id).toBe("person:lukasz");
    expect(findPerson(people, "ANNA NOWAK", "name:anna nowak" as PersonId)?.id).toBe(
      "person:anna-n",
    );
  });

  test("finds a person by the email in an email personId", () => {
    expect(findPerson(people, "L. Zak", "email:lukasz@example.com" as PersonId)?.id).toBe(
      "person:lukasz",
    );
  });

  test("two people answering to the same name is no answer", () => {
    expect(findPerson(people, "Ania", null)).toBeNull();
    expect(findPerson(people, "Nobody", null)).toBeNull();
    expect(findPerson(people, "", null)).toBeNull();
  });
});

describe("openPeopleStore", () => {
  let dir: string;
  let file: string;
  let logs: string[];
  let encryption: boolean;

  /** Reversible but not plaintext, so a test can tell the file never holds readable JSON. */
  const crypto: PeopleCrypto = {
    available: () => encryption,
    encrypt: (text) => Buffer.from(`sealed:${Buffer.from(text).toString("hex")}`),
    decrypt: (data) => {
      const text = data.toString();
      if (!text.startsWith("sealed:")) throw new Error("Not sealed.");
      return Buffer.from(text.slice("sealed:".length), "hex").toString();
    },
  };

  const open = (now = () => NOW) =>
    openPeopleStore({ file, crypto, now, log: (message) => logs.push(message) });

  beforeEach(async () => {
    dir = await mkdtemp(NodePath.join(tmpdir(), "voice-people-"));
    file = NodePath.join(dir, "people.json");
    logs = [];
    encryption = true;
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("a missing file is no one", async () => {
    expect(await open().list()).toEqual([]);
  });

  test("people survive a restart, encrypted on disk and readable only by the user", async () => {
    const person = addExemplar(anna(), sample("e0", NOW));
    await open().update((people) => [...people, person]);
    const bytes = await readFile(file, "utf8");
    expect(bytes).not.toContain("Anna");
    expect(() => JSON.parse(bytes)).toThrow();
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(await open().list()).toEqual([person]);
  });

  test("updates apply in order, each to the result of the last", async () => {
    const store = open();
    const bob = newPerson("Bob", [], NOW, "person:bob" as PersonId);
    await Promise.all([
      store.update((people) => [...people, anna()]),
      store.update((people) => [...people, bob]),
      store.update((people) => renamePerson(people, "person:bob" as PersonId, "Robert")),
    ]);
    expect((await open().list()).map(({ name }) => name)).toEqual(["Anna Kowalska", "Robert"]);
  });

  test("a file that cannot be read is never written over, and everyone is back once it can", async () => {
    const ola = addExemplar(anna(), sample("e0", NOW));
    await open().update(() => [ola]);
    const saved = await readFile(file, "utf8");
    const store = open();
    const decrypt = crypto.decrypt;
    crypto.decrypt = () => {
      throw new Error("Keychain locked.");
    };
    expect(await store.list()).toEqual([]);
    await expect(
      store.update((people) => [...people, newPerson("Bea", [], NOW)]),
    ).rejects.toThrow();
    expect(await readFile(file, "utf8")).toBe(saved);
    expect(logs).toEqual([
      "people: file left alone, unreadable at decrypt",
      "people: file left alone, unreadable at decrypt",
    ]);
    crypto.decrypt = decrypt;
    expect(await store.list()).toEqual([ola]);
  });

  test("malformed entries are dropped one by one", async () => {
    const good = addExemplar(anna(), sample("e0", NOW));
    const badSample = { ...sample("e1", NOW), embedding: "nope" };
    const people = [
      { ...good, voice: { ...good.voice, exemplars: [...good.voice!.exemplars, badSample] } },
      { id: "person:x", name: 7, aliases: [], voice: null },
    ];
    await writeFile(
      file,
      crypto.encrypt(JSON.stringify({ version: 1, people })).toString("base64"),
    );
    expect(await open().list()).toEqual([good]);
  });

  test("without encryption nothing is read and nothing is written", async () => {
    await open().update(() => [anna()]);
    encryption = false;
    const store = open();
    expect(await store.list()).toEqual([]);
    await expect(store.update(() => [])).rejects.toThrow();
    encryption = true;
    expect(await open().list()).toEqual([anna()]);
  });

  test("reading past a sample's expiry drops it from the file too", async () => {
    let clock = NOW;
    await open(() => clock).update(() => [addExemplar(anna(), sample("e0", NOW))]);
    const store = open(() => clock);
    expect(sampleIds((await store.list())[0])).toEqual(["e0"]);
    clock = NOW + EXEMPLAR_EXPIRY_MS + DAY;
    expect(sampleIds((await store.list())[0])).toEqual([]);
    expect(sampleIds((await open(() => clock).list())[0])).toEqual([]);
    clock = NOW;
    expect(sampleIds((await open(() => clock).list())[0])).toEqual([]);
  });
});
