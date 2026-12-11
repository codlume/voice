import type { PersonId, SpeakerId } from "../shared/meetings.ts";

/**
 * Cosine cutoffs from the AMI calibration in #561 (`voice-calibrate`), rows with >= 30 s of speech.
 * `auto` is the highest cutoff at equal error rate (opus 0.761): no different-speaker trial reached
 * it. `suggest` is the highest cutoff at 1% false accepts (plain, same series 0.583): about one
 * stranger in a hundred passes it, so it only ever suggests a name the user confirms.
 */
export const VOICE_CUTOFFS = { auto: 0.761, suggest: 0.583 } as const;
/** A voice names someone only this far ahead of the next-best person. */
export const VOICE_LEAD = 0.1;

export type ExemplarId = string & { readonly __brand: "ExemplarId" };
export type Voiceprint = { speakerId: SpeakerId; embedding: readonly number[]; voiceModel: string };
export type Exemplar = { id: ExemplarId; embedding: readonly number[]; voiceModel: string };
export type VoiceCandidate = { personId: PersonId; exemplars: readonly Exemplar[] };
/** `confident`: score >= auto and lead >= VOICE_LEAD. Only matches with score >= suggest are returned. */
export type VoiceMatch = {
  speakerId: SpeakerId;
  personId: PersonId;
  /** The exemplar that scored best, i.e. the one that "caused" the match. */
  exemplarId: ExemplarId;
  score: number;
  confident: boolean;
};

/** Vectors of different lengths or with no magnitude share nothing, so they score 0. */
export function cosine(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i]! * b[i]!;
    aa += a[i]! * a[i]!;
    bb += b[i]! * b[i]!;
  }
  return aa === 0 || bb === 0 ? 0 : dot / Math.sqrt(aa * bb);
}

type Top = { personId: PersonId; exemplarId: ExemplarId; score: number; lead: number };

function topPerson(print: Voiceprint, candidates: readonly VoiceCandidate[]): Top | null {
  let best: Top | null = null;
  let runnerUp = -Infinity;
  for (const { personId, exemplars } of candidates) {
    // A person's score is their best exemplar; embeddings from different models are not comparable.
    let score = -Infinity;
    let exemplarId: ExemplarId | null = null;
    for (const exemplar of exemplars) {
      if (exemplar.voiceModel !== print.voiceModel) continue;
      const similarity = cosine(print.embedding, exemplar.embedding);
      if (similarity > score) {
        score = similarity;
        exemplarId = exemplar.id;
      }
    }
    if (exemplarId === null) continue;
    if (best === null || score > best.score) {
      if (best) runnerUp = best.score;
      best = { personId, exemplarId, score, lead: 0 };
    } else if (score > runnerUp) {
      runnerUp = score;
    }
  }
  return best && { ...best, lead: best.score - runnerUp };
}

/**
 * Names each meeting voice after the remembered person it sounds most like. A person can be at
 * most one speaker of a meeting: when several voices sound most like the same person, only the
 * closest keeps them and the rest stay unmatched rather than falling back to a weaker guess.
 */
export function matchVoices(
  prints: readonly Voiceprint[],
  candidates: readonly VoiceCandidate[],
): VoiceMatch[] {
  const tops = prints.map((print) => topPerson(print, candidates));
  const owner = new Map<PersonId, number>();
  tops.forEach((top, index) => {
    if (!top || top.score < VOICE_CUTOFFS.suggest) return;
    const held = owner.get(top.personId);
    if (held === undefined || top.score > tops[held]!.score) owner.set(top.personId, index);
  });
  return prints.flatMap(({ speakerId }, index) => {
    const top = tops[index];
    if (!top || owner.get(top.personId) !== index) return [];
    const { personId, exemplarId, score, lead } = top;
    // Another voice that sounds almost as much like the person may be them, so neither is sure.
    const rival = Math.max(
      -Infinity,
      ...tops.flatMap((other, at) =>
        at !== index && other?.personId === personId ? [other.score] : [],
      ),
    );
    const confident =
      score >= VOICE_CUTOFFS.auto && lead >= VOICE_LEAD && score - rival >= VOICE_LEAD;
    return [{ speakerId, personId, exemplarId, score, confident }];
  });
}
