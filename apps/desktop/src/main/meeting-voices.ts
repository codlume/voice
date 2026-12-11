import { readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import * as NodePath from "node:path";

import {
  parseMeetingId,
  type Meeting,
  type MeetingId,
  type PersonId,
  type SpeakerId,
  type SpeakerName,
} from "../shared/meetings.ts";
import type { Log } from "./diagnostics-scrub.ts";
import type { MeetingVoice } from "./meeting-final-pass.ts";
import type { MeetingsStore } from "./meetings-store.ts";
import {
  addExemplar,
  findPerson,
  forgetSamples,
  newPerson,
  removeExemplar,
  touchExemplars,
  type PeopleStore,
  type Person,
} from "./people-store.ts";
import type { ExemplarId } from "./voice-match.ts";

export type MeetingVoices = {
  recognizing(): boolean;
  /** People to match against; empty while recognizing is off. */
  people(): Promise<readonly Person[]>;
  /** Writes <dir>/<id>/voices.json (merging by speakerId); no-op while off; never creates the folder. */
  save(id: MeetingId, voices: readonly MeetingVoice[]): Promise<void>;
  read(id: MeetingId): Promise<MeetingVoice[]>;
  /** Removes voices.json from every meeting folder and every person's voice samples. Idempotent. */
  forgetAll(): Promise<void>;
  /** Marks the matched exemplars used (touchExemplars). */
  matched(voices: readonly MeetingVoice[]): Promise<void>;
  /** The user confirmed this speaker's name: find or create the person, add the sample when their voice memory is on. Returns the person id to stamp on the naming, or null while off. */
  confirmed(
    id: MeetingId,
    speakerId: SpeakerId,
    naming: { name: string; personId: PersonId | null },
  ): Promise<Person | null>;
  /** The user rejected or renamed away from a voice-backed name: remove the exemplar that caused the match. */
  rejected(id: MeetingId, speakerId: SpeakerId): Promise<void>;
  /** Rewrites speaker names in meetings to their person's current name. Idempotent. */
  syncNames(): Promise<void>;
};

const VOICES_FILE = "voices.json";
const VERSION = 1;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";

function parseMatch(raw: unknown): MeetingVoice["match"] | undefined {
  if (raw === null) return null;
  if (!isRecord(raw)) return undefined;
  const { personId, exemplarId, score } = raw;
  if (typeof personId !== "string" || !personId.startsWith("person:")) return undefined;
  if (typeof exemplarId !== "string" || typeof score !== "number") return undefined;
  return { personId: personId as PersonId, exemplarId: exemplarId as ExemplarId, score };
}

function parseVoice(raw: unknown): MeetingVoice | null {
  if (!isRecord(raw)) return null;
  const { speakerId, embedding, voiceModel } = raw;
  const match = parseMatch(raw.match);
  if (
    typeof speakerId !== "string" ||
    !Array.isArray(embedding) ||
    !embedding.every((value) => typeof value === "number" && Number.isFinite(value)) ||
    typeof voiceModel !== "string" ||
    match === undefined
  )
    return null;
  return { speakerId: speakerId as SpeakerId, embedding: embedding as number[], voiceModel, match };
}

const parseVoices = (raw: unknown): MeetingVoice[] =>
  isRecord(raw) && raw.version === VERSION && Array.isArray(raw.voices)
    ? raw.voices.flatMap((each) => parseVoice(each) ?? [])
    : [];

/** Like writeFileAtomic, but never makes the folder, so a meeting deleted meanwhile stays gone. */
async function writeIntoFolder(file: string, text: string) {
  const temp = `${file}.tmp`;
  try {
    await writeFile(temp, text, { flush: true, mode: 0o600 });
    await rename(temp, file);
  } catch (error) {
    await rm(temp, { force: true }).catch(() => {});
    throw error;
  }
}

/**
 * The voices of each meeting's speakers, in voices.json beside meeting.json, and what the user's
 * confirmations teach the people store about them. Recognize voices is the consent: while it is
 * off nothing is kept, and turning it off removes every voices.json.
 */
export function createMeetingVoices({
  dir,
  meetings,
  people: store,
  now = Date.now,
  log,
}: {
  dir: string;
  meetings: Pick<MeetingsStore, "loaded" | "state" | "update">;
  people: PeopleStore;
  now?: () => number;
  log: Log;
}): MeetingVoices {
  const file = (id: MeetingId) => NodePath.join(dir, id, VOICES_FILE);
  const recognizing = () => meetings.state().settings.recognizeVoices;

  // Saves and the sweep run one at a time, and a save reads the setting only when its turn comes,
  // so no save lands after the sweep that turning the setting off started.
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(work: () => Promise<T>): Promise<T> {
    const run = queue.then(work);
    queue = run.catch(() => {});
    return run;
  }

  async function read(id: MeetingId): Promise<MeetingVoice[]> {
    let text: string;
    try {
      text = await readFile(file(id), "utf8");
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
    try {
      return parseVoices(JSON.parse(text));
    } catch {
      log(`meetings: ${id} voices.json is not JSON`);
      return [];
    }
  }

  const voiceOf = async (id: MeetingId, speakerId: SpeakerId) =>
    (await read(id)).find((voice) => voice.speakerId === speakerId) ?? null;

  return {
    recognizing,
    async people() {
      if (!recognizing()) return [];
      // Matching is a bonus on top of the final pass, so a people file that fails costs only it.
      return store.list().catch((error: unknown) => {
        log(`people: reading failed (${String(error)})`);
        return [];
      });
    },
    save: (id, voices) =>
      serial(async () => {
        if (voices.length === 0 || !recognizing()) return;
        const merged = new Map((await read(id)).map((voice) => [voice.speakerId, voice]));
        for (const voice of voices) merged.set(voice.speakerId, voice);
        const text = JSON.stringify({ version: VERSION, voices: [...merged.values()] });
        try {
          await writeIntoFolder(file(id), text);
        } catch (error) {
          if (!isMissing(error)) throw error;
        }
      }),
    read,
    forgetAll: () =>
      serial(async () => {
        let names: string[];
        try {
          names = await readdir(dir);
        } catch (error) {
          if (isMissing(error)) return;
          throw error;
        }
        const removals = await Promise.allSettled(
          names.flatMap((name) =>
            parseMeetingId(name)
              ? [VOICES_FILE, `${VOICES_FILE}.tmp`].map((each) =>
                  rm(NodePath.join(dir, name, each), { force: true }),
                )
              : [],
          ),
        );
        for (const removal of removals) if (removal.status === "rejected") throw removal.reason;
        const people = await store.list();
        if (people.some(({ voice }) => (voice?.exemplars.length ?? 0) > 0)) {
          await store.update(forgetSamples);
        }
      }),
    async matched(voices) {
      const used = voices.flatMap(({ match }) =>
        match ? [{ personId: match.personId, exemplarId: match.exemplarId }] : [],
      );
      if (used.length === 0 || !recognizing()) return;
      await store.update((people) => touchExemplars(people, used, now()));
    },
    async confirmed(id, speakerId, naming) {
      if (!recognizing()) return null;
      const voice = await voiceOf(id, speakerId);
      // One id per meeting speaker, so confirming the speaker again replaces its sample.
      const exemplarId = `${id}:${speakerId}` as ExemplarId;
      let confirmed = null as Person | null;
      const saved = await store.update((people) => {
        const found = findPerson(people, naming.name, naming.personId);
        const email = naming.personId?.startsWith("email:")
          ? [naming.personId.slice("email:".length)]
          : [];
        const person = found ?? newPerson(naming.name, email, now());
        // Re-read here, in the people queue, so a confirm that started before the user turned
        // Recognize voices off adds nothing after the off forgot every sample.
        const updated =
          voice && recognizing()
            ? addExemplar(person, {
                id: exemplarId,
                embedding: voice.embedding,
                voiceModel: voice.voiceModel,
                addedAt: now(),
                source: { meetingId: id, speakerId },
              })
            : person;
        confirmed = updated;
        const list = (found ? people : [...people, person]).map((each) =>
          each.id === person.id ? updated : each,
        );
        // A speaker renamed to someone else takes their sample along, so it never backs two people.
        return list.reduce(
          (rest, each) =>
            each.id === person.id ? rest : removeExemplar(rest, each.id, exemplarId),
          list,
        );
      });
      return saved.find((person) => person.id === confirmed?.id) ?? null;
    },
    async rejected(id, speakerId) {
      if (!recognizing()) return;
      const match = (await voiceOf(id, speakerId))?.match;
      if (!match) return;
      await store.update((people) => removeExemplar(people, match.personId, match.exemplarId));
    },
    async syncNames() {
      await meetings.loaded();
      const names = new Map((await store.list()).map(({ id, name }) => [id, name]));
      const sync = (naming: SpeakerName): SpeakerName => {
        if (naming.kind === "unnamed" || naming.personId === null) return naming;
        const name = names.get(naming.personId);
        return name === undefined || name === naming.name ? naming : { ...naming, name };
      };
      const synced = (meeting: Meeting): Meeting => {
        const speakers = meeting.speakers.map((speaker) => {
          const naming = sync(speaker.naming);
          return naming === speaker.naming ? speaker : { ...speaker, naming };
        });
        const same = speakers.every((speaker, index) => speaker === meeting.speakers[index]);
        return same ? meeting : { ...meeting, speakers };
      };
      for (const meeting of meetings.state().meetings) {
        if (synced(meeting) !== meeting) await meetings.update(meeting.id, synced);
      }
    },
  };
}
