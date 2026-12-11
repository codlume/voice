import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import {
  parseMeetingId,
  type MeetingId,
  type PersonId,
  type SpeakerId,
} from "../shared/meetings.ts";
import { writeFileAtomic } from "./atomic-file.ts";
import type { Log } from "./diagnostics-scrub.ts";
import { fold } from "./speaker-names-pl.ts";
import type { Exemplar, ExemplarId, VoiceCandidate } from "./voice-match.ts";

export const MAX_EXEMPLARS = 8;
export const EXEMPLAR_EXPIRY_MS = 365 * 24 * 60 * 60 * 1000;

export type StoredExemplar = Exemplar & {
  addedAt: number;
  /** Last time this exemplar was the best match for a meeting voice; null until then. */
  lastMatchedAt: number | null;
  /** The meeting speaker it came from, so confirming the same speaker twice adds it once. */
  source: { meetingId: MeetingId; speakerId: SpeakerId };
};
export type PersonVoice = { consentedAt: number; exemplars: readonly StoredExemplar[] };
export type Person = {
  /** "person:<uuid>" */
  id: PersonId;
  name: string;
  /** Other names and emails (lowercased) that mean this person, e.g. a calendar attendee's email. */
  aliases: readonly string[];
  voice: PersonVoice | null;
};

const lastUsed = (exemplar: StoredExemplar) => exemplar.lastMatchedAt ?? exemplar.addedAt;

export function newPerson(
  name: string,
  aliases: readonly string[],
  now: number,
  id = `person:${randomUUID()}` as PersonId,
): Person {
  const cleaned = aliases.map((alias) => alias.trim().toLowerCase()).filter(Boolean);
  return {
    id,
    name: name.trim(),
    aliases: [...new Set(cleaned)],
    voice: { consentedAt: now, exemplars: [] },
  };
}

/** A person whose voice was forgotten gains no sample; at the cap the least recently used goes. */
export function addExemplar(
  person: Person,
  exemplar: Omit<StoredExemplar, "lastMatchedAt">,
): Person {
  if (!person.voice) return person;
  const { meetingId, speakerId } = exemplar.source;
  const kept = new Set(
    person.voice.exemplars
      .filter(({ source }) => source.meetingId !== meetingId || source.speakerId !== speakerId)
      .toSorted((a, b) => lastUsed(b) - lastUsed(a))
      .slice(0, MAX_EXEMPLARS - 1),
  );
  const exemplars = [
    ...person.voice.exemplars.filter((each) => kept.has(each)),
    { ...exemplar, lastMatchedAt: null },
  ];
  return { ...person, voice: { ...person.voice, exemplars } };
}

function mapExemplars(
  people: readonly Person[],
  change: (person: Person, exemplars: readonly StoredExemplar[]) => readonly StoredExemplar[],
): Person[] {
  return people.map((person) =>
    person.voice
      ? { ...person, voice: { ...person.voice, exemplars: change(person, person.voice.exemplars) } }
      : person,
  );
}

export const removeExemplar = (
  people: readonly Person[],
  personId: PersonId,
  exemplarId: ExemplarId,
): Person[] =>
  mapExemplars(people, (person, exemplars) =>
    person.id === personId ? exemplars.filter(({ id }) => id !== exemplarId) : exemplars,
  );

export const touchExemplars = (
  people: readonly Person[],
  used: readonly { personId: PersonId; exemplarId: ExemplarId }[],
  now: number,
): Person[] =>
  mapExemplars(people, (person, exemplars) =>
    exemplars.map((exemplar) =>
      used.some(({ personId, exemplarId }) => personId === person.id && exemplarId === exemplar.id)
        ? { ...exemplar, lastMatchedAt: now }
        : exemplar,
    ),
  );

/** A sample that has not matched anyone for a year is dropped, so stale voices do not linger. */
export const expireExemplars = (people: readonly Person[], now: number): Person[] =>
  mapExemplars(people, (_, exemplars) =>
    exemplars.filter((exemplar) => now - lastUsed(exemplar) <= EXEMPLAR_EXPIRY_MS),
  );

export function renamePerson(people: readonly Person[], id: PersonId, name: string): Person[] {
  const trimmed = name.trim();
  return people.map((person) =>
    person.id === id && trimmed ? { ...person, name: trimmed } : person,
  );
}

export const forgetVoice = (people: readonly Person[], id: PersonId): Person[] =>
  people.map((person) => (person.id === id ? { ...person, voice: null } : person));

/** The person agreed to have their voice remembered: they start with no sample until confirmed in a meeting. */
export const rememberVoice = (people: readonly Person[], id: PersonId, now: number): Person[] =>
  people.map((person) =>
    person.id === id && !person.voice
      ? { ...person, voice: { consentedAt: now, exemplars: [] } }
      : person,
  );

/** Every person keeps their name and consent but no voice sample, as after turning Recognize voices off. */
export const forgetSamples = (people: readonly Person[]): Person[] =>
  people.map((person) =>
    person.voice && person.voice.exemplars.length > 0
      ? { ...person, voice: { ...person.voice, exemplars: [] } }
      : person,
  );

export const deletePerson = (people: readonly Person[], id: PersonId): Person[] =>
  people.filter((person) => person.id !== id);

/**
 * The remembered person a speaker's name refers to: by id first, else the only person whose name or
 * alias matches the name (or the email in an `email:` personId). Two such people is no answer.
 */
export function findPerson(
  people: readonly Person[],
  name: string,
  personId: PersonId | null,
): Person | null {
  const byId = personId && people.find((person) => person.id === personId);
  if (byId) return byId;
  const wanted = new Set([fold(name.trim())]);
  if (personId?.startsWith("email:")) wanted.add(fold(personId.slice("email:".length).trim()));
  wanted.delete("");
  const found = people.filter((person) =>
    [person.name, ...person.aliases].some((key) => wanted.has(fold(key.trim()))),
  );
  return found.length === 1 ? found[0]! : null;
}

export const voiceCandidates = (people: readonly Person[]): VoiceCandidate[] =>
  people.flatMap(({ id, voice }) =>
    voice && voice.exemplars.length > 0 ? [{ personId: id, exemplars: voice.exemplars }] : [],
  );

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseExemplar(raw: unknown): StoredExemplar | null {
  if (!isRecord(raw) || !isRecord(raw.source)) return null;
  const { id, embedding, voiceModel, addedAt, lastMatchedAt, source } = raw;
  const meetingId = parseMeetingId(source.meetingId);
  if (
    typeof id !== "string" ||
    !Array.isArray(embedding) ||
    !embedding.every((value) => typeof value === "number" && Number.isFinite(value)) ||
    typeof voiceModel !== "string" ||
    typeof addedAt !== "number" ||
    (lastMatchedAt !== null && typeof lastMatchedAt !== "number") ||
    !meetingId ||
    typeof source.speakerId !== "string"
  )
    return null;
  return {
    id: id as ExemplarId,
    embedding: embedding as number[],
    voiceModel,
    addedAt,
    lastMatchedAt,
    source: { meetingId, speakerId: source.speakerId as SpeakerId },
  };
}

function parsePerson(raw: unknown): Person | null {
  if (!isRecord(raw)) return null;
  const { id, name, aliases, voice } = raw;
  if (typeof id !== "string" || !id.startsWith("person:") || typeof name !== "string") return null;
  if (!Array.isArray(aliases)) return null;
  if (voice !== null && !(isRecord(voice) && typeof voice.consentedAt === "number")) return null;
  return {
    id: id as PersonId,
    name,
    aliases: aliases.filter((alias) => typeof alias === "string"),
    voice: voice && {
      consentedAt: voice.consentedAt as number,
      exemplars: Array.isArray(voice.exemplars)
        ? voice.exemplars.flatMap((each) => parseExemplar(each) ?? [])
        : [],
    },
  };
}

/** Malformed people and samples are dropped one by one, so one bad entry costs no one else. */
export const parsePeople = (raw: unknown): Person[] =>
  Array.isArray(raw) ? raw.flatMap((each) => parsePerson(each) ?? []) : [];

export type PeopleCrypto = {
  available(): boolean;
  encrypt(text: string): Buffer;
  decrypt(data: Buffer): string;
};
export type PeopleStore = {
  /** Loaded once, expired on load and on every read past expiry; no one while the file is unreadable. */
  list(): Promise<readonly Person[]>;
  /** Serialized read-modify-write; writes atomically (writeFileAtomic, mode 0o600). Returns the saved list. Rejects while the file is unreadable. */
  update(change: (people: readonly Person[]) => readonly Person[]): Promise<readonly Person[]>;
};

const sampleCount = (people: readonly Person[]) =>
  people.reduce((count, { voice }) => count + (voice?.exemplars.length ?? 0), 0);

/**
 * People live in one safeStorage-encrypted file. A file that cannot be read is never written over:
 * reads see no one and updates fail until a later read works, so a keychain hiccup costs the
 * user's people nothing.
 */
export function openPeopleStore({
  file,
  crypto,
  now = Date.now,
  log,
}: {
  file: string;
  crypto: PeopleCrypto;
  now?: () => number;
  log: Log;
}): PeopleStore {
  let people: readonly Person[] | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const run = queue.then(work);
    queue = run.catch(() => {});
    return run;
  };

  /** Throws when the file exists but cannot be read, so nothing is ever written over it. */
  async function load(): Promise<readonly Person[]> {
    if (people) return people;
    let data: Buffer;
    try {
      data = await readFile(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return (people = []);
      throw unreadable("read");
    }
    try {
      const saved: unknown = JSON.parse(crypto.decrypt(Buffer.from(data.toString(), "base64")));
      if (!isRecord(saved) || saved.version !== 1) throw new Error("Unknown people file.");
      return (people = parsePeople(saved.people));
    } catch {
      throw unreadable("decrypt");
    }
  }

  function unreadable(step: string) {
    const message = `people: file left alone, unreadable at ${step}`;
    log(message);
    return new Error(message);
  }

  async function save(next: readonly Person[]) {
    const data = crypto.encrypt(JSON.stringify({ version: 1, people: next }));
    // Base64 because writeFileAtomic writes text; the bytes inside are still only ciphertext.
    await writeFileAtomic(file, data.toString("base64"), { mode: 0o600 });
    people = next;
  }

  return {
    list: () =>
      serial(async () => {
        if (!crypto.available()) return [];
        const current = await load().catch(() => null);
        if (!current) return [];
        const fresh = expireExemplars(current, now());
        if (sampleCount(fresh) === sampleCount(current)) return current;
        await save(fresh);
        return fresh;
      }),
    update: (change) =>
      serial(async () => {
        if (!crypto.available()) throw new Error("Encryption is unavailable.");
        const next = expireExemplars(change(await load()), now());
        await save(next);
        return next;
      }),
  };
}
