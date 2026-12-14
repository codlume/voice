import { detectLanguage } from "../detect.ts";
import { type Language, languageProfiles } from "../language.ts";
import {
  alike,
  contentWords,
  sharedWords,
  sharesWord,
  type decisionStatuses,
  fold,
  type Found,
  type FoundTask,
  MAX_EVIDENCE,
  type questionStatuses,
  type Restated,
  type taskStatuses,
  words,
} from "./ledger.ts";
import type { NumberedLine } from "./lines.ts";
import type { Evidence, LineRef, SpeakerId } from "./provider.ts";

/**
 * One part as the model wrote it. The grammar has already limited every line number to the part.
 * Its topics are not read: titled before any item, they named the part's first lines.
 */
export type RawPart = {
  topics: { title: string; start: LineRef }[];
  decisions: { evidence: LineRef[]; text: string; status: (typeof decisionStatuses)[number] }[];
  /** Tasks the model found itself, in a part where code found no commitment lines. */
  actions?: {
    evidence: LineRef[];
    owner: string;
    task: string;
    due: string;
    status: (typeof taskStatuses)[number];
  }[];
  questions: { evidence: LineRef[]; text: string; status: (typeof questionStatuses)[number] }[];
  /** One entry per commitment the part was asked about, under the number of its first line. */
  commitments?: Record<
    string,
    { status: (typeof taskStatuses)[number] | "none"; task?: string; due?: string }
  >;
};

/** A proposal that at least two other participants accept, from the proposal to the last acceptance. */
export type Agreed = { evidence: Evidence; from: LineRef; to: LineRef };

/**
 * Lines close together in which one speaker says they will do something, or a line that asks
 * someone to do it with that person's answer.
 */
export type Commitment = {
  ref: LineRef;
  evidence: Evidence;
  speaker: SpeakerId;
  /** The deadlines the speaker gave in these lines, in the order said. A commitment with one is a real task. */
  dues: readonly string[];
};

export type Rule = "status" | "fragment" | "number" | "support" | "speech";
export type Dropped = { rule: Rule; text: string };

export type CheckedPart = {
  decisions: Found[];
  tasks: FoundTask[];
  questions: Found[];
  dropped: Dropped[];
};

/** What the checks read an item against. */
export type Transcript = {
  lines: readonly NumberedLine[];
  position: ReadonlyMap<LineRef, number>;
  numberWords: ReadonlyMap<string, number>;
  language: Language | null;
  /** Numbers and dates the user wrote down count as said. */
  notes: string;
  /** "Speaker 2" in an item is a name, not an amount. */
  labels: readonly string[];
  recapFromMs: number;
  /** How much a shared word says: one on few lines says more than one on every line. */
  rarity: ReadonlyMap<string, number>;
  commitments: readonly Commitment[];
  leftOpen: readonly LeftOpen[];
  agreed: readonly Agreed[];
  corrections: readonly Correction[];
  /** Lines whose label may name the wrong speaker, see `doubtfulLines`. */
  doubtful: ReadonlySet<LineRef>;
};

/** An item's numbers and words must be said within this many lines of the lines it cites. */
export const WINDOW_LINES = 5;
/** Where a closing recap starts, as a share of the meeting: one of 30 minutes took the last 6%. */
const RECAP_SHARE = 0.9;
/** An owner who says nothing this close to the cited lines did not take the task there. */
const OWNER_REACH_LINES = 3;
/** A task needs a verb and an object; anything shorter is a fragment. */
const MIN_TASK_WORDS = 3;
/**
 * "Yep." came out as a decision: the reply to one, copied from the line after it. Two words can
 * decide: "We cancel."
 */
const MIN_DECISION_WORDS = 2;
const UNDATED_TASK_WORDS = 4;
/** Without its deadline a task still says a verb and what it is done to. */
const NAMED_TASK_WORDS = 2;
const SUPPORT_STEM = 4;
/** An item of fewer content words than this is backed by one of them: Polish inflects "zająć" to "zajmę". */
const SUPPORTED_BY_ONE = 4;
/** "I'll post it." "By when?" "I'll post it Friday." is one commitment. */
const COMMITMENT_GAP_LINES = 2;

export function transcriptOf(
  lines: readonly NumberedLine[],
  language: Language | null,
  notes: string,
): Transcript {
  const labels = [...new Set(lines.map(({ label }) => label))].filter((label) => /\d/.test(label));
  // English number words are read in every meeting: a Polish team says "two sprints" too.
  const numberWords = new Map([
    ["poltora", 1.5],
    ["poltorej", 1.5],
  ]);
  for (const id of new Set<Language>(language ? ["en", language] : ["en"])) {
    const { cardinals, ordinals } = languageProfiles[id].numbers;
    for (const [word, value] of cardinals) numberWords.set(fold(word), value);
    for (const [word, value] of ordinals) numberWords.set(fold(word), value);
  }
  const first = lines[0]?.startMs ?? 0;
  const last = lines.at(-1)?.startMs ?? 0;
  const transcript: Transcript = {
    lines,
    position: new Map(lines.map((line, index) => [line.ref, index])),
    numberWords,
    language,
    notes,
    labels: labels.toSorted((a, b) => b.length - a.length),
    recapFromMs: first + (last - first) * RECAP_SHARE,
    rarity: rarityOf(lines),
    commitments: [],
    leftOpen: leftOpenIn(lines).map((matter) => namedInLanguage(matter, language)),
    agreed: agreedIn(lines),
    corrections: [],
    doubtful: doubtfulLines(lines),
  };
  transcript.corrections = correctionsIn(transcript);
  const commitments = commitmentsIn(transcript)
    .map((commitment) =>
      Object.assign(commitment, {
        dues: movedDues(commitment, transcript) ?? duesOf(commitment, transcript),
      }),
    )
    // Without a deadline, a line is a commitment only when it names the work.
    .filter(
      ({ dues, evidence }) =>
        dues.length > 0 ||
        workNamed(cited(transcript, evidence).map(({ text }) => text)) >= UNDATED_NAMING_WORDS,
    );
  return { ...transcript, commitments };
}

/**
 * How a promise opens before its verb: "Okay, I'll", "Dobra, to ja". Without it "I'll sort the
 * invoice out" reads as the task, "Sort the invoice out".
 */
const TAKES_OPENING =
  /^(?:\P{L}*(?:okay|ok|yeah|yes|so|and|well|right|um+|uh+|dobra|okej|no|tak|yy+)(?!\p{L}))*\P{L}*(?:i['’]?ll|i will|i['’]?m going to|i am going to|i['’]?m gonna|(?:to\s+)?ja(?:\s+to)?)\s+/iu;

/** A matter the meeting says it leaves open: the sentence as said, and what it is about. */
export type LeftOpen = Found & { subject: string };

// A guest speaks English in a Polish meeting: the summary names the matter and does not quote them.
const LEFT_OPEN_IN: Partial<Record<Language, string>> = { en: "Left open", pl: "Do ustalenia" };

function namedInLanguage(matter: LeftOpen, language: Language | null): LeftOpen {
  const label = language === null ? undefined : LEFT_OPEN_IN[language];
  const said = detectLanguage(matter.text);
  if (label === undefined || said === undefined || said === language) return matter;
  const subject = new Set(matter.subject.split(" "));
  const named = (matter.text.match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) =>
    subject.has(fold(word)),
  );
  return named.length === 0
    ? matter
    : { ...matter, text: `${label}: ${[...new Set(named)].join(" ")}.` };
}

const LEFT_OPEN = new RegExp(
  [
    // "The branch stays open all weekend" is about its hours, not a matter left open.
    String.raw`(?:still|stays?|remains?) open(?!\s+(?:\p{N}|the whole|all\s|throughout|during|as (?:normal|usual)|every|late|longer|to the public))`,
    String.raw`(?:leave|leaving)\s+(?:[\p{L}\p{N}'’-]+\s+){1,5}?open`,
    String.raw`(?:not (?:deciding|going to (?:decide|settle))|(?:don['’]?t|do not) want to (?:decide|settle))\s.*(?:today|now|yet|here|in this meeting)`,
    String.raw`park\s+(?:[\p{L}\p{N}'’-]+\s+){1,4}?and come back`,
    String.raw`zostawiamy\s+(?:\p{L}+\s+){0,4}?otwart\p{L}+`,
    String.raw`(?:zostaje|pozostaje)\s+otwart\p{L}+(?!\s+(?:\p{N}|do\s|od\s|przez\s|cał\p{L}+|normalnie|w (?:weekend|święta|sobot|niedziel)))`,
    String.raw`nie (?:rozstrzygniemy|rozstrzygamy|decydujemy|zdecydujemy|chcę (?:\p{L}+\s+)?(?:rozstrzygać|decydować))\s+(?:\p{L}+\s+){0,4}?(?:dzisiaj|dziś|teraz|tutaj|na tym spotkaniu)`,
    String.raw`otwart[yae],?\s+(?:wracamy|wrócimy)`,
  ]
    .map((said) => `(?<!\\p{L})(?:${said})`)
    .join("|"),
  "iu",
);
// "So, open stuff. The caterer, waiting for a quote. The room, open."
const OPEN_LIST =
  /(?<!\p{L})(?:open (?:stuff|items|points|questions|things)|otwarte (?:sprawy|kwestie|tematy|pytania))(?!\p{L})/iu;
const LISTED_OPEN =
  /,\s+(?:still\s+)?(?:open|waiting (?:for|on)|otwart[yae]|czeka(?:my)? na)(?!\p{L})/iu;

// The words of the patterns above, which say that a matter is open and not which one.
const OPEN_WORDS = new Set(
  words(
    "still stay stays remain remains open leave leaving let lets not deciding going decide settle today now yet park come back waiting " +
      "don dont want here this meeting " +
      "zostawiamy zostaje pozostaje otwarty otwarta otwarte rozstrzygniemy rozstrzygamy decydujemy zdecydujemy dzisiaj dziś teraz wracamy wrócimy czeka czekamy " +
      "chcę rozstrzygać decydować tutaj tym spotkaniu",
  ),
);
const SUBJECT_WORDS = 2;
const MIN_SUBJECT_LETTERS = 3;
/** A longer sentence is a line the recogniser left without full stops. */
const MAX_SENTENCE_WORDS = 25;

const STUTTER = /(?<![\p{L}'’])([\p{L}'’]+),\s+(?:(?:um+|uh+|yyy+|eee+),\s+)?\1(?![\p{L}'’])/giu;
const length = (text: string) => text.trim().split(/\s+/).length;
const asSaid = (sentence: string) => sentence.trim().replace(STUTTER, "$1");

/**
 * What the meeting says it leaves open: "let's leave the caterer open and return to it in May", "to
 * zostawiamy otwarte". Gemma, asked for decisions, reads over these or files the favoured option as
 * decided. Each is the one sentence as said. Its subject is what the marker holds ("leave the
 * caterer open"), or else the two words before it that the fewest lines of the meeting say. One
 * that names nothing ("it's still open") is skipped, and those on one subject are one matter in the
 * fullest wording.
 */
function leftOpenIn(lines: readonly NumberedLine[]): LeftOpen[] {
  const saidOn = new Map<string, number>();
  for (const { text } of lines) {
    for (const word of new Set(words(text))) saidOn.set(word, (saidOn.get(word) ?? 0) + 1);
  }
  const named = (text: string) =>
    [...contentWords(text, Infinity)]
      .filter((word) => word.length >= MIN_SUBJECT_LETTERS && !OPEN_WORDS.has(word))
      .toSorted((a, b) => saidOn.get(a)! - saidOn.get(b)!)
      .slice(0, SUBJECT_WORDS)
      .join(" ");
  const found: (LeftOpen & { said: string })[] = [];
  for (const line of lines) {
    const listed = OPEN_LIST.test(line.text);
    for (const sentence of sentences(line.text)) {
      const open = LEFT_OPEN.exec(sentence);
      const marker = open ?? (listed ? LISTED_OPEN.exec(sentence) : null);
      if (marker === null || QUOTED.test(sentence)) continue;
      // "We're not deciding today about the deposit": what is left open comes last.
      const subject =
        named(marker[0]) ||
        named(sentence.slice(0, marker.index)) ||
        (open ? named(sentence.slice(marker.index + marker[0].length)) : "");
      if (subject === "") continue;
      const last = found.at(-1);
      // "I don't want to decide this today. Let's leave the venue open." is one matter, said twice.
      if (!listed && last?.evidence.length === 1 && last.evidence[0] === line.ref) found.pop();
      const earlier = found.findIndex(
        (matter) => sharesWord(matter.subject, sentence) || sharesWord(subject, matter.said),
      );
      const same = found[earlier];
      const fuller =
        same !== undefined &&
        (length(sentence) > MAX_SENTENCE_WORDS
          ? length(same.text) < length(sentence)
          : length(same.text) <= MAX_SENTENCE_WORDS &&
            contentWords(same.text).size > contentWords(sentence).size);
      found[same ? earlier : found.length] = {
        text: fuller ? same.text : asSaid(sentence),
        subject: same ? `${same.subject} ${subject}` : subject,
        said: same ? `${same.said} ${sentence}` : sentence,
        evidence: [...new Set([...(same?.evidence ?? []), line.ref])].slice(0, MAX_EVIDENCE) as [
          LineRef,
          ...LineRef[],
        ],
      };
    }
  }
  return found.map(({ text, subject, evidence }) => ({ text, subject, evidence }));
}

// "That stays an open question", "nie wiemy jeszcze": no answer, and no subject.
const NO_ANSWER_YET =
  /(?<!\p{L})(?:open question|(?:don['’]?t|do not) (?:know|have (?:an|the) answer) yet|nobody knows|to be decided|tbd|otwarte pytanie|pytanie otwarte|(?:nie wiemy|nie wiadomo) jeszcze|jeszcze nie wiemy|do ustalenia)(?!\p{L})/iu;
/** A question is parked on its own lines or within this many after them. */
const PARKED_REACH_LINES = 3;

/**
 * Whether the meeting parked this question where it was asked. Gemma files as open most
 * questions a meeting asks, and most of those are answered a line later.
 */
export function parkedNear(question: Found, transcript: Transcript): boolean {
  const from = transcript.position.get(question.evidence[0])!;
  const to = transcript.position.get(question.evidence.at(-1)!)! + PARKED_REACH_LINES;
  return transcript.lines
    .slice(from, to + 1)
    .some(({ text }) => LEFT_OPEN.test(text) || NO_ANSWER_YET.test(text));
}

/** How a participant accepts a proposal: "Works for me.", "Środa mi pasuje." */
const ACCEPTS =
  /(?<!\p{L})(?<!(?:nie|not|n['’]t)\s+(?:\p{L}+\s+)?)(?:pasuje|jestem za|zgoda|zgadzam się|umowa stoi|niech będzie|niech tak będzie|może być|zróbmy tak|tak zróbmy|tak robimy|to robimy|ustalone|postanowione|works for me|sounds good|(?:i['’]m|i am) (?:fine|good|ok|okay|happy) with|agreed|fine by me|let['’]s do (?:it|that)|i['’]m in|i can live with|decided|settled)(?!\p{L})/iu;
/** "Me too." accepts only what the line before it accepted. */
const ACCEPTS_TOO = /^\P{L}*(?:mi też|ja też|me too|same here)(?!\p{L})/iu;
/** "Works for me." "Me too, agreed." two lines on is the same agreement. */
const AGREEMENT_GAP_LINES = 4;
/** The proposal is the last thing of substance someone else said before the first acceptance. */
const PROPOSAL_REACH_LINES = 3;
const MIN_PROPOSAL_WORDS = 5;
const MIN_ACCEPTING = 2;

/**
 * A choice the group makes without anyone announcing it ("I'd go with the blue one." "Works for
 * me." "Me too.") is the decision Gemma passes over. One acceptance is as often a remark as a
 * decision; where two participants other than the proposer accept, 21 of the 22 places in the
 * fixtures are a decision of the meeting.
 */
function agreedIn(lines: readonly NumberedLine[]): Agreed[] {
  const found: {
    proposal: NumberedLine | undefined;
    first: LineRef;
    last: number;
    by: Set<SpeakerId>;
  }[] = [];
  for (const [at, line] of lines.entries()) {
    const open = found.at(-1);
    const near = open !== undefined && at - open.last <= AGREEMENT_GAP_LINES;
    if (!ACCEPTS.test(line.text) && !(near && ACCEPTS_TOO.test(line.text))) continue;
    if (near) {
      open.last = at;
      open.by.add(line.speaker);
      continue;
    }
    found.push({
      proposal: lines
        .slice(Math.max(0, at - PROPOSAL_REACH_LINES), at)
        .findLast(
          ({ speaker, text }) =>
            speaker !== line.speaker && text.trim().split(/\s+/).length >= MIN_PROPOSAL_WORDS,
        ),
      first: line.ref,
      last: at,
      by: new Set([line.speaker]),
    });
  }
  return found.flatMap(({ proposal, first, last, by }) => {
    if (!proposal) return [];
    by.delete(proposal.speaker);
    return by.size >= MIN_ACCEPTING
      ? [{ evidence: [proposal.ref, first] as const, from: proposal.ref, to: lines[last]!.ref }]
      : [];
  });
}

/**
 * Nearly every task in a meeting is taken in the first person ("I'll send it", "To ja wydrukuję"),
 * and Gemma, left to find tasks in 150 lines, passed over a third of them. Code finds these lines
 * and the model words each one, so none is skipped and the owner is the speaker.
 */
const promised = (text: string) => taking(text, FIRST_PERSON).join(" ");
/**
 * "I'll book it with the deposit." "Me. I'll book the hall, pay the deposit and order the chairs.":
 * the second promise says the first again and twice as much, and Gemma words the line it is pointed
 * at, so the commitment is keyed by that one.
 */
const RESTATED_STEMS = 2;
const FULLER = 2;

function commitmentsIn(transcript: Transcript): Omit<Commitment, "dues">[] {
  const { lines } = transcript;
  const duesIn = (text: string) => deadlinePhrases(text, transcript).map((due) => fold(due.text));
  const found: (Omit<Commitment, "dues"> & {
    last: number;
    said: string;
    /** The promise of the line that joined last. */
    latest: string;
    due: string[];
  })[] = [];
  for (const [at, line] of lines.entries()) {
    if (!takesTask(line.text)) {
      // "Can you send it?" "Sure." The one who answers has the task, unless they take it in
      // words of their own, which is a commitment already.
      const next = lines.slice(at + 1, at + 1 + COMMITMENT_GAP_LINES);
      const reply = next.findIndex(({ speaker }) => speaker !== line.speaker);
      // "Can you forward that to me?" "And I'll write the invitation." "Yep.": the yes is to the
      // promise the asker went on to make.
      const answer =
        givesTask(line.text) &&
        !next.slice(0, Math.max(reply, 0)).some(({ text }) => takesTask(text))
          ? next[reply]
          : undefined;
      if (
        answer &&
        !takesTask(answer.text) &&
        AGREES.test(answer.text) &&
        length(answer.text) <= ANSWER_MAX_WORDS
      ) {
        found.push({
          ref: line.ref,
          evidence: [line.ref, answer.ref],
          speaker: answer.speaker,
          last: -Infinity,
          said: "",
          latest: "",
          due: [],
        });
      }
      continue;
    }
    const open = found.at(-1);
    const promise = promised(line.text);
    // "And I order the coffee by Friday", read as a promise only for its date, is the recap of
    // one the speaker made before.
    if (
      !takesInWords(line.text) &&
      line.startMs >= transcript.recapFromMs &&
      found.some(
        (earlier) =>
          earlier.speaker === line.speaker &&
          sharedStems(supportStems(`${earlier.said} ${earlier.latest}`), promise) >= RESTATED_STEMS,
      )
    ) {
      continue;
    }
    const stems = supportStems(open?.said ?? "");
    const due = duesIn(line.text);
    const shared = sharedStems(stems, promise);
    // "I'll get the quote by the end of next week." "And I'll call the supplier on Monday about the
    // quote." are two tasks, each with its day. With another day, a promise goes on with the one
    // before it only when it says that one's work again.
    const anotherDay =
      open !== undefined &&
      open.due.length > 0 &&
      due.length > 0 &&
      !due.some((day) => open.due.some((other) => other.includes(day) || day.includes(other)));
    if (
      open &&
      open.speaker === line.speaker &&
      at - open.last <= COMMITMENT_GAP_LINES + 1 &&
      open.evidence.length < MAX_EVIDENCE &&
      // "I'll book the hall." "Great." "And I'll order the chairs from the depot." are two tasks. A
      // second promise goes on with the first when it says its work again or dates it.
      (anotherDay
        ? sharedStems(supportStems(open.latest), promise) >= RESTATED_STEMS
        : shared > 0 || (open.due.length === 0 && due.length > 0))
    ) {
      open.evidence = [...open.evidence, line.ref];
      open.last = at;
      open.latest = promise;
      open.due = [...open.due, ...due];
      if (
        sharedStems(stems, promise) >= RESTATED_STEMS &&
        supportStems(promise).size >= FULLER * stems.size
      ) {
        open.ref = line.ref;
        open.said = promise;
      }
    } else {
      found.push({
        ref: line.ref,
        evidence: [line.ref],
        speaker: line.speaker,
        last: at,
        said: promise,
        latest: promise,
        due,
      });
    }
  }
  return found
    .toSorted((a, b) => a.ref - b.ref)
    .map(({ ref, evidence, speaker }) => ({ ref, evidence, speaker }));
}

/**
 * "Can you post it?" "Sure, that's a moment's work." takes the task. "Can you tell me the totals
 * again?" "Yeah. So they were ..." answers the question in the meeting and takes nothing.
 */
const ANSWER_MAX_WORDS = 15;

/**
 * "By when?", "When can you have it ready?", "Na kiedy to będzie?": a question about when the one
 * asked will do it. "When does the fair open?" asks about something else. A recogniser may drop the
 * "?".
 */
const ASKS_WHEN =
  /^\P{L}*(?:by when|when|until when|do kiedy|na kiedy|kiedy)\P{L}*$|(?<!\p{L})(?:by when|until when|do kiedy|na kiedy|when (?:can|could|will|would|do) you|kiedy \p{L}+(?:sz|cie))(?!\p{L})/iu;
const ASKS_WHEN_WORDS = 10;
const asksWhen = (text: string) =>
  ASKS_WHEN.test(text) && text.trim().split(/\s+/).length <= ASKS_WHEN_WORDS;
/** "by", "do", "until": what a deadline opens with, unlike "on Monday", which may name the work's day. */
const BY =
  /^(?:by|before|until|till|no later than|within|do|przed|najpóźniej|nie później niż|w ciągu)(?!\p{L})/iu;

/** "Can the leaflets go on the third instead?": a later line that moves a task's date. */
const MOVES =
  /(?<!\p{L})(?:instead|moves? to|moved to|push(?:ed)? (?:it |that |this )?(?:back )?to|reschedul\p{L}*|przesuwamy|przesuwam|przesuń\p{L}*|przenosimy|zamiast)(?!\p{L})/iu;
/** A line that moves the task, or tells of the task asked for, names at least this many of its words. */
const MOVED_TASK_WORDS = 2;

/** The deadline a later line moves the task to, if one does; the last such line wins. */
function movedDues(
  commitment: Pick<Commitment, "evidence">,
  transcript: Transcript,
): string[] | null {
  const own = cited(transcript, commitment.evidence);
  // A recogniser drops the full stop, and "Okay so I'll" is no word of the task.
  const stems = supportStems(
    own
      .flatMap(({ text }) => taking(text, [...FIRST_PERSON, ...SECOND_PERSON]))
      .map((sentence) => sentence.replace(TAKES_OPENING, ""))
      .join(" "),
  );
  const after = transcript.position.get(commitment.evidence.at(-1)!)! + 1;
  const need = Math.max(MOVED_TASK_WORDS, Math.ceil(stems.size / 2));
  return (
    transcript.lines
      .slice(after)
      .filter(({ text }) => MOVES.test(text) && sharedStems(stems, text) >= need)
      .map(({ text }) => deadlinesIn(text, transcript))
      .findLast((dues) => dues.length > 0) ?? null
  );
}

/**
 * The line that asked the speaker to take the task, and what the one who asked said about it just
 * before, nearest first: "She is only free the week of the 5th. Can you take the visit?"
 */
function requestOf(
  commitment: Pick<Commitment, "evidence" | "speaker">,
  { lines, position }: Transcript,
): NumberedLine[] {
  const from = position.get(commitment.evidence[0])!;
  const request = lines
    .slice(Math.max(0, from - COMMITMENT_GAP_LINES), from)
    .findLast(({ speaker, text }) => speaker !== commitment.speaker && givesTask(text));
  if (!request) return [];
  const at = position.get(request.ref)!;
  const stems = supportStems(request.text);
  const before = lines
    .slice(Math.max(0, at - WINDOW_LINES), at)
    .filter(
      ({ speaker, text }) =>
        speaker === request.speaker && sharedStems(stems, text) >= MOVED_TASK_WORDS,
    );
  return [request, ...before.toReversed()];
}

const texts = (phrases: readonly { text: string }[]) => phrases.map(({ text }) => text);

/** A deadline said this many sentences after the promise still goes with it. */
const DEADLINE_SENTENCES = 2;

/**
 * The deadlines said with a commitment's promise, nearest it first: a "by" or "do" in the sentence
 * that takes or gives the task, the speaker's answer to "by when?", a "by" said around the promise,
 * then any other date said there. Around the promise is the two sentences after it, a later
 * sentence of its line that is nothing but a deadline ("Do piątku."), and the sentence before it
 * when the speaker talks of themselves there ("I'm seeing him on Tuesday anyway. I'll agree it with
 * him"). A deadline said anywhere else belongs to something else. "I'll print it by Monday. If I
 * print Monday, it is dry before the 9th" is due Monday; "I'll book the band for late May. I'll
 * have prices by Monday" is due Monday.
 */
function duesOf(commitment: Omit<Commitment, "dues">, transcript: Transcript): string[] {
  const { lines, position } = transcript;
  const at = position.get(commitment.evidence.at(-1)!)!;
  const answer = asksWhen(lines[at + 1]?.text ?? "") ? lines[at + 2] : undefined;
  let after = Number.POSITIVE_INFINITY;
  const said = cited(transcript, commitment.evidence).flatMap(({ speaker, text }) => {
    const own = speaker === commitment.speaker;
    const promises = taking(text, own ? FIRST_PERSON : SECOND_PERSON);
    let inLine = Number.POSITIVE_INFINITY;
    return sentences(text).flatMap((sentence, index, all) => {
      const promise = promises.includes(sentence);
      after = promise ? 0 : after + 1;
      inLine = promise ? 0 : inLine + 1;
      const before = own && promises.includes(all[index + 1]!) && saysI(sentence, transcript);
      return (
        deadlinePhrases(sentence, transcript)
          .filter(
            (phrase) =>
              after <= DEADLINE_SENTENCES ||
              before ||
              (Number.isFinite(inLine) && words(phrase.text).length === words(sentence).length),
          )
          // A date said without "by" or "on" is the task's only in the promise or right after it.
          .filter(({ bare }) => !bare || inLine <= 1)
          .map((phrase) => ({ text: phrase.text, promise }))
      );
    });
  });
  const by = (phrases: { text: string }[]) => texts(phrases).filter((text) => BY.test(text));
  const nearestFirst = [
    by(said.filter(({ promise }) => promise)),
    answer?.speaker === commitment.speaker ? texts(deadlinePhrases(answer.text, transcript)) : [],
    by(said),
    texts(said),
  ];
  return nearestFirst.find((dues) => dues.length > 0) ?? [];
}

/** "Who prints the badges?": a question to the room, its verb and what it asks about. */
const ASKS_WHO = /(?<!\p{L})(?:who|kto)\s+(\p{L}+)\s+([^?.!,]+)\?/iu;
const ASKED_WORDS = 4;
const VERB_STEM = 4;
const verbStem = (word: string) => fold(word).slice(0, VERB_STEM);

/**
 * The task with what the question it answers asked about. After "Who prints the badges?", "I'll
 * print the first batch" leaves the badges out, and so does the task the model writes from it:
 * "Print the first batch" becomes "Print the badges, the first batch".
 */
function withAsked(
  text: string,
  { evidence }: Pick<Commitment, "evidence">,
  transcript: Transcript,
) {
  const [verb = "", ...rest] = text.split(" ");
  const from = transcript.position.get(evidence[0])!;
  const question = transcript.lines
    .slice(Math.max(0, from - COMMITMENT_GAP_LINES), from + 1)
    .map((line) => ASKS_WHO.exec(line.text))
    .findLast((asked) => asked && verbStem(asked[1]!) === verbStem(verb));
  const about = question?.[2]?.trim() ?? "";
  const stems = supportStems(about);
  return rest.length === 0 ||
    stems.size === 0 ||
    about.split(/\s+/).length > ASKED_WORDS ||
    sharedStems(stems, text) > 0
    ? text
    : `${verb} ${about}, ${rest.join(" ")}`;
}

const namesLabel = (text: string, label: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`,
    "u",
  ).test(text);

/**
 * "I'll lend you the keys" under Speaker 2's label came back as "Lend the keys to Speaker 2": Gemma
 * names the one speaking where the one spoken to belongs. That is whoever spoke just before; a task
 * that names a second person as well has mixed more than that up, and is null.
 */
function toAddressed(
  text: string,
  commitment: Pick<Commitment, "ref" | "speaker">,
  transcript: Transcript,
  speakers: readonly Mention[],
): string | null {
  const own = speakers.find(({ id }) => id === commitment.speaker)?.label;
  const at = transcript.position.get(commitment.ref)!;
  if (!own || transcript.lines[at]!.speaker !== commitment.speaker || !namesLabel(text, own)) {
    return text;
  }
  const before = transcript.lines
    .slice(Math.max(0, at - COMMITMENT_GAP_LINES), at)
    .findLast(({ speaker }) => speaker !== commitment.speaker);
  const addressed = speakers.find(({ id }) => id === before?.speaker)?.label;
  const others = speakers.filter(({ label }) => label !== own && namesLabel(text, label));
  return addressed && others.length === 0 ? text.replace(own, addressed) : null;
}

const cited = (transcript: Transcript, evidence: readonly LineRef[]) =>
  evidence.flatMap((ref) => transcript.lines[transcript.position.get(ref) ?? -1] ?? []);

/** Whether an item is cited only to the close of the meeting, where the recap is. */
export const citesClose = ({ evidence }: { evidence: Evidence }, transcript: Transcript) =>
  cited(transcript, evidence).every(({ startMs }) => startMs >= transcript.recapFromMs);

function around(
  transcript: Transcript,
  evidence: readonly LineRef[],
  reach: number,
): NumberedLine[] {
  const near = new Set<number>();
  for (const ref of evidence) {
    const at = transcript.position.get(ref);
    if (at === undefined) continue;
    for (let index = at - reach; index <= at + reach; index++) near.add(index);
  }
  return [...near].toSorted((a, b) => a - b).flatMap((index) => transcript.lines[index] ?? []);
}

type Quantity = { total: number; singles: number[]; spelled: boolean };

/**
 * The numbers a text states. Number words next to each other are one number ("trzy tysiące
 * dwieście" is 3200), digits among them included, and each word is also kept, so "3 200" and "3200"
 * both find it.
 */
export function quantities(text: string, numberWords: ReadonlyMap<string, number>): Quantity[] {
  const found: Quantity[] = [];
  let run: number[] = [];
  let spelled = 0;
  const close = () => {
    // Digits alone were counted where they stood.
    const said = spelled > 0;
    spelled = 0;
    if (!said) run = [];
    if (run.length === 0) return;
    let total = 0;
    let current = 0;
    for (const value of run) {
      if (value >= 1000) {
        total += (current || 1) * value;
        current = 0;
      } else if (value === 100 && current > 0 && current < 100) current *= 100;
      else current += value;
    }
    found.push({ total: total + current, singles: run, spelled: true });
    run = [];
  };
  // "Kanal5" and "H2" are names; "12k" and "30th" are numbers with a suffix.
  for (const token of fold(text).match(/\d+(?:[.,]\d+)*|\p{L}[\p{L}\p{N}]*/gu) ?? []) {
    if (/^\d/.test(token)) {
      const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(token);
      for (const digits of grouped ? [token.replace(/[.,]/g, "")] : token.split(/[.,]/)) {
        found.push({ total: Number(digits), singles: [Number(digits)], spelled: false });
      }
      // A recogniser writes half a spoken number in digits: "20 siódmego" is the 27th.
      if (/^\d+$/.test(token)) run.push(Number(token));
      else close();
      continue;
    }
    const value = numberWords.get(token);
    if (value === undefined) close();
    else {
      run.push(value);
      spelled++;
    }
  }
  close();
  return found;
}

/** Every value a text could mean, part sums included: "trzydzieści dwa tysiące" backs "32 tys.". */
function saidValues(text: string, numberWords: ReadonlyMap<string, number>): Set<number> {
  const values = new Set<number>();
  for (const { total, singles } of quantities(text, numberWords)) {
    values.add(total);
    let sum = 0;
    for (const single of singles) {
      values.add(single);
      values.add((sum += single));
    }
  }
  return values;
}

/** One row per weekday and month, so "April" and "kwietnia" are one name. */
const CALENDAR = [
  "monday|poniedzial",
  "tuesday|wtorek|wtork",
  "wednesday|srod[aye]|srodzie",
  "thursday|czwartek|czwartk",
  "friday|piatek|piatk",
  "saturday|sobot",
  "sunday|niedziel",
  "january|styczen|styczni",
  "february|lut(?:y|ego|ym)$",
  "marzec|marc[au]",
  "april|kwiecien|kwietni",
  "june|czerwiec|czerwc",
  "july|lipiec|lipc",
  "august|sierpien|sierpni",
  "september|wrzesien|wrzesni",
  "october|pazdziernik",
  "november|listopad",
  "december|grudzien|grudni",
].map((names) => new RegExp(`^(?:${names})`));

/** The weekdays and months a text names, as indexes into `CALENDAR`. "May" and "March" are also verbs, so they are not read. */
const calendarNames = (text: string) =>
  new Set(
    words(text).flatMap((word) => {
      const at = CALENDAR.findIndex((name) => name.test(word));
      return at < 0 ? [] : [at];
    }),
  );

/** Whether a word is a weekday or a month: two decisions that share "December" share no subject. */
export const namesCalendar = (word: string) => calendarNames(word).size > 0;

const FIRST_MONTH = CALENDAR.findIndex((name) => name.test("january"));
const isMonth = (word: string) =>
  CALENDAR.findIndex((name) => name.test(fold(word))) >= FIRST_MONTH;

/** The days a text names per month: "drugiego marca" and "March 2" are both day 2 of one month. */
function monthDays(text: string, numberWords: ReadonlyMap<string, number>): Map<number, number[]> {
  const said = words(text);
  const days = new Map<number, number[]>();
  for (const [at, word] of said.entries()) {
    const month = CALENDAR.findIndex((name, index) => index >= FIRST_MONTH && name.test(word));
    if (month < 0) continue;
    const before = said.slice(0, at).filter((earlier) => earlier !== "of" && earlier !== "the");
    const day =
      quantities(before.slice(-2).join(" "), numberWords).at(-1) ??
      quantities(said[at + 1] ?? "", numberWords)[0];
    const adjacent =
      quantities(before.at(-1) ?? "", numberWords).length > 0 ||
      quantities(said[at + 1] ?? "", numberWords).length > 0;
    if (day && adjacent) days.set(month, [...(days.get(month) ?? []), day.total]);
  }
  return days;
}

/**
 * Whether `later` moves a date that `earlier` set: both name a day in the same month, and no day is
 * the same. Gemma, asked whether "the fair is on 19 May" changes "the fair is on 5 May", said no;
 * the dates themselves say yes.
 */
export function movesDate(earlier: string, later: string, transcript: Transcript): boolean {
  const before = monthDays(earlier, transcript.numberWords);
  const after = monthDays(later, transcript.numberWords);
  return [...before].some(([month, days]) => {
    const moved = after.get(month);
    return moved !== undefined && !days.some((day) => moved.includes(day));
  });
}

const CALLS_OFF =
  /(?<![\p{L}'’])(?:cancel(?:led|ed|ling|ing|s)?|call(?:ed|ing)? (?:it )?off|scrap(?:ped|ping)?|no (?:\p{L}+ ){1,3}this (?:year|quarter|month)|odwołujemy|odwołane|rezygnujemy z|kasujemy|w tym roku bez)(?!\p{L})/iu;
const BACK_ON =
  /(?<![\p{L}'’])(?:back on|on again|after all|revers(?:e|ed|ing)|reinstat(?:e|ed|ing)|przywracamy|wraca do planu|jednak (?:robimy|jedziemy|organizujemy|się odbędzie))(?!\p{L})/iu;

/**
 * Whether `later` puts back on what `earlier` called off, by what the items say and the lines they
 * were read from: "No stand this year." and, an hour on, "We do the stand after all." Gemma keeps
 * both as final: the cancellation was a decision when it was made.
 */
export function putsBackOn(earlier: Found, later: Found, transcript: Transcript): boolean {
  const calledOff = `${earlier.text}\n${saidIn(cited(transcript, earlier.evidence))}`;
  const backOn = `${later.text}\n${saidIn(around(transcript, later.evidence, WINDOW_LINES))}`;
  return CALLS_OFF.test(calledOff) && BACK_ON.test(backOn);
}

const REVISES =
  /(?<![\p{L}'’])(?:finally|in the end|after all|on second thought|change of plan|(?:i(?:['’]ve| have)?|we(?:['’]ve| have)?) changed (?:my|our) minds?|let['’]?s change|ostatecznie|koniec końców|jednak|zmiana planu|zmieniam zdanie|zmieniamy)(?!\p{L})/iu;

/** Whether the lines a decision was read from say that it revises what was decided before. */
export const revisesPlan = ({ evidence }: Found, transcript: Transcript) =>
  cited(transcript, evidence).some(({ text }) => REVISES.test(text));

/**
 * A value a later line replaces: "the fourteenth, not the seventh", "Friday, not Thursday", "Not
 * Brightway. The printer is Coppergate." Numbers are kept in digits, weekdays as their place in
 * `CALENDAR` and names as said.
 */
export type Correction = { ref: LineRef; old: readonly string[]; fresh: readonly string[] };

const weekdaysIn = (text: string) =>
  [...calendarNames(text)].filter((name) => name < FIRST_MONTH).map((name) => `day ${name}`);

const isWeekday = (value: string) => value.startsWith("day ");
const NAMED = "name ";
const isNamed = (value: string) => value.startsWith(NAMED);
/** "Not Brightway" replaces a name: it changes a decision only where one was made with that name. */
export const replacesName = ({ old }: Correction) => old.every(isNamed);

/** Whether a text states one of a correction's values; a name in any of its endings. */
const statesValue = (text: string, values: readonly string[], transcript: Transcript) => {
  const stated = new Set([
    ...valuesIn(text, transcript.numberWords),
    ...[...monthDays(text, transcript.numberWords).values()]
      .flat()
      .filter((day) => day <= LAST_SPELLED_DAY)
      .map(String),
  ]);
  const said = words(text);
  return values.some((value) =>
    isNamed(value)
      ? said.some((word) => alike(word, value.slice(NAMED.length)))
      : stated.has(value),
  );
};

/** The numbers and weekdays a text states, as a correction holds them. The 2 of "B2B" is none. */
const valuesIn = (text: string, numberWords: ReadonlyMap<string, number>) => [
  ...(inDigits(text, numberWords).match(/(?<!\p{L})\d+/gu) ?? []),
  ...weekdaysIn(text),
];

const NEGATES = /^(?:nie|not)$/;
/** "The first instead of the twenty-seventh": the value named after is the one replaced. */
const REPLACES = /^(?:zamiast|instead)$/;
/** "Not on the seventh", "nie w piątek": a word that may stand before a value. */
const BEFORE_VALUE = /^(?:the|on|to|by|of|from|na|w|we|do|od)$/;
const MIN_NAME_LETTERS = 3;
/** `inDigits` leaves "first" and "second" as words: they are as often an order as a count. */
const LAST_SPELLED_DAY = 2;
const INSTEAD = /^(?:tylko|ale|lecz|a|but|rather)$/;
const INSTEAD_REACH = 3;

/**
 * Where a speaker replaces a date or an amount: "let's make it the fourteenth, not the seventh",
 * "nie dziewiąty, tylko szesnasty", "16 nie 9". What was decided with the old value no longer
 * holds, whether or not Gemma reports the change.
 */
function correctionsIn(transcript: Transcript): Correction[] {
  const { numberWords } = transcript;
  const found: Correction[] = [];
  for (const { ref, text } of transcript.lines) {
    const tokens = [...text.matchAll(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)].map(
      ({ 0: word, index }, at, all) => ({
        word: fold(word),
        raw: word,
        // A sentence ends between this word and the next.
        closes: /[.?!]/.test(text.slice(index + word.length, all[at + 1]?.index ?? text.length)),
        pauses: /[,;]/.test(text.slice(index + word.length, all[at + 1]?.index ?? text.length)),
      }),
    );
    const isValue = (at: number) => {
      const token = tokens[at];
      return (
        token !== undefined &&
        (calendarNames(token.word).size > 0 ||
          quantities(token.raw, numberWords).some(isCount) ||
          dayOf(token.word, numberWords) !== null)
      );
    };
    const values = (from: number, to: number) => {
      const said = tokens.slice(from, to + 1);
      const stated = valuesIn(said.map(({ raw }) => raw).join(" "), numberWords);
      // "The first" and "the second" are read as a day only here, where a date is being replaced.
      return stated.some((value) => !isWeekday(value))
        ? stated
        : [
            ...said.flatMap(({ word }) => {
              const day = dayOf(word, numberWords);
              return day !== null && day <= LAST_SPELLED_DAY ? [String(day)] : [];
            }),
            ...stated,
          ];
    };
    /** The run of values that starts at `from`, as the index of its last word. */
    const runFrom = (from: number, toPause = false) => {
      let to = from;
      const ends = (token: (typeof tokens)[number]) => token.closes || (toPause && token.pauses);
      while (
        !ends(tokens[to]!) &&
        (isValue(to + 1) || (BEFORE_VALUE.test(tokens[to + 1]?.word ?? "") && isValue(to + 2)))
      ) {
        to += isValue(to + 1) ? 1 : 2;
      }
      return to;
    };
    /** A capitalised word inside its sentence that is no date or number: a name. */
    const isName = (at: number) => {
      const token = tokens[at];
      return (
        token !== undefined &&
        at > 0 &&
        !tokens[at - 1]!.closes &&
        /^\p{Lu}/u.test(token.raw) &&
        token.word.length >= MIN_NAME_LETTERS &&
        !isValue(at)
      );
    };
    const names = (from: number, to: number) =>
      tokens.flatMap(({ word }, at) =>
        at >= from && at <= to && isName(at) ? [`${NAMED}${word}`] : [],
      );
    const sentenceAt = (at: number) => {
      const opens = tokens.slice(0, at).findLastIndex((token) => token.closes) + 1;
      const ends = tokens.findIndex((token, next) => next >= at && token.closes);
      return tokens
        .slice(opens, ends < 0 ? tokens.length : ends + 1)
        .map(({ word }) => word)
        .join(" ");
    };
    for (const [at, { word, closes }] of tokens.entries()) {
      const replaces = REPLACES.test(word) && (word !== "instead" || tokens[at + 1]?.word === "of");
      if (!(replaces || NEGATES.test(word)) || closes) continue;
      const negator = word === "instead" ? at + 1 : at;
      if (tokens[negator]!.closes) continue;
      const first = BEFORE_VALUE.test(tokens[negator + 1]?.word ?? "") ? negator + 2 : negator + 1;
      // "Not Brightway. The printer is Coppergate.", "Coppergate, not Brightway.": the name that
      // ends the sentence is out, for the ones named beside it.
      if (isName(negator + 1) && (tokens[negator + 1]!.closes || negator + 2 === tokens.length)) {
        const opens = tokens.slice(0, at).findLastIndex((token) => token.closes) + 1;
        const beside = names(opens, at - 1);
        const ends = tokens.findIndex((token, next) => next > negator + 1 && token.closes);
        const fresh =
          beside.length > 0 || at > opens || negator + 2 === tokens.length
            ? beside
            : names(negator + 2, ends < 0 ? tokens.length - 1 : ends);
        const old = names(negator + 1, negator + 1);
        if (fresh.length > 0 && !fresh.includes(old[0]!)) found.push({ ref, old, fresh });
        continue;
      }
      if (!isValue(first)) continue;
      // "Instead of Tuesday the nineteenth, Thursday the twenty-first": the comma parts the two.
      const last = runFrom(first, replaces);
      const stated = values(first, last);
      // "Five nine hundred instead of six four hundred" compares two prices. A date is replaced:
      // the sentence names a weekday or a month, or the value is an ordinal, "the fourteenth". "The
      // second instead of the first" is as often an order.
      const day = dayOf(tokens[first]!.word, numberWords);
      const ordinal = day !== null && day > LAST_SPELLED_DAY && !/^\d+$/.test(tokens[first]!.word);
      if (replaces && calendarNames(sentenceAt(at)).size === 0 && !ordinal) continue;
      // A date is corrected by its number, and by its weekday only when no number is said.
      const byDay = stated.every(isWeekday);
      const sameKind = (value: string) => isWeekday(value) === byDay;
      const old = stated.filter(sameKind);
      let before = at - 1;
      while (
        before >= 0 &&
        !tokens[before]!.closes &&
        (isValue(before) || (BEFORE_VALUE.test(tokens[before]!.word) && isValue(before + 1)))
      )
        before--;
      let fresh = before < at - 1 ? values(before + 1, at - 1).filter(sameKind) : [];
      if (fresh.length === 0 && !tokens[last]!.closes) {
        let next = last + 1;
        const end = next + INSTEAD_REACH;
        while (
          next < end &&
          tokens[next] &&
          (INSTEAD.test(tokens[next]!.word) || BEFORE_VALUE.test(tokens[next]!.word))
        )
          next++;
        if ((replaces || next > last + 1) && isValue(next))
          fresh = values(next, runFrom(next)).filter(sameKind);
      }
      // "The call is on Friday at eleven. Not on Thursday.": the day said last before the "not".
      if (fresh.length === 0 && byDay) {
        const said = tokens.slice(0, at).findLast((token) => weekdaysIn(token.word).length > 0);
        fresh = said ? weekdaysIn(said.word) : [];
      }
      if (old.length > 0 && fresh.length > 0 && !old.some((value) => fresh.includes(value))) {
        found.push({ ref, old, fresh });
      }
    }
  }
  return found;
}

const CORRECTION_CONTEXT_LINES = 6;
const SAME_MATTER_STEMS = 2;

const aboutCorrection = (item: Found, correction: Correction, transcript: Transcript) => {
  const at = transcript.position.get(correction.ref)!;
  return (
    sharedStems(
      supportStems(item.text),
      saidIn(transcript.lines.slice(Math.max(0, at - CORRECTION_CONTEXT_LINES), at + 1)),
    ) >= SAME_MATTER_STEMS
  );
};

/** Whether a text states the value a correction replaced and not the one it moved to. */
export function statesReplaced(text: string, correction: Correction, transcript: Transcript) {
  return (
    statesValue(text, correction.old, transcript) &&
    !statesValue(text, correction.fresh, transcript)
  );
}

/**
 * Whether a correction replaces what this item states: the item was read from before the
 * correction, says the old value and not the new one, and shares words with the lines that lead
 * up to the correction.
 */
export const supersededBy = (item: Found, correction: Correction, transcript: Transcript) =>
  item.evidence.every((ref) => ref < correction.ref) &&
  statesReplaced(item.text, correction, transcript) &&
  aboutCorrection(item, correction, transcript);

/**
 * The decision with the corrected value in place of the old one: "We switch on Monday the 9" and
 * "the 16, not the 9" give "We switch on Monday the 16". Only for one number written once in
 * digits, and only when the weekday the decision names is the one the correcting line names:
 * otherwise the sentence needs writing again, and null.
 */
export function withCorrection(
  text: string,
  correction: Correction,
  transcript: Transcript,
): string | null {
  const [old, ...moreOld] = correction.old;
  const [fresh, ...moreFresh] = correction.fresh;
  if (old === undefined || fresh === undefined || moreOld.length + moreFresh.length > 0)
    return null;
  if (isWeekday(old) || isWeekday(fresh)) return null;
  const at = transcript.position.get(correction.ref);
  const days = weekdaysIn(transcript.lines[at ?? -1]?.text ?? "");
  if (weekdaysIn(text).some((day) => !days.includes(day))) return null;
  const written = [...text.matchAll(/(?<![\p{N}.,])\p{N}+(?![.,]?\p{N})/gu)].filter(
    ([digits]) => digits === old,
  );
  if (written.length !== 1) return null;
  const from = written[0]!.index;
  return text.slice(0, from) + fresh + text.slice(from + old.length);
}

/**
 * Words that move what was settled: "let's push it to the fifteenth", "przesuwamy start na
 * piętnastego".
 */
const CHANGES =
  /(?<![\p{L}'’])(?:mov(?:e|es|ed|ing)|push(?:es|ed|ing)?|shift(?:s|ed|ing)?|postpon\p{L}+|delay(?:s|ed|ing)?|bring(?:ing)? (?:it|that|this) forward|chang(?:e|es|ed|ing)|switch(?:es|ed|ing)?|przesuwa\p{L}+|przesu[nń]\p{L}*|przenosi\p{L}+|przenie\p{L}+|przekłada\p{L}+|przełoż\p{L}+|zmienia\p{L}+|zmieni\p{L}+)(?!\p{L})/iu;
const REVISION_CONTEXT_LINES = 2;
const REVISED_SUBJECT_STEMS = 2;

const isTens = (day: number | null | undefined) => day != null && day >= 20 && day % 10 === 0;

/**
 * The days of the month and the weekdays a text gives as dates, as a correction holds them: the
 * dates and deadlines it words, and any ordinal past "second", "the fourteenth".
 */
function datesStated(text: string, transcript: Transcript): string[] {
  const { numberWords } = transcript;
  const worded = deadlinesIn(text, transcript)
    .concat(bareDates(text, transcript).map(({ start, end }) => text.slice(start, end)))
    .flatMap((phrase) => {
      const stated = valuesIn(phrase, numberWords).filter(
        (value) => isWeekday(value) || Number(value) <= LAST_DAY,
      );
      if (stated.some((value) => !isWeekday(value))) return stated;
      const spelled = words(phrase)
        .map((word) => dayOf(word, numberWords))
        .filter((day) => day !== null && day <= LAST_SPELLED_DAY);
      return spelled.map(String).concat(stated);
    });
  const days = [...text.matchAll(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)]
    .map(([word]) => fold(word))
    .map((word) => (/^\d+$/.test(word) ? null : dayOf(word, numberWords)));
  // "Dwudziestego pierwszego" is one day in two words.
  const ordinals = days.flatMap((day, at) => {
    if (day === null || (isTens(days[at - 1]) && day < 10)) return [];
    const unit = days[at + 1];
    const whole = isTens(day) && unit != null && unit < 10 ? day + unit : day;
    return whole > LAST_SPELLED_DAY ? [String(whole)] : [];
  });
  return [...new Set([...worded, ...ordinals])];
}

/**
 * Where a later line moves the date of a decision without naming the old one: "Then we push the
 * opening to the fifteenth." `correctionsIn` reads "the fifteenth, not the first"; here the
 * sentence carries a word of `CHANGES`, gives another date and names the decision's subject, and
 * the lines around it are about the decision. The check is against what was said, so it holds when
 * no item was read from that line. A recap says the decision's own date, and a question moves
 * nothing.
 */
export function revisedAt(item: Found, transcript: Transcript): Correction | null {
  const stated = datesStated(item.text, transcript);
  const subject = supportStems(undated(item.text, transcript));
  const need = Math.min(subject.size, REVISED_SUBJECT_STEMS);
  if (stated.length === 0 || need === 0) return null;
  const from = Math.max(...item.evidence.map((ref) => transcript.position.get(ref) ?? -1)) + 1;
  let found: Correction | null = null;
  for (let at = from; at < transcript.lines.length; at++) {
    const line = transcript.lines[at]!;
    const led = saidIn(transcript.lines.slice(Math.max(0, at - REVISION_CONTEXT_LINES), at + 1));
    if (sharedStems(subject, undated(led, transcript)) < need) continue;
    for (const sentence of sentences(line.text)) {
      const moves = CHANGES.exec(sentence);
      if (moves === null || /\?\s*$/.test(sentence)) continue;
      // "Keep the old price until March, then move to fifteen": the date before the move is not
      // where it moves, and a value the decision already holds moves nothing.
      const said = datesStated(sentence.slice(moves.index), transcript);
      if (said.some((value) => stated.includes(value))) continue;
      if (statesValue(item.text, said, transcript)) continue;
      if (sharedStems(subject, undated(sentence, transcript)) === 0) continue;
      // As in `correctionsIn`: a date moves by its number, by its weekday when no number is said.
      const byDay = said.every(isWeekday);
      const sameKind = (value: string) => isWeekday(value) === byDay;
      const old = stated.filter(sameKind);
      const fresh = said.filter(sameKind);
      if (old.length > 0 && fresh.length > 0) found = { ref: line.ref, old, fresh };
    }
  }
  return found;
}

/** "Actually, let me do it", "zostaw to mnie": the speaker takes a job that is someone else's. */
const TAKES_FROM =
  /(?<![\p{L}'’])(?:let me (?:do|handle|sort|get|take) (?:it|that|this|them|those)|i['’]?ll (?:do|handle|take|sort) (?:it|that|this|them|those)(?: instead| myself)?|leave (?:it|that|this|them) (?:to|with) me|zostaw (?:to |\p{L}+ )?mnie|ja to (?:zrobię|załatwię|ogarnę|wezmę)|to ja to (?:zrobię|załatwię|ogarnę|wezmę))(?!\p{L})/iu;
/** "Would you be able to take over the stocktake?": the line gives the job to the person spoken to. */
const ASKS_YOU_TO_TAKE =
  /(?<![\p{L}'’])(?:(?:can|could|would|will) you|możesz|mógłbyś|mogłabyś|dasz radę)\s+(?:[\p{L}'’]+\s+){0,4}(?:take|cover|pick up|handle|wziąć|przejąć)(?!\p{L})/iu;
const asksToTake = (text: string) => ASKS_TO_TAKE.test(text) || ASKS_YOU_TO_TAKE.test(text);
/** The request names a hand-over: the work it speaks of was someone's already. */
const HANDS_ON = /(?<![\p{L}'’])(?:tak(?:e|ing) (?:\p{L}+ )?over|przej(?:ąć|miesz|mij))(?!\p{L})/iu;

/**
 * A later line in which someone else takes a task over from its owner, found in what was said, so
 * it holds when no task was read from that line. One of three: the line right after the task says
 * "let me do it"; the line agrees to a request to take the work, made by its owner or as a
 * hand-over ("Would you take over the stocktake?"); or the line says it takes over, names the work, and
 * the owner is part of the exchange. A line that asks someone to take the work takes nothing.
 * Returns the last such line and who has the task now.
 */
export function takenOverAt(
  task: { text: string; evidence: Evidence; owner: SpeakerId | null },
  transcript: Transcript,
): { ref: LineRef; owner: SpeakerId } | null {
  const work = supportStems(undated(task.text, transcript));
  const need = Math.min(work.size, STEPPED_INTO_STEMS);
  if (task.owner === null || need === 0) return null;
  const said = task.evidence.map((ref) => transcript.position.get(ref) ?? -1);
  const named = (lines: readonly { text: string }[]) =>
    sharedStems(work, undated(saidIn(lines), transcript));
  let found: { ref: LineRef; owner: SpeakerId } | null = null;
  for (let at = Math.max(...said) + 1; at < transcript.lines.length; at++) {
    const line = transcript.lines[at]!;
    if (line.speaker === null || line.speaker === task.owner || asksToTake(line.text)) continue;
    const asked = transcript.lines[at - 1];
    const before = transcript.lines.slice(Math.max(0, at - HAND_OVER_BEFORE), at);
    const ownerNear = [...before, ...transcript.lines.slice(at + 1, at + 1 + HAND_OVER_AFTER)].some(
      ({ speaker }) => speaker === task.owner,
    );
    const afterTask =
      said.includes(at - 1) && (TAKES_FROM.test(line.text) || TAKES_OVER.test(line.text));
    // "Can you take the stand?" gives out new work as often as someone's own: a request from
    // anyone but the owner has to name the hand-over, and then one word of the work is enough.
    const answers =
      asked !== undefined &&
      asked.speaker !== line.speaker &&
      asksToTake(asked.text) &&
      (AGREES.test(line.text) || takesTask(line.text)) &&
      (HANDS_ON.test(asked.text)
        ? named([asked, line]) > 0
        : asked.speaker === task.owner && named([asked, line]) >= need);
    const says = TAKES_OVER.test(line.text) && ownerNear && named([line]) >= need;
    if (afterTask || answers || says) found = { ref: line.ref, owner: line.speaker };
  }
  return found;
}

/** Whether an item already states the value a correction moved to. */
export const statesCorrected = (item: Found, correction: Correction, transcript: Transcript) =>
  statesValue(item.text, correction.fresh, transcript) &&
  aboutCorrection(item, correction, transcript);

// "One" and "first" are as often a pronoun or an order of speaking as a count, and "second" a unit.
const isCount = ({ total, spelled }: Quantity) => !spelled || total > 2;

/** "Dobra.", "Okay,", "No to": the word with which a speaker closes a matter before ruling on it. */
const CLOSES =
  /^\P{L}*(?:(?:tak|yeah|yes|yep)[\s,]+)*(?:dobra|dobrze|okej|ok|okay|right|all right|alright|agreed|fine|zgoda|w porządku|no to|decyzja)(?!\p{L})[\s,.]*/iu;
const WE_DO = /(?<![\p{L}'’])(?:we|let['’]?s)(?![\p{L}'’])|\p{L}{3,}my(?!\p{L})/iu;
const RULING_MIN_WORDS = 5;

/**
 * The lines where one speaker closes a matter and says how it will be: "Okay. Stocktake on Monday
 * the twenty-eighth, the warehouse is shut that day.", "Dobra, bierzemy. Do 200 palet po starej
 * cenie." Nobody answers such a ruling, so no agreement marks it, and Gemma, reading a long part
 * for four lists at once, leaves most of them out. A ruling follows the closing word in the same
 * line, is no question, and says what "we" do or a date or an amount.
 */
export function rulingsIn(transcript: Transcript): LineRef[] {
  return transcript.lines
    .filter(({ text, startMs }) => {
      if (startMs >= transcript.recapFromMs) return false;
      const said = sentences(text);
      const at = said.findIndex((sentence) => CLOSES.test(sentence));
      if (at < 0) return false;
      const ruling = [said[at]!.replace(CLOSES, ""), ...said.slice(at + 1)].join(" ");
      return (
        !ruling.includes("?") &&
        words(ruling).length >= RULING_MIN_WORDS &&
        !takesTask(ruling) &&
        (WE_DO.test(ruling) ||
          saysWhen(ruling) ||
          quantities(ruling, transcript.numberWords).some(isCount))
      );
    })
    .map(({ ref }) => ref);
}

/** "Pricing done.", "OK, that's settled.", "To mamy z głowy.": a sentence that closes a matter and says nothing of it. */
const WRAPS_UP =
  /^\P{L}*(?:[\p{L}\p{N}'’-]+[,;:]?\s+){0,3}(?:done|settled|sorted|closed|załatwione|zamknięte|ustalone|z głowy)\P{L}*$/iu;
/**
 * "Not today.", "Let's decide that later.", "Park it.", "Wrócimy do tego.": the decision itself is
 * put off. A bare "later" is not: "we'll send it later" puts off a delivery.
 */
const PUT_OFF =
  /(?<![\p{L}'’])(?:not today|(?:decide|settle|come back to|get back to|return to|revisit)\s(?:[^.?!]*\s)?later|park (?:it|this|that)|nie (?:dzisiaj|dziś)|wrócimy do (?:tego|tej|niego|niej)|(?:zdecydujemy|rozstrzygniemy|ustalimy)\s(?:[^.?!]*\s)?później|zostaw(?:iamy|my) (?:to|go|ją|je|otwart\p{L}+))(?!\p{L})/iu;
/** "It was proposed that…": Gemma tells a decision as the proposal it was when first said. */
const TOLD_AS_PROPOSAL = /^\P{L}*(?:(?:it was |was )?proposed|(?:za)?proponowano)(?!\p{L})/iu;

/**
 * A decision told as a proposal, or as what holds until the meeting comes back to it, is the last
 * word only when nothing later is decided on its subject. `dropChanged` settles that.
 */
const standsForNow = (text: string) => TOLD_AS_PROPOSAL.test(text) || PUT_OFF.test(text);

const RULING_TEXT_MIN_WORDS = 3;
/** A ruling this close to a line that puts the matter off settles nothing. */
const PUT_OFF_LINES = 2;

/**
 * Whether a decision the rulings read found is one: it says more than that a matter is closed, and
 * nobody around its line leaves the matter for later.
 */
export function rulingHolds({ text, evidence }: Found, transcript: Transcript): boolean {
  const stated = sentences(text).filter((sentence) => !WRAPS_UP.test(sentence));
  if (words(stated.join(" ")).length < RULING_TEXT_MIN_WORDS) return false;
  const at = transcript.position.get(evidence[0])!;
  return !transcript.lines
    .slice(Math.max(0, at - PUT_OFF_LINES), at + PUT_OFF_LINES + 1)
    .some((line) => PUT_OFF.test(line.text) || LEFT_OPEN.test(line.text));
}

/**
 * Whether every amount and date in `text` was said in `said`. A spelled number equals its digits,
 * so "siódmego" backs "7".
 */
export function numbersHold(text: string, said: string, transcript: Transcript): boolean {
  const values = saidValues(said, transcript.numberWords);
  const days = calendarNames(said);
  const stated = transcript.labels.reduce((rest, label) => rest.replaceAll(label, " "), text);
  return (
    quantities(stated, transcript.numberWords)
      .filter(isCount)
      .every(({ total, singles }) => values.has(total) || singles.every((n) => values.has(n))) &&
    [...calendarNames(text)].every((name) => days.has(name))
  );
}

const DEADLINE_OPENERS =
  /(?<!\p{L})(?=((?:by|before|until|till|no later than|on|this|next|today|tonight|tomorrow|within|(?:the )?week of|do|przed|przez|najpóźniej|nie później niż|w tym|w przyszłym|w ciągu|pojutrze|(?:pod|na) koniec|za(?= (?:\p{L}+ )?(?:tydzie|tygod|dni|dzie|miesi))|(?:\d{1,2}|\p{L}+)(?= o['’]?clock)|(?:we?|na)(?= (?:(?:ten|przyszł\p{L}*|najbliższ\p{L}*) )?(?:poniedz|wtor|środ|czwart|piąt|sobot|niedziel|jutr))|dzisiaj|dziś|jutro)(?![\p{L}-])(?:[^.,;:?!\n]|(?<=\d)[:.](?=\d))*))/giu;
const TIME_WORD =
  /^(?:today|tonight|tomorrow|week|weekend|month|sprint|quarter|morning|afternoon|evening|night|noon|eod|dzis|dzisiaj|jutr|pojutrze|tydzien|tygodni|miesiac|kwartal|rano|poludni|wieczor|dni|clock|oclock|pm$|christmas|xmas|easter|holiday|swiet|swiat|wigili|wielkanoc|sylwest|\d{1,2}[ap]m$)/;
const RESTARTS = /^(?:by|before|until|till|on|do|przed|najpóźniej|w|we|na)$/i;
const DEADLINE_WORDS = 5;
/** "by, um, Tuesday" is "by Tuesday". */
const HESITATION = /,?\s*(?<![\p{L}'’])(?:um+|uh+|erm|hmm+|yy+|ee+)(?!\p{L})\s*,?/giu;
/** A date in a clause that sets a condition or gives a reason is not the deadline: "if we open on the 3rd". */
const CONDITION =
  /^\P{L}*(?:if|unless|assuming|once|when|because|since|jeśli|jeżeli|gdyby|jak|zanim|bo|kiedy)(?!\p{L})/iu;
const ORDINALS = new Set(
  (["en", "pl"] as const).flatMap((id) =>
    [...languageProfiles[id].numbers.ordinals.keys()].map(fold),
  ),
);
/** A day the speaker could mean only as a date: "dwudziestego siódmego" said alone. */
const DATE_ONLY_FROM = 10;

const namesTime = (text: string, transcript: Transcript) =>
  words(text).some((word) => TIME_WORD.test(fold(word))) ||
  calendarNames(text).size > 0 ||
  quantities(text, transcript.numberWords).some(isCount);

type Phrase = { start: number; end: number; bare: boolean };

/** A day of the month said in digits or as an ordinal: "9", "9th", "ninth", "twenty-second", "dwunastego". */
function dayOf(word: string, numberWords: ReadonlyMap<string, number>): number | null {
  const parts = word.split("-");
  const value = /^\d{1,2}(?:st|nd|rd|th)?$/.test(word)
    ? Number.parseInt(word, 10)
    : ORDINALS.has(parts.at(-1)!)
      ? parts.reduce((sum, part) => sum + (numberWords.get(part) ?? Number.NaN), 0)
      : Number.NaN;
  return value >= 1 && value <= 31 ? value : null;
}

/**
 * Dates said without a word that opens a deadline: "start dwudziestego siódmego", "Monday the
 * fourteenth", "piątego, szóstego maja". A day needs a month or a weekday next to it, except a
 * Polish day in the genitive past the ninth, which can only be a date.
 */
function bareDates(text: string, transcript: Transcript): Phrase[] {
  type Said = {
    start: number;
    end: number;
    name: "month" | "weekday" | "day" | null;
    dateOnly: boolean;
  };
  const found: Phrase[] = [];
  let run: Said[] = [];
  // "I'll post it Friday so it is there Monday" names the day it is due. "The Monday call" and
  // "Friday's print run" name something else, so a weekday alone counts only where its clause ends.
  const closesClause = ({ start, end }: Said) =>
    /^(?:\s*(?:[,.;!?]|so(?!\p{L})|$))/u.test(text.slice(end)) &&
    !/(?<!\p{L})(?:the|a|an|every|each|last|that|this|next|on|by)\s+$/iu.test(text.slice(0, start));
  const close = () => {
    const said = run.slice(
      run.findIndex(({ name }) => name !== null),
      run.findLastIndex(({ name }) => name !== null) + 1,
    );
    const has = (name: Said["name"]) => said.some((word) => word.name === name);
    if (said.some(({ dateOnly }) => dateOnly) || (has("day") && (has("month") || has("weekday")))) {
      found.push({ start: said[0]!.start, end: said.at(-1)!.end, bare: true });
    } else if (said.length === 1 && has("weekday") && closesClause(said[0]!)) {
      found.push({ start: said[0]!.start, end: said[0]!.end, bare: true });
    }
    run = [];
  };
  let spelled = 0;
  let previous = 0;
  for (const { 0: token, index: start } of text.matchAll(
    /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu,
  )) {
    const between = text.slice(previous, start);
    if (/[^ ,]/u.test(between)) close();
    if (/,/.test(between)) spelled = 0;
    previous = start + token.length;
    const word = fold(token);
    const at = CALENDAR.findIndex((pattern) => pattern.test(word));
    const day = dayOf(word, transcript.numberWords);
    const genitive = transcript.language === "pl" && day !== null && word.endsWith("ego");
    // "20 siódmego" from a recogniser is the 27th too.
    spelled = genitive ? spelled + day : /^\d+$/.test(word) ? (day ?? 0) : 0;
    const name = at >= FIRST_MONTH ? "month" : at >= 0 ? "weekday" : day !== null ? "day" : null;
    if (name !== null || (run.length > 0 && /^(?:the|of)$/.test(word))) {
      run.push({ start, end: previous, name, dateOnly: genitive && spelled >= DATE_ONLY_FROM });
    } else close();
  }
  close();
  return found;
}

const LAST_DAY = 31;
const YEAR = /^(?:19|20)\d\d$/;
const UNIT_SIGN = /[%$€£]/;
/** "Within 3 days", "za 2 godziny": the number counts time. */
const SPAN_UNIT = /^(?:days?|hours?|minutes?|godzin|minut|dzien)/;

/**
 * Which words of a clause are part of an amount: "do 20%", "by 15 dollars", "do 200 kartonów", "do
 * 12 tysięcy". A number that counts something is not a day, and neither is one past the last day
 * of a month, unless it is a year. An ordinal is a day: "by the twenty second".
 */
function amountsIn(said: readonly string[], transcript: Transcript): boolean[] {
  const counts = (word: string) =>
    calendarNames(word).size === 0 &&
    !TIME_WORD.test(fold(word)) &&
    quantities(word, transcript.numberWords).length > 0;
  const amounts = said.map(() => false);
  for (let from = 0; from < said.length; from++) {
    if (!counts(said[from]!)) continue;
    let to = from;
    while (to + 1 < said.length && counts(said[to + 1]!)) to++;
    const run = said.slice(from, to + 1);
    const next = said[to + 1];
    const total = Math.max(
      ...quantities(run.join(" "), transcript.numberWords).map((count) => count.total),
    );
    const amount =
      !run.some((word) => ORDINALS.has(fold(word).split("-").at(-1)!)) &&
      (run.some((word) => UNIT_SIGN.test(word)) ||
        (total > LAST_DAY && !run.some((word) => YEAR.test(word))) ||
        (next !== undefined &&
          contentWords(next).size > 0 &&
          !namesTime(next, transcript) &&
          !SPAN_UNIT.test(fold(next))));
    for (let at = from; at <= to; at++) amounts[at] = amount;
    from = to;
  }
  return amounts;
}

/**
 * The deadlines said in a text, as said: "Do siódmego maja", "by Monday night", "Tuesday, May 6". A
 * date said without "by", "on" or "do" before it is `bare`.
 */
function deadlinePhrases(
  spoken: string,
  transcript: Transcript,
): { text: string; bare: boolean }[] {
  const text = spoken.replace(HESITATION, " ").replace(/[^\S\n]+/g, " ");
  // "by the end of next week" counts "the end of" as one word, and the text keeps its length.
  const counted = text.replace(
    /(?<!\p{L})(by|before|until|till) the end of(?!\p{L})/giu,
    "$1 the-end-of",
  );
  const names = (word = "") => word !== "" && namesTime(word, transcript);
  // "I'll do the poster by Monday": the Polish "do" opens nothing here, and "by" still must.
  let read = 0;
  const opened = [...counted.matchAll(DEADLINE_OPENERS)].flatMap(({ 1: clause = "", index }) => {
    const all = clause.trim().split(/\s+/);
    const said = all.slice(0, DEADLINE_WORDS);
    const amounts = amountsIn(all, transcript);
    const isTime = (word = "") => names(word) && !amounts[all.indexOf(word)];
    const first = said.findIndex(isTime);
    if (first < 0 || index < read) return [];
    // "before the May print run" names an event, and cut at the month it names nothing.
    if (/^the$/i.test(said[first - 1] ?? "") && isMonth(said[first]!) && !isTime(said[first + 1]))
      return [];
    if (
      /^do$/i.test(said[0] ?? "") &&
      (transcript.language !== "pl" || !said.slice(1, 3).some((word) => isTime(word)))
    )
      return [];
    // "by Monday the third", "do wtorku przyszłego tygodnia"; not "do wtorku na jakieś osiem".
    let end = first;
    const next = (at: number) =>
      [at + 1, at + 2, at + 3].find(
        (to) =>
          isTime(said[to]) &&
          said.slice(at + 1, to).every((word, gap) => gap === 0 || /^(?:the|of)$/i.test(word)),
      );
    for (let to = next(end); to !== undefined; to = next(end)) end = to;
    // "do Kanału5 do wtorku": the deadline starts at the last "do" before any time.
    const from = Math.max(
      0,
      said.findLastIndex((word, at) => at < first && RESTARTS.test(word)),
    );
    const start = index + said.slice(0, from).reduce((sum, word) => sum + word.length + 1, 0);
    read = index + said.slice(0, end + 1).join(" ").length;
    return [{ start, end: read, bare: false }];
  });
  // "do wtorku, siódmego": a date said on goes with the deadline it follows.
  const dates = bareDates(text, transcript).filter(({ start, end }) => {
    const within = opened.find((phrase) => start < phrase.end && end > phrase.start);
    if (within) within.end = Math.max(within.end, end);
    return !within;
  });
  const phrases = [...opened, ...dates].toSorted((a, b) => a.start - b.start);
  // "Do siódmego, do wtorku" is one deadline said twice, "jutro albo we wtorek" one choice, "przed
  // targami w maju, czyli do końca kwietnia" one deadline said again.
  const joined: Phrase[] = [];
  for (const phrase of phrases) {
    const last = joined.at(-1);
    if (
      last &&
      /^[ ,]*(?:(?:or|and|albo|lub|i|czy|czyli|that is|i\.e\.) )?$/iu.test(
        text.slice(last.end, phrase.start),
      )
    ) {
      last.end = phrase.end;
      last.bare &&= phrase.bare;
    } else joined.push({ ...phrase });
  }
  return joined.flatMap(({ start, end, bare }) => {
    const clause = text
      .slice(0, start)
      .split(/[,.;:?!\n]/)
      .at(-1)!;
    return CONDITION.test(clause) ? [] : [{ text: text.slice(start, end), bare }];
  });
}

export const deadlinesIn = (said: string, transcript: Transcript) =>
  deadlinePhrases(said, transcript).map(({ text }) => text);

/** What is said without when: two jobs due the same month share nothing but its name. */
const undated = (said: string, transcript: Transcript) =>
  deadlinePhrases(said, transcript).reduce((rest, { text }) => rest.replace(text, " "), said);

/** "piątku" and "piątek" are one day. */
const DUE_STEM = 4;
const dueStem = (word: string) => word.slice(0, DUE_STEM);

const digitsOf = (text: string, { numberWords }: Transcript): string[] =>
  inDigits(text, numberWords).match(/\d+/g) ?? [];

/** The lines say the model's due: each word of it that names a time, and each of its numbers. */
function saysDue(stated: string, said: string, transcript: Transcript) {
  const spoken = new Set(words(said).map(dueStem));
  return (
    namesTime(stated, transcript) &&
    numbersHold(stated, said, transcript) &&
    digitsOf(stated, transcript).every((number) => digitsOf(said, transcript).includes(number)) &&
    words(stated)
      .filter((word) => !/^\d/.test(word) && namesTime(word, transcript))
      .every((word) => spoken.has(dueStem(word)))
  );
}

/**
 * The deadline that replaces a due the lines never say: the nearest one. "April" for "kwietnia"
 * is said, in other words, so only a deadline that names the same day may stand in for it.
 */
function standIn(stated: string, spoken: string, nearestFirst: readonly string[]) {
  const names = [...calendarNames(stated)];
  const said = calendarNames(spoken);
  return names.length > 0 && names.every((name) => said.has(name))
    ? nearestFirst.find((due) => names.every((name) => calendarNames(due).has(name)))
    : nearestFirst[0];
}

/**
 * The model's due when the task or its lines say it, else the first deadline the lines say: a due
 * it reworded or translated ("all of next week" for "przez cały przyszły tydzień") becomes the one
 * said.
 */
function dueAsSaid(
  { text, due }: { text: string; due: string },
  lines: readonly { text: string }[],
  transcript: Transcript,
) {
  const spoken = `${saidIn(lines)}\n${text}`;
  if (saysDue(due, spoken, transcript)) return due;
  const said = standIn(
    due,
    spoken,
    lines.flatMap((line) => deadlinesIn(line.text, transcript)),
  );
  if (said) return inDigits(said, transcript.numberWords);
  // "not specified" is no deadline.
  return namesTime(due, transcript) ? due : null;
}

/** "To jest pięć minut", "it's an hour": how long the work takes, and no time it is due by. */
const TAKES_TIME =
  /^(?:(?:w|przez|na|for|about|around|jakieś)\s+)?[\p{L}\p{N}]+\s+(?:minut|godzin|minute|hour)\p{L}*$/iu;
/** "Dodam to do sprintu": the work goes into the sprint, and no day is named. */
const GOES_INTO = /^do\s+(?:sprint|kwarta[lł])\p{L}*$/iu;

/**
 * A task's deadline in the words it was said. A date a later line moves the task to comes first.
 * Then the model's due, when the task or its lines say it in the meeting's language. Code fills a
 * missing due and replaces one the lines never say: with the deadline nearest the promise, else one
 * said in the request it answers ("She is only free the week of the 5th. Can you take the visit?").
 * Deadlines from different sentences are never joined.
 */
const namesDeadline = (due: string) => !GOES_INTO.test(due) && !TAKES_TIME.test(due.trim());

/** Gemma reads "set the discount to 20%" as due "20": a due whose number the lines say only as an amount. */
function isAmountSaid(due: string, said: string, transcript: Transcript): boolean {
  const numbers = digitsOf(due, transcript);
  if (numbers.length === 0 || calendarNames(due).size > 0) return false;
  const spoken = said.split(/\s+/).map((word) => word.replace(/[.,;:!?]+$/, ""));
  const amounts = amountsIn(spoken, transcript);
  const uses = spoken.flatMap((word, at) =>
    digitsOf(word, transcript).some((number) => numbers.includes(number)) ? [amounts[at]!] : [],
  );
  return uses.length > 0 && uses.every(Boolean);
}

export function dueOf(
  promise: Pick<Commitment, "dues" | "evidence" | "speaker">,
  stated: { text: string; due: string },
  said: string,
  transcript: Transcript,
): string | null {
  const commitment = { ...promise, dues: promise.dues.filter(namesDeadline) };
  const request = requestOf(commitment, transcript);
  const lines = [...cited(transcript, commitment.evidence), ...request];
  const task =
    namesDeadline(stated.due) && !isAmountSaid(stated.due, saidIn(lines), transcript)
      ? stated
      : { ...stated, due: "" };
  const spoken = `${saidIn(lines)}\n${task.text}`;
  const local = (dues: readonly string[]) => {
    const own = inMeetingLanguage(dues, lines, transcript);
    return own.length > 0 ? own : dues;
  };
  // A promise made in the meeting's other language keeps its deadline as said: the model
  // translates it into the task, and the task's own words then vouch for the translation.
  const translated =
    commitment.dues.length > 0 &&
    inMeetingLanguage(commitment.dues, lines, transcript).length === 0 &&
    !saysDue(task.due, saidIn(lines), transcript);
  // "Well before the first of May, probably next week": of two dates in a promise the model took
  // the guess, and code had read the one said as the deadline.
  const another =
    commitment.dues.length > 0 &&
    task.due !== "" &&
    !saysDue(task.due, commitment.dues.join("\n"), transcript) &&
    saysDue(task.due, saidIn(lines), transcript);
  const asStated = () =>
    !translated &&
    !another &&
    saysDue(task.due, spoken, transcript) &&
    inMeetingLanguage([task.due], lines, transcript).length > 0
      ? task.due
      : undefined;
  const read = () =>
    standIn(
      task.due,
      spoken,
      local(
        commitment.dues.length > 0
          ? commitment.dues
          : request.flatMap(({ text }) => deadlinesIn(text, transcript)),
      ),
    );
  const holds = () => namesTime(task.due, transcript) && numbersHold(task.due, said, transcript);
  const due =
    movedDues(commitment, transcript)?.[0] ?? asStated() ?? read() ?? (holds() ? task.due : "");
  return due ? inDigits(due, transcript.numberWords) : null;
}

/**
 * The dues said in the meeting's language: "do jutra" and "by tomorrow" said in one Polish meeting
 * are one deadline, and the summary keeps the one said in Polish.
 */
function inMeetingLanguage(
  dues: readonly string[],
  lines: readonly { text: string }[],
  transcript: Transcript,
) {
  const sentences = lines.flatMap(({ text }) => text.toLowerCase().split(/(?<=[.!?])\s+/));
  return dues.filter((due) => {
    const sentence = sentences.find((text) => text.includes(due.toLowerCase()));
    const language = sentence && detectLanguage(sentence);
    return !language || language === transcript.language;
  });
}

/** "do siódmego" is "do 7", "by the twenty-first" is "by the 21": a day reads faster in digits. */
function inDigits(text: string, numberWords: ReadonlyMap<string, number>): string {
  const isNumber = (word: string) =>
    word.split("-").every((part) => numberWords.has(fold(part).replace(/[^\p{L}]/gu, "")));
  const out: string[] = [];
  let run: string[] = [];
  const close = () => {
    const [number] = quantities(run.join(" "), numberWords);
    // "20 siódmego" from a recogniser is the 27th.
    const tens = /^(\d*0)$/.exec(out.at(-1) ?? "")?.[1];
    const total = number && tens && number.total < 10 ? Number(tens) + number.total : number?.total;
    if (tens && total !== number?.total) out.pop();
    const whole = number && (isCount(number) || tens);
    out.push(...(whole ? [`${total}${/[,;]$/.exec(run.at(-1)!)?.[0] ?? ""}`] : run));
    run = [];
  };
  for (const word of text.split(/\s+/)) {
    if (isNumber(word)) {
      run.push(word);
      // "dwudziestego, trzeciego maja" is two days, not the 23rd.
      if (/[,;]$/.test(word)) close();
    } else {
      close();
      out.push(word);
    }
  }
  close();
  return out.join(" ");
}

const supportStems = (text: string) =>
  new Set([...contentWords(text, SUPPORT_STEM)].filter((stem) => stem.length >= SUPPORT_STEM));

const sharedStems = (stems: ReadonlySet<string>, said: string) => {
  const spoken = supportStems(said);
  return [...stems].filter((stem) => spoken.has(stem)).length;
};

/** An item the cited lines do not talk about was made up or cites the wrong place. */
export function wordsHold(text: string, said: string): boolean {
  const stems = supportStems(text);
  const need = stems.size < SUPPORTED_BY_ONE ? 1 : Math.max(2, Math.ceil(stems.size / 3));
  return sharedStems(stems, said) >= Math.min(stems.size, need);
}

/**
 * Gemma cites the line that opens a topic for what was settled twenty lines on. The amounts and
 * dates of an item place it: the one line that says them all and talks about the item, and of
 * several the one that shares the most words with it, then the nearest.
 */
function sayingNumbers(text: string, near: LineRef, transcript: Transcript): LineRef | null {
  const counts =
    quantities(text, transcript.numberWords).some(isCount) || calendarNames(text).size > 0;
  if (!counts) return null;
  const stems = supportStems(text);
  const from = transcript.position.get(near) ?? 0;
  const saying = transcript.lines
    .map((line, at) => ({ line, shared: sharedStems(stems, line.text), far: Math.abs(at - from) }))
    .filter(({ line }) => numbersHold(text, line.text, transcript) && wordsHold(text, line.text))
    .toSorted((a, b) => b.shared - a.shared || a.far - b.far);
  return saying[0]?.line.ref ?? null;
}

const PRONOUN_OBJECTS = new Set("się cię tę ję".split(" "));
// Thinking, and saying one more thing in the meeting itself.
const NOT_A_COMMITMENT = new Set(
  "pomyślę zobaczę zgodzę potrzebuję szacuję zwariuję dorzucę dodam powiem dopowiem wtrącę".split(
    " ",
  ),
);
const COMMITMENT_VERBS =
  "zrobię wyślę napiszę zadzwonię przygotuję ustawię zbiorę wezmę załatwię ogarnę sprawdzę zajmę " +
  "podeślę prześlę umówię ustalę zamówię kupię zapytam dopytam odezwę potwierdzę zorganizuję " +
  "spiszę przejrzę poprawię dokończę wdrożę wrzucę postawię zarezerwuję policzę pogadam " +
  "porozmawiam dopiszę złożę zgłoszę skonfiguruję zaplanuję zamknę przekażę skontaktuję zaktualizuję naprawię uzupełnię dostarczę rozpiszę " +
  "wystawię opublikuję przetestuję dogadam biorę";
/**
 * A Polish verb that says "I will" has a prefix: "napiszę" is a promise, "piszę" and "liczę" are
 * not. One-letter prefixes are left to the verb list: "widzę" and "zostaję" promise nothing.
 */
const PERFECTIVE = /^(?:do|na|od|po|prze|przy|roz|wy|za)\p{L}{3,}ę$/u;
const JA_REACH = 4;
const NOT_TAKING = new Set(["bym", "nie", "już", "tylko"]);

/** "Ja to wydrukuję": the verb comes right after "ja". "Ja bym wydrukowała" and "ja nie wydrukuję" take nothing. */
function jaTakes(text: string): boolean {
  return text.split(/[.?!,]+/).some((clause) => {
    const said: string[] = clause.toLocaleLowerCase().match(/\p{L}+/gu) ?? [];
    const at = said.indexOf("ja");
    if (at < 0) return false;
    const next = said.slice(at + 1, at + 1 + JA_REACH);
    const verb = next.findIndex((word) => word.endsWith("ę") && !PRONOUN_OBJECTS.has(word));
    return (
      verb >= 0 &&
      PERFECTIVE.test(next[verb]!) &&
      !NOT_A_COMMITMENT.has(next[verb]!) &&
      !next.slice(0, verb).some((word) => NOT_TAKING.has(word))
    );
  });
}

/**
 * "I'll send it", "To ja wydrukuję": the speaker takes a task. Polish drops the pronoun, so the
 * usual verbs of taking work on are read without one.
 */
const TASK_VERBS =
  "take|do|handle|own|get|send|write|draft|set|check|look|make|put|run|book|call|talk|reach|follow|" +
  "prepare|pull|finish|have|ship|fix|open|build|start|share|update|review|add|cover|schedule|ask|" +
  "bring|sort";
// "I'll be honest", "I'll know more by then", "I'll stop asking".
const NO_WORK_VERBS = "be|know|say|never|stop";
// "That's why I'll skip it" and "that's what I'll be told" explain; they promise nothing.
const EXPLAINS = "why|what";
const WORK_VERBS = [
  // "Let me think" and "I can see that" take nothing, so those two need a verb of work.
  new RegExp(
    `(?<!\\p{L})(?<!(?:${EXPLAINS}) )(?:(?:i['’]?ll|i will|i['’]?m going to|i am going to|i['’]?m gonna)(?! (?:${NO_WORK_VERBS})(?!\\p{L}))|(?:let me|i can) (?:${TASK_VERBS})|give me (?:till|until|a (?:day|week|couple|few))|i['’]?ve got (?:it|this|that)|leave (?:it|this|that) (?:with|to) me|(?:that|this|it)(?:['’]s| is) (?:on me|mine)|i take (?:it|this|that))(?!\\p{L})`,
    "iu",
  ),
  new RegExp(`(?<!\\p{L})(?:${COMMITMENT_VERBS.split(" ").join("|")})(?!\\p{L})`, "iu"),
];
const FIRST_PERSON = [...WORK_VERBS, /^(?:to\s+)?(?:ja|me|mine|i will|i can)\s*[.!]/iu];

/** "Can you send it?", "Ty rezerwujesz salę": the speaker gives a task to someone else. */
const SECOND_PERSON = [
  /(?<!\p{L})(?:(?:can|could|will|would) you(?! (?:hear|see)(?!\p{L}))(?!\s*[?.!])|you['’]ll|you will|you(?:['’]re| are) going to|i need you to|can i ask you to|you take|you own|you handle)(?!\p{L})/iu,
  /(?<!\p{L})(?:ty(?!\p{L})[^.?!]*?\p{L}+sz|możesz|mógłbyś|mogłabyś|dasz radę|weźmiesz|weź)(?!\p{L})/iu,
];

/** How the one who was asked takes the task: "Sure.", "Jasne, zrobię". Any other answer talks about it. */
const AGREES =
  /^\P{L}*(?:sure|yes|yep|yeah|yup|ok|okay|will do|on it|of course|no problem|absolutely|deal|done|jasne|tak|dobra|dobrze|okej|pewnie|spoko|zgoda|oczywiście|nie ma sprawy)(?!\p{L})/iu;

/**
 * The speaker takes a job away from the person who had it: "I'll ring him, not you", "take the
 * rota off your plate". What is named between "take" and "off" is the job.
 */
const TAKES_OVER =
  /(?<![\p{L}'’])(?:not you|instead of (?:you|him|her|them)|tak(?:e|es|ing) over|take (?:it|that|this) over|take (?<what>(?:[\p{L}\p{N}'’-]+ ){1,3}?)off (?:you|your|him|his|her|their)(?: (?:plate|hands|list))?|let me take|mine now|nie ty|zamiast (?:ciebie|niego|niej|was)|przejm(?:ę|uję)|zmieniam to)(?!\p{L})/iu;

const withoutTakingOver = (sentence: string) =>
  sentence.replace(TAKES_OVER, (...match) => {
    const { what } = match.at(-1) as { what?: string };
    return ` ${what ?? ""} `;
  });

/** The owner hands the job on by asking: "So can you take the school visit?" */
const ASKS_TO_TAKE =
  /(?<![\p{L}'’])(?:(?:can|could|would|will) you|możesz|mógłbyś|mogłabyś)\s+(?:please\s+)?(?:take|cover|pick up|handle|wziąć|przejąć)(?!\p{L})|(?<!\p{L})(?:weźmiesz|przejmiesz)(?!\p{L})/iu;

const HAND_OVER_BEFORE = 3;
const HAND_OVER_AFTER = 2;

/**
 * Whether a later task takes the work over from the owner of an earlier one. The words are in a
 * line the task cites ("I'll ring him, not you"), in the request it answers ("Would you take over
 * the rota?") or in the first owner's reply to it ("Right, you take the keys then"), and the first
 * owner speaks in the exchange around them.
 */
export function takesOver(
  later: { evidence: Evidence },
  earlier: { owner: SpeakerId | null },
  transcript: Transcript,
): boolean {
  return later.evidence.some((ref) => {
    const at = transcript.position.get(ref);
    if (at === undefined) return false;
    const asked = transcript.lines[at - 1];
    const answer = transcript.lines[at + 1];
    return (
      (asked?.speaker === earlier.owner && ASKS_TO_TAKE.test(asked.text)) ||
      (answer?.speaker === earlier.owner && says(SECOND_PERSON, answer.text)) ||
      [at, at - 1].some(
        (said) =>
          TAKES_OVER.test(transcript.lines[said]?.text ?? "") &&
          transcript.lines
            .slice(Math.max(0, said - HAND_OVER_BEFORE), said + HAND_OVER_AFTER + 1)
            .some(({ speaker }) => speaker === earlier.owner),
      )
    );
  });
}

/** "Then I go", "I'll take it": said of work that has an owner, the speaker steps in for them. */
const STEPS_IN =
  /(?<![\p{L}'’])(?:to ja(?= (?:\p{L}+ ){0,2}\p{L}{3,}ę(?!\p{L}))|ja (?:to )?wezmę|then i['’]?ll|i['’]?ll take (?:it|that|this))(?!\p{L})/iu;
const STEPPED_INTO_STEMS = 2;

/**
 * Whether a later task steps in for the owner of an earlier one without saying so: the first owner
 * has just spoken, and both the lines before and the sentence that steps in name the earlier task's
 * work in two words. "A visit with the surveyor on Tuesday, that is yours." "I'm at the board on
 * Tuesday." "Then I'll go with the surveyor on the visit."
 */
export function stepsInFor(
  later: { evidence: Evidence },
  earlier: { owner: SpeakerId | null; text: string },
  transcript: Transcript,
): boolean {
  const work = supportStems(undated(earlier.text, transcript));
  return later.evidence.some((ref) => {
    const at = transcript.position.get(ref);
    if (at === undefined) return false;
    const before = transcript.lines.slice(Math.max(0, at - HAND_OVER_BEFORE), at);
    return (
      before.some(({ speaker }) => speaker === earlier.owner) &&
      sharedStems(work, undated(saidIn(before), transcript)) >= STEPPED_INTO_STEMS &&
      sentences(transcript.lines[at]!.text).some(
        (sentence) =>
          STEPS_IN.test(sentence) &&
          sharedStems(work, undated(sentence, transcript)) >= STEPPED_INTO_STEMS,
      )
    );
  });
}

/**
 * What the speaker says they take: "the brochure" of "Let me take the brochure then." After "that's
 * mine now", which names nothing, it is what they go on to promise in the same line.
 */
export function takenOver(later: { evidence: Evidence }, transcript: Transcript): string {
  return later.evidence
    .flatMap((ref) => {
      const at = transcript.position.get(ref) ?? -1;
      const answer = transcript.lines[at + 1];
      const yields =
        answer !== undefined &&
        answer.speaker !== transcript.lines[at]?.speaker &&
        says(SECOND_PERSON, answer.text);
      return [transcript.lines[at], transcript.lines[at - 1], yields ? answer : undefined];
    })
    .flatMap((line) => {
      const sentences = line?.text.split(/(?<=[.?!])\s+/) ?? [];
      const took = sentences.findIndex(
        (sentence) =>
          TAKES_OVER.test(sentence) &&
          supportStems(sentence.replace(AGREES, " ").replace(TAKES_OVER, " ")).size === 0,
      );
      return sentences.flatMap((sentence, at) =>
        TAKES_OVER.test(sentence) || ASKS_TO_TAKE.test(sentence) || says(SECOND_PERSON, sentence)
          ? [sentence]
          : took >= 0 && at > took
            ? [undated(sentence, transcript)]
            : [],
      );
    })
    .map((sentence) => withoutTakingOver(sentence).replace(ASKS_TO_TAKE, " "))
    .join(" ");
}

const says = (patterns: readonly RegExp[], text: string) =>
  patterns.some((pattern) => pattern.test(text));

/** What a speaker quotes is someone else's promise. */
const QUOTED = /["“”„]/u;
const NEGATED =
  /(?<![\p{L}'’])(?:won['’]t|can['’]t|cannot|not going to|will not|nie\s+\p{L}+ę)(?!\p{L})/iu;
/**
 * Thinking aloud, setting a condition, speaking up in the meeting or telling what was said before:
 * "ja bym poczekała", "If they call, I'll answer", "Ja tylko dopytam", "I said I'll ask".
 */
const MUSING =
  /(?<![\p{L}'’])(?:ja bym|chyba|ja tylko|powiedział[ae]m|i said|i told|i['’]ll just (?:say|add|ask|mention)|let me ask (?:you|everyone)|(?:zapytam|spytam) (?:cię|was))(?!\p{L})|^\P{L}*(?:if|jak|jeśli|jeżeli|gdyby)\s/iu;
/** "I'll need the room sizes" asks for them; "I'll need to check" still takes work on. */
const NEEDS =
  /(?<![\p{L}'’])(?:i['’]?ll|i will|i['’]?m (?:going to|gonna)|i am going to)(?:,? i['’]?ll)* need(?! to(?!\p{L}))(?!\p{L})/iu;
/** What the speaker does these days is no promise: "at the moment I spend the mornings on orders". */
const HABIT =
  /(?<![\p{L}'’])(?:at the moment|currently|these days|w tej chwili|obecnie|na co dzień)(?!\p{L})/iu;
/** Running the call itself is no task: "I'll mute for a moment", "You can see my screen now", "Let me run through it", "I'll start with the numbers". */
const CALL_UPKEEP =
  /(?<![\p{L}'’])(?:(?:un)?mute|my screen|(?:let me|i['’]?ll|i will) (?:just |quickly )*(?:run through|recap|sum up|summari[sz]e)|(?:let me|i['’]?ll|i will) (?:start|begin) (?:with|from|off)|wycisz\p{L}*|(?:mój|swój) ekran|podsumuję|podsumujmy|zaczn(?:ę|ij|ijmy) od|zaczynam od)(?!\p{L})/iu;
const sentences = (text: string) => text.split(/(?<=[.?!])\s+/);
const CLAUSE = /[,;:]\s+/;
/** A capitalised word that does not open its clause. */
const NAME = /(?<=\S\s+)\p{Lu}[\p{L}\p{N}]+/gu;
/** A decision as it is said aloud. */
const DECIDES =
  /(?<![\p{L}'’])(?:let['’]?s go with|we(?:['’]ll| will) go with|we(?:['’]re| are) going with|decided|idziemy w|bierzemy|decyzja|zdecydowaliśmy)(?!\p{L})/iu;
const TURNED_DOWN =
  /(?<![\p{L}'’])(?:we(?:['’]re| are| will| do)? not|we (?:won['’]t|don['’]t|aren['’]t)|not going (?:with|for)|nie\s+\p{L}{3,}my)(?!\p{L})/iu;

/** An option weighed and let go: "Reprinting is not worth it.", "Let's not move the rota.", "Nie warto." */
const LET_GO =
  /(?<![\p{L}'’])(?:(?:is(?:n['’]t| not)|not) worth (?:it|the)|let['’]?s not|nie warto|odpuszczamy|odpuśćmy)(?!\p{L})/iu;

const REJECTS =
  /(?<![\p{L}'’])(?:rejected|turned down|ruled out|odrzucono|odrzucamy|odrzucili(?:śmy)?|odpada)(?!\p{L})/iu;
const ASIDE_WORDS = 3;
const GOES_ON = /\s(?:[Aa]nd|[Bb]ut|i|oraz|ale|tylko)\s|,\sa\s/u;

// "We do not renew with the old one and move to the new one" goes on to the choice.
const refuses = (clause: string) =>
  [TURNED_DOWN, LET_GO, REJECTS].some((refusal) => {
    const at = refusal.exec(clause)?.index;
    return at !== undefined && !GOES_ON.test(clause.slice(at));
  });

/**
 * "We do not give the thirty percent. We swap the six pallets for free." The first sentence says
 * what the meeting turned down, and a decision tells what will happen: it is left out, and a
 * decision that says nothing else is none. A sentence that goes on to the choice made ("we're not
 * printing, the leaflets go out by mail") stays whole, and so does one that follows the choice.
 */
function withoutTurnedDown(text: string): string {
  let chosen = false;
  return sentences(text)
    .filter((sentence) => {
      const clauses = sentence.split(CLAUSE);
      const turnsDown =
        clauses.some(refuses) &&
        clauses.every((clause) => refuses(clause) || words(clause).length <= ASIDE_WORDS);
      // "We move to the new host. We do not renew the old one." is what the choice brings.
      if (turnsDown && !chosen) return false;
      chosen = true;
      return true;
    })
    .join(" ");
}

/**
 * Gemma writes the option the meeting dropped as a decision, cited to the line that drops it
 * and worded with the choice made a few lines later. What the cited lines say on the subject
 * decides: when every such sentence turns something down, nothing there was chosen.
 */
function onlyTurnsDown(text: string, lines: readonly { text: string }[]): boolean {
  const stems = supportStems(text);
  // "We don't stay with the old printer, we move to the new one" also says what was chosen.
  const about = lines
    .flatMap((line) => sentences(line.text))
    .flatMap((sentence) => sentence.split(CLAUSE))
    .filter((clause) => sharedStems(stems, clause) > 0);
  return about.length > 0 && about.every((said) => TURNED_DOWN.test(said) || LET_GO.test(said));
}

/** "Przejdę", "przegadam", "zmienię": a verb that may say "I will", by its prefix and ending. */
const MAY_PROMISE = /^(?:do|na|od|po|pó|prze|przy|roz|wy|za|z|s|u)\p{L}{2,}(?:ę|am)$/u;
/** "Zrobiłam" is done, "zapisuję" is happening now, and "uważam" and "zgadzam się" give a view. */
const NO_PROMISE =
  /ł[ae]m$|[ua]ję$|^(?:uważam|zakładam|zgadzam|przyznam|przypominam|podejrzewam|przepraszam)$/u;
const OPENS_CLAUSE = new Set("dobra dobrze okej ok no to tak i a więc wiem jasne super".split(" "));

/** "Do poniedziałku wam odeślę": the day and who it is for may come before the verb. */
const BEFORE_PROMISE = new Set(
  "do w we na przed po przyszłego przyszłej przyszłym tego tej tym wam ci im mu jej go je ją".split(
    " ",
  ),
);

/** Whether a line names a day or a time of day. */
const saysWhen = (text: string) =>
  calendarNames(text).size > 0 || words(text).some((word) => TIME_WORD.test(word));

const mayPromise = (word: string | undefined) =>
  word !== undefined &&
  MAY_PROMISE.test(word) &&
  !NO_PROMISE.test(word) &&
  !NOT_A_COMMITMENT.has(word) &&
  !PRONOUN_OBJECTS.has(word);

const namesDay = (word: string) => calendarNames(word).size > 0 || TIME_WORD.test(fold(word));

/**
 * A Polish promise outside the verb list, in a line that says when: "Przejdę wszystkie kartki. Do
 * czwartku będę wiedział.", "To ja to jeszcze dziś zmienię", "ja do środy dociskam oba". The verb
 * opens its clause, comes right after the day ("Do poniedziałku wam odeślę") or follows "ja". Without a day, "zmienię" and "dociskam" are as often talk.
 */
function takesByDate(sentence: string): boolean {
  return sentence.split(/[.?!,]+/).some((clause) => {
    const said: string[] = clause.toLocaleLowerCase().match(/\p{L}+/gu) ?? [];
    const afterDay = said.findIndex(
      (word) => !OPENS_CLAUSE.has(word) && !BEFORE_PROMISE.has(word) && !namesDay(word),
    );
    const opening = said.slice(0, Math.max(afterDay, 0)).some(namesDay)
      ? afterDay
      : said.findIndex((word) => !OPENS_CLAUSE.has(word));
    const ja = said.indexOf("ja");
    const next = ja < 0 ? [] : said.slice(ja + 1, ja + 1 + JA_REACH);
    const verb = next.findIndex((word) => mayPromise(word));
    return (
      mayPromise(said[opening]) ||
      (verb >= 0 && !next.slice(0, verb).some((word) => NOT_TAKING.has(word)))
    );
  });
}

const OPENS_PROMISE =
  /(?<![\p{L}'’])(?=(?:i['’]?ll|i will|i['’]?m going to|i am going to)(?![\p{L}'’]))/giu;
/** "I don't think I'll make it", "not sure I'll get to it": the words before a promise that take it back. */
const TAKEN_BACK =
  /(?<![\p{L}'’])(?:don['’]t (?:think|know (?:if|whether))|doubt|not sure|unless|whether|if|said|told \p{L}+)(?: that)?\s*$/iu;
const UNBROKEN_WORDS = 15;

/**
 * A recogniser writes a turn with no full stops: "she won't love it but okay I'll get her to send
 * the contract and I'll get it signed". Read as one sentence, the "won't" would undo both promises,
 * so a long line without punctuation is read promise by promise.
 */
const promiseByPromise = (sentence: string): string[] => {
  if (/[,;]/.test(sentence) || words(sentence).length < UNBROKEN_WORDS) return [sentence];
  const parts = sentence.split(OPENS_PROMISE);
  return parts.filter((_, at) => at === 0 || !TAKEN_BACK.test(parts[at - 1]!));
};

/** The sentences of a line in which the speaker takes work on; one they negate, hedge, quote or ask with takes none. */
const taking = (text: string, patterns: readonly RegExp[], byDate = true) =>
  QUOTED.test(text)
    ? []
    : sentences(text).filter((sentence) =>
        promiseByPromise(sentence).some((part) => {
          const said = asSaid(part);
          return (
            (says(patterns, said) ||
              jaTakes(said) ||
              (byDate && patterns === FIRST_PERSON && saysWhen(text) && takesByDate(said))) &&
            !NEGATED.test(said) &&
            !MUSING.test(said) &&
            !NEEDS.test(said) &&
            !HABIT.test(said) &&
            !CALL_UPKEEP.test(said)
          );
        }),
      );

/**
 * How the speaker runs their own turn or the call: "I'll keep the summary short", "let me, uh, I'll
 * share".
 */
const RUNS_TURN =
  /(?<![\p{L}'’])(?:keep (?:it|this|that|the \p{L}+) (?:short|brief)|share\P{L}*$|udostępni\p{L}*\P{L}*$)/iu;

const TAKES = /(?<![\p{L}'’])(?:take|wezmę|biorę)\s+([\p{L}\p{N}-]+)[\s,]+(.*)$/iu;
const ON_THE_DAY = /^(?:the (?:day|moment|minute)|as soon as|dopiero)(?!\p{L})/iu;

/**
 * "I'll take forty the day they sign": the figure the speaker would settle for, on a condition.
 * It answers someone's number and is no work.
 */
function settlesOnFigure(sentence: string, { numberWords }: Transcript): boolean {
  const [, figure = "", rest = ""] = asSaid(sentence).match(TAKES) ?? [];
  return (
    quantities(figure, numberWords).length > 0 && (ON_THE_DAY.test(rest) || CONDITION.test(rest))
  );
}

/**
 * "I'll just remind you that the caretaker locks up at nine", "Napiszę: dziękujemy za cierpliwość",
 * "Chwila, niech policzę", "I've got it here": the speaker does it in the room as they speak, or
 * words what a letter will say. Told to someone outside ("I'll tell them that we slip a week") it
 * is work.
 */
const SAYS_NOW =
  /(?<![\p{L}'’])(?:(?:remind|tell) (?:you|everyone|us)(?: all)?|add|note|point out) that(?!\p{L})|(?<!\p{L})(?:przypomnę|powiem|dodam|zaznaczę|podkreślę|wspomnę)(?: (?:wam|ci|tylko|jeszcze|od razu))*,? że(?!\p{L})|(?<![\p{L}'’])(?:napiszę|write|put|say):|(?<!\p{L})niech (?:\p{L}+ )?\p{L}+ę(?!\p{L})|(?<![\p{L}'’])(?:let me (?:just )?(?:think|see|count|work (?:it|that|this) out)|i['’]?ve got (?:it|this|that|them) (?:here|right here|in front of me)|mam (?:to|je|go) (?:tutaj|tu))(?!\p{L})/iu;

/** "Maybe I'll ring them", "I can send it if you want": the speaker may do it, and takes nothing on. */
const OFFERS_IF =
  /(?<![\p{L}'’])(?:maybe|perhaps|probably|i might|i guess|if you (?:want|like|need)(?: me to)?|if that helps|(?:jak|jeśli|jeżeli) (?:chcesz|chcecie|trzeba)|w razie czego)(?!\p{L})/iu;

/**
 * A promise the line seemed to make that says no work once the hesitations are gone ("I'll, erm,
 * know more after that"), that runs the speaker's turn, that only settles on a figure, that the
 * speaker keeps there and then, or that says again what the speaker promised before ("Wyślę dziś,
 * mówiłam"). Gemma words a task for every such line.
 */
function promisesNothing(commitment: Commitment, transcript: Transcript): boolean {
  const own = cited(transcript, commitment.evidence).filter(
    ({ speaker }) => speaker === commitment.speaker,
  );
  const took = own.flatMap(({ text }) => taking(text, FIRST_PERSON));
  const works = own
    .flatMap(({ text }) => taking(text.replace(HESITATION, " "), FIRST_PERSON))
    .filter((sentence) => !RUNS_TURN.test(asSaid(sentence.replace(HESITATION, " "))))
    .filter((sentence) => !settlesOnFigure(sentence, transcript))
    .filter((sentence) => !SAYS_NOW.test(asSaid(sentence)))
    .filter((sentence) => asSaid(sentence).search(SAID_BEFORE) < 0)
    .filter((sentence) => !OFFERS_IF.test(asSaid(sentence)));
  return took.length > 0 && works.length === 0;
}

/** "Somebody should write that on the board": a suggestion nobody takes. */
const ANYONE_SHOULD =
  /(?<![\p{L}'’])(?:somebody|someone|anybody|anyone|ktoś) (?:should|powinien|powinna|mógłby)(?!\p{L})/iu;

/**
 * Gemma, made to find tasks in a part where code found none, words one from lines that hand no work
 * to anyone: a suggestion to "somebody", or a speaker who adds a point to the meeting itself ("To
 * ja jeszcze dodam jedną uwagę").
 */
function handsNoWork(evidence: Evidence, transcript: Transcript): boolean {
  return cited(transcript, evidence).every(
    ({ text }) =>
      !takesTask(text) &&
      !givesTask(text) &&
      (ANYONE_SHOULD.test(text) ||
        MUSING.test(text) ||
        (text.toLocaleLowerCase().match(/\p{L}+/gu) ?? []).some((word) =>
          NOT_A_COMMITMENT.has(word),
        )),
  );
}

/** "We're not going with the caterer.", "Cateringu nie bierzemy." */
export const turnsDown = (sentence: string) => TURNED_DOWN.test(sentence);

export const takesTask = (text: string) => taking(text, FIRST_PERSON).length > 0;
/** Whether the line promises in words that need no date to be a promise. */
const takesInWords = (text: string) => taking(text, FIRST_PERSON, false).length > 0;
export const givesTask = (text: string) => says(SECOND_PERSON, text);

const MIN_NAMING_LETTERS = 3;
/** A verb and two words of what: "I'll repaint the garden fence". */
const UNDATED_NAMING_WORDS = 3;

/**
 * How many words say what the work is, in the sentences that take it or, for a request, in the
 * line that asks. "To ja." answers "who?" and opens any other sentence too, so it takes none.
 * "I'll ping you." and "Wyślę ci." name nothing: the model then words the task from the lines
 * around, which the commitment does not cite.
 */
function workNamed(lines: readonly string[]): number {
  const said = lines.flatMap((text) =>
    givesTask(text) && !takesTask(text) ? [text] : taking(text, WORK_VERBS),
  );
  return [...contentWords(said.join("\n"), Infinity)].filter(
    (word) => word.length >= MIN_NAMING_LETTERS,
  ).length;
}

/** A plain yes to a request. "Okay" and "dobra" also open a new thought, so they are not one. */
const SAYS_YES =
  /^\P{L}*(?:sure|yes|yep|yeah|yup|of course|absolutely|no problem|will do|jasne|tak|no tak|pewnie|oczywiście|zgoda|nie ma sprawy)(?!\p{L})/iu;
/** A request or a question, with or without the question mark a recogniser drops. */
const ASKS =
  /\?\P{L}*$|(?<!\p{L})(?:can you|could you|would you|do you|możesz|mógłbyś|mogłabyś|potrzebujesz)(?!\p{L})|,?\s(?:nie|right|prawda)\P{L}*$/iu;
/** How far from a label that answers itself its other lines are doubted. */
const DOUBT_REACH_LINES = 3;

/**
 * One label asks and the next line, under the same label, says yes to it: the recogniser gave two
 * people one label there ("can you print thirty?" "Sure, that's a moment's work"). Nearby lines
 * under that label may be either person.
 */
function doubtfulLines(lines: readonly NumberedLine[]): Set<LineRef> {
  const doubtful = new Set<LineRef>();
  for (const [at, line] of lines.entries()) {
    const next = lines[at + 1];
    if (
      !next ||
      next.speaker !== line.speaker ||
      !ASKS.test(line.text) ||
      !SAYS_YES.test(next.text)
    ) {
      continue;
    }
    for (const near of lines.slice(
      Math.max(0, at - DOUBT_REACH_LINES),
      at + 2 + DOUBT_REACH_LINES,
    )) {
      if (near.speaker === line.speaker) doubtful.add(near.ref);
    }
  }
  return doubtful;
}

/** A speaker going through their own work: "mam to na mojej liście", "my list", "moje rzeczy". */
const OWN_LIST =
  /(?<!\p{L})(?:my list|on my plate|my (?:things|stuff|tasks)|moj(?:a|ą|ej) list(?:a|ę|ie)|moje rzeczy|moja działka|mam na głowie)(?!\p{L})/iu;
const ADDRESS = /(?<![\p{L}'’])(?:you|your|ty)(?![\p{L}'’])/giu;
/** Words a line shares with a task before it is about that task. */
const SAME_WORK_WORDS = 2;

/**
 * The owner of a task taken on a doubtful line, read from what the meeting says of it elsewhere:
 * the speaker who lists it as their own work, or the one who says yes when a line that speaks to
 * one person ("you print the badges by Monday") names it. A line that speaks to several people
 * ("the hall is you, the chairs you") does not say which one answers for it. Without either, the
 * label stands.
 */
export function heardOwner(
  task: { owner: SpeakerId | null; text: string; evidence: readonly LineRef[] },
  transcript: Transcript,
): SpeakerId | null {
  const { owner } = task;
  if (
    owner === null ||
    !cited(transcript, task.evidence).some(
      ({ ref, speaker }) => speaker === owner && transcript.doubtful.has(ref),
    )
  ) {
    return owner;
  }
  const about = (text: string) => sharedWords(task.text, text).shared >= SAME_WORK_WORDS;
  const sure = transcript.lines.filter(({ ref }) => !transcript.doubtful.has(ref));
  const lister = sure.findLast(
    ({ speaker, text }) => speaker !== owner && OWN_LIST.test(text) && about(text),
  );
  if (lister) return lister.speaker;
  for (const line of sure.toReversed()) {
    if ((line.text.match(ADDRESS) ?? []).length !== 1 || !about(line.text)) continue;
    const at = transcript.position.get(line.ref)!;
    const answer = transcript.lines
      .slice(at + 1, at + 1 + COMMITMENT_GAP_LINES)
      .find(({ speaker }) => speaker !== line.speaker);
    if (answer && !transcript.doubtful.has(answer.ref) && SAYS_YES.test(answer.text)) {
      return answer.speaker;
    }
  }
  return owner;
}

type Mention = { id: SpeakerId; label: string };

/**
 * Who a task belongs to, read from the lines it cites. In a 30 minute probe both wrong owners cited
 * a line where another speaker said "to ja to zrobię".
 */
export function ownerOf(
  task: { owner: SpeakerId | null; text: string; evidence: readonly LineRef[] },
  transcript: Transcript,
  speakers: readonly Mention[] = [],
): SpeakerId | null {
  const lines = cited(transcript, task.evidence);
  const stems = supportStems(task.text);
  // A line that both takes and gives work ("I'll send it, can you review it?") settles nothing.
  const taken = lines
    .filter(({ text }) => takesTask(text) && !givesTask(text))
    .map((line) => ({ line, shared: sharedStems(stems, line.text) }))
    .toSorted((a, b) => b.shared - a.shared || b.line.ref - a.line.ref)[0];
  if (taken) return taken.line.speaker;
  if (task.owner === null) return null;
  const asked = lines.find(({ speaker, text }) => speaker === task.owner && givesTask(text));
  if (asked) {
    const at = transcript.position.get(asked.ref)!;
    const answer = transcript.lines
      .slice(at + 1, at + 1 + OWNER_REACH_LINES)
      .find(({ speaker }) => speaker !== asked.speaker);
    return answer?.speaker ?? null;
  }
  const label = speakers.find(({ id }) => id === task.owner)?.label ?? "";
  // "You" in a line is the pronoun, not the person who recorded the meeting.
  const named =
    task.owner !== "you" && label !== "" && lines.some(({ text }) => text.includes(label));
  const near = around(transcript, task.evidence, OWNER_REACH_LINES);
  return named || near.some(({ speaker }) => speaker === task.owner) ? task.owner : null;
}

function rarityOf(lines: readonly NumberedLine[]): Map<string, number> {
  const said = new Map<string, number>();
  for (const { text } of lines) {
    for (const stem of supportStems(text)) said.set(stem, (said.get(stem) ?? 0) + 1);
  }
  return new Map([...said].map(([stem, count]) => [stem, Math.log(1 + lines.length / count)]));
}

const saidIn = (lines: readonly { text: string }[]) => lines.map(({ text }) => text).join("\n");

const evidenceOf = (refs: readonly LineRef[], transcript: Transcript): Evidence | null => {
  const known = [...new Set(refs)]
    .filter((ref) => transcript.position.has(ref))
    .toSorted((a, b) => a - b)
    .slice(0, MAX_EVIDENCE);
  return known.length > 0 ? (known as [LineRef, ...LineRef[]]) : null;
};

/**
 * A recap names what was settled earlier, and Gemma cites the recap (in one meeting 1,510 s after the
 * decision). An item that cites only the recap moves to the earlier line that says the most of
 * it, counting a rare word for more than a common one. One recap sentence can hold several
 * outcomes, so each sentence of the item finds its own line. It stays when no earlier line
 * states its numbers, which is a change made in the recap, and when a cited line takes the task
 * there and then.
 */
export function beforeRecap(
  item: { text: string; evidence: Evidence; due?: string | null },
  transcript: Transcript,
): Evidence {
  const restated = restatedIn(item, transcript);
  if (restated === null) return item.evidence;
  const found = restated.flatMap(({ evidence }) => evidence);
  return evidenceOf(found, transcript) ?? item.evidence;
}

/**
 * The sentences of an item that cites only the recap, each with the earlier lines that said it.
 * A sentence no earlier line states cites nothing; null when the item is not read from the recap.
 */
function restatedIn(
  item: { text: string; evidence: Evidence; due?: string | null },
  transcript: Transcript,
): Restated[] | null {
  const lines = cited(transcript, item.evidence);
  if (lines.length === 0 || lines.some(({ startMs }) => startMs < transcript.recapFromMs)) {
    return null;
  }
  if (lines.some(({ text }) => takesTask(text))) return null;
  // Gemma also cites the line after the recap's, so the recap itself is no source.
  const earlier = transcript.lines.filter(({ startMs }) => startMs < transcript.recapFromMs);
  const weigh = (stems: readonly string[]) =>
    stems.reduce((sum, stem) => sum + (transcript.rarity.get(stem) ?? 0), 0);
  const sourceOf = (text: string) => {
    const stems = [...supportStems(text)];
    const need = Math.max(2, Math.ceil(stems.length / 2));
    const stated = `${text} ${item.due ?? ""}`;
    return earlier
      .map((line) => {
        const spoken = supportStems(line.text);
        const shared = stems.filter((stem) => spoken.has(stem));
        return { line, shared: shared.length, weight: weigh(shared) };
      })
      .filter(({ shared }) => shared >= need)
      .toSorted((a, b) => b.weight - a.weight || a.line.ref - b.line.ref)
      .find(({ line }) =>
        numbersHold(stated, saidIn(around(transcript, [line.ref], WINDOW_LINES)), transcript),
      )?.line.ref;
  };
  // A clause that shares only a name with the lines before the recap ("We switch to X" for
  // "Let's go with X") leaves every line saying the name tied; the one deciding on it is its source.
  const decidedAt = (text: string) =>
    text.split(CLAUSE).flatMap((clause) => {
      if (earlier.some((line) => sharedWords(clause, line.text).shared > 1)) return [];
      const names = clause.match(NAME) ?? [];
      const decides = (said: string) =>
        sentences(said).some(
          (sentence) => DECIDES.test(sentence) && names.some((name) => sharesWord(name, sentence)),
        );
      return earlier.find((line) => decides(line.text))?.ref ?? [];
    });
  const withDecided = ({ text, evidence }: Restated): Restated =>
    evidence.length > 0
      ? { text, evidence: [...decidedAt(text), ...evidence] }
      : { text, evidence };
  const each = sentences(item.text).map((text) => ({
    text,
    evidence: [sourceOf(text) ?? []].flat(),
  }));
  if (each.some(({ evidence }) => evidence.length > 0)) return each.map(withDecided);
  // Gemma also joins the outcomes of a recap line into one sentence with commas, which no
  // earlier line states. The line's own sentences that the item says are then the item.
  const written = supportStems(item.text);
  const spoken = lines.flatMap(({ text }) =>
    sentences(text).filter((sentence) => {
      const stems = [...supportStems(sentence)];
      const shared = stems.filter((stem) => written.has(stem)).length;
      return shared >= Math.max(2, Math.ceil(stems.length / 2));
    }),
  );
  const sourced = spoken.map((text) => ({ text, evidence: [sourceOf(text) ?? []].flat() }));
  if (spoken.length > 1 && sourced.some(({ evidence }) => evidence.length > 0)) {
    return sourced.map(withDecided);
  }
  return [withDecided({ text: item.text, evidence: [sourceOf(item.text) ?? []].flat() })];
}

// Gemma under the JSON grammar sometimes opens a string with a stray "@".
const unmarked = (text: string) => text.trim().replace(/^@+\s*/, "");

/** "May vs July" in a Polish title reads as English to a reader and to language detection. */
const VERSUS: Partial<Record<Language, string>> = { pl: "czy" };
export function titleIn(language: Language | null, title: string): string {
  const word = language === null ? undefined : VERSUS[language];
  return word === undefined
    ? title
    : title.replace(/(?<![\p{L}\p{N}])(?:vs\.?|versus)(?![\p{L}\p{N}])/giu, word);
}

/**
 * A topic title names its part when it says a word of the part's items, in the meeting's language.
 * Half its words was too many: "Picnic planning and preparation" heads "Send the picnic invites".
 */
export function namesItems(
  title: string,
  items: readonly string[],
  language: Language | null,
): boolean {
  const written = detectLanguage(title);
  if (language !== null && written !== undefined && written !== language) return false;
  return sharedWords(title, items.join("\n")).shared > 0;
}

// "No" opens a Polish sentence the way "well" opens an English one; in English it negates it.
const OPENERS: Partial<Record<Language, string>> = {
  en: "ok|okay|alright|right|well|so|um+|uh+",
  pl: "ok|okej|dobra|dobrze|no|yyy+|eee+|ha|aha",
};
const LINKS: Partial<Record<Language, string>> = { en: "so|then", pl: "to|więc" };
const FILLERS: Partial<Record<Language, string>> = {
  en: "you know|i mean|um+|uh+",
  pl: "wiesz|wiecie|szczerze mówiąc|yyy+|eee+",
};
/**
 * "I accept, but I note that I proposed it": one speaker talking, not what the meeting decided.
 * Read in the meeting's own language only: the Polish "i" is "and".
 */
const ONE_SPEAKER: Partial<Record<Language, RegExp>> = {
  en: /(?<![\p{L}\p{N}'’])(?:i|i['’](?:ll|m|ve|d)|me|my)(?![\p{L}'’])/iu,
  pl: /(?<![\p{L}\p{N}])(?:ja|mnie|mi|\p{L}+ł[ae]m)(?!\p{L})/iu,
};
const saysI = (text: string, { language }: Transcript) =>
  ONE_SPEAKER[language ?? "en"]?.test(text) ?? false;
const languagesOf = ({ language }: Transcript): Language[] =>
  language === null || language === "en" ? ["en"] : ["en", language];
const spoken = (table: Partial<Record<Language, string>>, transcript: Transcript) =>
  `(?<![\\p{L}\\p{N}])(?:${languagesOf(transcript)
    .flatMap((id) => table[id] ?? [])
    .join("|")})(?!\\p{L})`;

/** `Print the badges by "".`: the model wrote the empty deadline into the task. */
const EMPTY_DUE = /(?:\s+(?:by|before|until|till|do|przed))?\s*["“”„]{2}/giu;

/** An item copied from the line keeps how the line opens: "Okay, so the fair moves". */
function clean(text: string, transcript: Transcript): string {
  const opened = new RegExp(
    `^(?:${spoken(OPENERS, transcript)}[,.!]\\s+)+(?:${spoken(LINKS, transcript)}\\s+)?`,
    "iu",
  );
  const rest = unmarked(text).replace(EMPTY_DUE, "").replace(opened, "");
  return rest === "" ? "" : `${rest[0]!.toLocaleUpperCase()}${rest.slice(1)}`;
}

/** A summary does not say "you know": an item that does is the speaker's line, copied. */
const isSpeech = (text: string, transcript: Transcript) =>
  new RegExp(spoken(FILLERS, transcript), "iu").test(text);

const ASSENTS = /^\P{L}*(?:agreed|zgoda|zgadzam się)(?!\p{L})/iu;
/** "Okay, that's fine. Better a week late than ...": the reply, copied. */
const ASSENTS_ALONE = /^\P{L}*(?:acceptable|akceptowalne|do przyjęcia)\s*[.!]/iu;

/** "So, agenda. Catering first, then the band": the line lists what the meeting will talk about. */
const AGENDA = /(?<!\p{L})agend(?:a|ę|y|zie)(?!\p{L})/iu;
const IN_TURN =
  /(?<!\p{L})(?:first|then|at the end|(?:two|three|four|five|six) (?:things|items|points|topics)|najpierw|potem|na końcu|(?:dwie|trzy|cztery|pięć|sześć) (?:rzeczy|spraw\p{L}*|punkt\p{L}*|temat\p{L}*))(?!\p{L})/iu;
const walksAgenda = ({ text }: NumberedLine) => AGENDA.test(text) && IN_TURN.test(text);
/**
 * Right after the agenda the meeting settles its own order and time: "Can the band not be last?",
 * "I'm keeping ten minutes for the seating plan". That is how the call runs too, until a short
 * sentence names an item of the agenda and opens it: "Okay. Catering."
 */
const AGENDA_REACH_LINES = 8;
const OPENS_ITEM_WORDS = 2;
function aboutAgenda(ref: LineRef, transcript: Transcript): boolean {
  const at = transcript.position.get(ref) ?? -1;
  const since = transcript.lines.slice(Math.max(0, at - AGENDA_REACH_LINES), at + 1);
  const walk = since.findLastIndex(walksAgenda);
  if (walk < 0) return false;
  const items = supportStems(since[walk]!.text);
  const opens = (sentence: string) => {
    const named = supportStems(sentence);
    return (
      words(sentence).length <= OPENS_ITEM_WORDS &&
      named.size > 0 &&
      [...named].every((stem) => items.has(stem))
    );
  };
  return !since.slice(walk + 1).some(({ text }) => sentences(text).some(opens));
}

/**
 * What the meeting will tell someone else: "We can tell them it's sorted", "I'll say we are taking
 * a bigger hall", "możemy powiedzieć, że zmieniamy salę".
 */
const TELLS =
  /(?<![\p{L}'’])(?:(?:i|we|you)(?:['’]ll| will| can| could) (?:tell|say|promise)|tell (?:them|him|her|customers|the client)|(?:możemy|można|mogę|możesz|trzeba) (?:\p{L}+ )?powiedzieć|powiemy)(?!\p{L})/iu;
/** "The chairs were delivered this morning": what was done before the meeting is no change it made. */
const DONE =
  /(?<![\p{L}'’])(?:(?:was|were|has been|have been) \p{L}+ed|został[aoy]?|zostały|zostało)(?!\p{L})/iu;
/** "The kiln is booked already", "Szkliwo jest już zamówione": a state the meeting found. */
const STANDS =
  /(?<![\p{L}'’])(?:(?:is|are) \p{L}+ed|(?:jest|są) (?:już )?\p{L}+(?:one|ane|ęte))(?!\p{L})/iu;
const BEFORE_NOW =
  /(?<![\p{L}'’])(?:already|last (?:week|month|night|monday|tuesday|wednesday|thursday|friday)|this morning|yesterday|już|wczoraj|w zeszłym tygodniu|dziś rano)(?!\p{L})/iu;
/**
 * "Do not order a second tent": an instruction not to act, which a later talk may change, and no
 * work to hand in. "Don't forget to send it" still asks for work.
 */
const NOT_NOW = /^\P{L}*(?:do not|don['’]t|nie \p{L}+ć)(?!\p{L})(?! (?:forget|zapomnieć))/iu;
/** A line that opens with "Can we make that the rule?" asks the meeting; it decides when someone agrees. */
const PROPOSES =
  /(?<![\p{L}'’])(?:can we|could we|should we|shall we|what if we|how about|a może|czy możemy|może byśmy)(?!\p{L})[^.!]*\?/iu;
const CONFIRM_REACH_LINES = 3;
/** "Chloe will draw it": one named person's work. */
const ONE_WILL = /^\P{L}*\p{Lu}\p{Ll}+ (?:will|is going to)(?!\p{L})/u;
/** "The idea is…", "Moja propozycja jest taka…": one speaker's plan, which decides only once taken up. */
const PROPOSES_PLAN =
  /(?<![\p{L}'’])(?:the idea is|my (?:proposal|suggestion|idea) is|i (?:would )?(?:propose|suggest)|i['’]d (?:propose|suggest)|proponuję|sugeruję|moja propozycja|mój pomysł|trzeba by(?:łoby)?|należałoby)(?!\p{L})/iu;
/** "Nadrzeczny mówi, że…", "they want our cans": what someone outside the meeting says or wants. */
const REPORTS =
  /(?<![\p{L}'’])(?:(?:they|he|she) (?:want|wants|need|needs|say|said|told us)|says|(?:mówi|mówią|twierdzi|twierdzą|pisze|piszą|napisał[aoi]?|powiedział[aoi]?|chce|chcą),? że)(?!\p{L})/iu;
/** "It's in the handbook", "To jest w umowie": the rule is written down already. */
const WRITTEN =
  /(?<![\p{L}'’])(?:it['’]?s|that['’]?s|it is|that is|to jest|jest|tak było|było) (?:already |już )?(?:in|w) (?:the )?(?:handbook|contract|quote|policy|terms|umowie|piśmie|regulaminie|ofercie)(?!\p{L})/iu;

/** The cited sentence closest to an item, and whether another speaker took up its first line. */
function hearing(found: Found, transcript: Transcript) {
  const lines = cited(transcript, found.evidence);
  const stems = supportStems(found.text);
  const closest = lines
    .flatMap((line) => sentences(line.text))
    .reduce<{ sentence: string; shared: number }>(
      (best, sentence) => {
        const shared = sharedStems(stems, sentence);
        return shared > best.shared ? { sentence, shared } : best;
      },
      { sentence: "", shared: 0 },
    ).sentence;
  const first = transcript.position.get(found.evidence[0]) ?? -1;
  const proposer = transcript.lines[first];
  const accepted = transcript.lines
    .slice(first + 1, first + 1 + CONFIRM_REACH_LINES)
    .some(({ speaker, text }) => speaker !== proposer?.speaker && ACCEPTS.test(text));
  return { lines, closest, proposer, accepted };
}

/**
 * A decision changes what happens from now on. What one speaker will say to others, work done
 * before the meeting, an instruction not to act, and a proposal nobody accepted change nothing,
 * and Gemma writes each of them as a decision.
 */
function decidesNothing(found: Found, transcript: Transcript): boolean {
  const { lines, closest, proposer, accepted } = hearing(found, transcript);
  return (
    TELLS.test(found.text) ||
    TELLS.test(closest) ||
    (DONE.test(found.text) &&
      (BEFORE_NOW.test(found.text) || lines.some(({ text }) => BEFORE_NOW.test(text)))) ||
    NOT_NOW.test(found.text) ||
    (proposer !== undefined && PROPOSES.test(sentences(proposer.text)[0]!) && !accepted)
  );
}

/**
 * A decision the meeting only heard: what someone outside says or wants, a rule already written
 * down, a state reached before the meeting, one speaker's plan nobody took up, or one named
 * person's promise. Checked on the reconciled ledger, so no read or ruling prompt changes with it.
 */
export function onlyHeard(found: Found, transcript: Transcript): boolean {
  const { lines, closest, proposer, accepted } = hearing(found, transcript);
  return (
    REPORTS.test(closest) ||
    lines.some(({ text }) => sentences(text).some((sentence) => WRITTEN.test(sentence))) ||
    (STANDS.test(found.text) &&
      (BEFORE_NOW.test(found.text) || lines.some(({ text }) => BEFORE_NOW.test(text)))) ||
    (proposer !== undefined &&
      sentences(proposer.text).some((sentence) => PROPOSES_PLAN.test(sentence)) &&
      !accepted) ||
    (ONE_WILL.test(found.text) &&
      transcript.commitments.some(({ evidence }) =>
        evidence.some((ref) => found.evidence.includes(ref)),
      ))
  );
}
const plain = ({ text, evidence }: Found): Found => ({ text, evidence });

/** A copied sentence of at most this many content words may not say what it is about. */
const FRAGMENT_WORDS = 4;
const NAMES_SUBJECT_WORDS = 3;

const sameWords = (a: string, b: string) => words(a).join(" ") === words(b).join(" ");

/**
 * "The deposit stays." is the last sentence of "Let's not change the booking this month. The
 * deposit stays.", and Gemma copies it alone. A decision that is one short sentence of its line is
 * given the sentence before it in the same turn, which names what it is about.
 */
function withSubject(found: Found, transcript: Transcript): Found {
  if (found.recap || contentWords(found.text).size > FRAGMENT_WORDS) return found;
  for (const line of cited(transcript, found.evidence)) {
    const said = sentences(line.text);
    const at = said.findIndex((sentence) => sameWords(sentence, found.text));
    const before = said
      .slice(0, Math.max(0, at))
      .findLast((sentence) => contentWords(sentence).size >= NAMES_SUBJECT_WORDS);
    if (before) return { ...found, text: `${before} ${said[at]}` };
  }
  return found;
}

/**
 * An open question reads as one: "Which venue do we book?", "Whether the price changes." Gemma
 * also files there what a speaker said about a question ("I'm writing down the question about
 * the venue"), a remark, and the meeting's own list of open matters, which the code reads itself.
 */
const READS_AS_QUESTION =
  /\?\P{L}*$|^\P{L}*(?:what|who|whom|whose|when|where|why|how|which|whether|if|czy|kto|kogo|komu|co|kiedy|gdzie|jak|ile|dlaczego|czemu|(?:któr|jak)\p{L}+)(?!\p{L})/iu;
const asksQuestion = (text: string, transcript: Transcript) =>
  READS_AS_QUESTION.test(text) && !OPEN_LIST.test(text) && !saysI(text, transcript);

/**
 * Checks one part's items against the transcript, cheapest rule first. Each rule drops or repairs
 * an item; none can fail the summary.
 */
const NAME_STEM = 5;
const ENDING_REACH = 3;
/** "Zenpaya" says "Zenpay", "Olek" says "Olka" and "IDs" says "ID"; "idea" does not. */
const saysName = (name: string, word: string) =>
  word.startsWith(name.slice(0, Math.max(2, Math.min(NAME_STEM, name.length - 2)))) &&
  word.length <= name.length + ENDING_REACH;

/** "Send the plan to Odeta": who gets the work is no part of what the work is. */
const RECIPIENT = /(?<![\p{L}'’])(?:to|for|do|dla)\s+$/iu;

/**
 * The names that say what a task is about, each with whether the lines up to `reach` before its
 * promise say it. A name is what tells two pieces of work apart. Speakers and days are named by
 * code.
 */
function namesSaid(
  text: string,
  evidence: Evidence,
  reach: number,
  transcript: Transcript,
  speakers: readonly Mention[],
): boolean[] {
  const first = transcript.position.get(evidence[0]) ?? 0;
  const last = transcript.position.get(evidence.at(-1)!) ?? first;
  const said = words(saidIn(transcript.lines.slice(Math.max(0, first - reach), last + 1)));
  // A speech recogniser hears "FleetCon" as "fleet con".
  const heard = [...said, ...said.slice(1).map((word, at) => said[at]! + word)];
  const labels = new Set(speakers.flatMap(({ label }) => words(label)));
  return [...text.matchAll(NAME)]
    .filter(
      ({ 0: name, index }) =>
        calendarNames(name).size === 0 &&
        !labels.has(fold(name)) &&
        !RECIPIENT.test(text.slice(0, index)),
    )
    .map(({ 0: name }) => heard.some((word) => saysName(fold(name), word)));
}

/** "I'll put it in the sprint", "To ja to wrzucę", "Thanks, I will.": the work is not named. */
const POINTS_BACK =
  /(?<![\p{L}'’])(?:it|that|this|those|them|i will\s*[.!])(?![\p{L}'’])|^(?!.*(?<![\p{L}'’])i(?:['’]ll|['’]m| will| can| am)(?!\p{L})).*(?<!\p{L})(?:to|tego)(?!\p{L})/iu;
const POINTED_AT_LINES = 3;

/**
 * A promise that points back at its work means what was said just before it. Asked for the task of
 * "I'll put it in the sprint", Gemma names what was talked about six lines up and not the thing the
 * line before settled. So a task that names things, none of them said in the promise or the last
 * lines before it, is about another matter.
 */
function namesAnotherMatter(
  text: string,
  commitment: Commitment,
  transcript: Transcript,
  speakers: readonly Mention[],
): boolean {
  const pointing = cited(transcript, commitment.evidence)
    .filter(({ speaker }) => speaker === commitment.speaker)
    .flatMap(({ text: line }) => taking(line, FIRST_PERSON))
    .some((sentence) => POINTS_BACK.test(asSaid(sentence)));
  const said = namesSaid(text, commitment.evidence, POINTED_AT_LINES, transcript, speakers);
  return pointing && said.length > 0 && !said.some(Boolean);
}

const speakerList = (speakers: readonly Mention[]) =>
  `(?:(?:${speakers
    .map(({ label }) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|")})(?:\\s*,\\s*|\\s+(?:and|i|oraz)\\s+)?)+`;

/** "Speaker 1 and Speaker 2 agreed that…": the summary tells who shared a view. */
const AGREE = "agreed?|zgodzi(?:li|ły) się|zgadzają się";
const reportsAgreement = (text: string, speakers: readonly Mention[]) =>
  new RegExp(`^\\P{L}*${speakerList(speakers)}\\s*(?:${AGREE})(?!\\p{L})`, "iu").test(text);

/** "Speaker 3 shared the chart, not the picture", "You uznał to za szczegół": what one person did in the call. */
const tellsWhatOneDid = (text: string, speakers: readonly Mention[]) =>
  new RegExp(
    `^\\P{L}*${speakerList(speakers)}\\s*(?:\\p{L}+(?:ł|ła|li|ły)|\\p{Ll}+ed)(?!\\p{L})`,
    "u",
  ).test(text);

/** "You Bierzemy Igora na dziesięć dni.": Gemma copies the line with its speaker's label in front. */
const withoutLabel = (text: string, speakers: readonly Mention[]) => {
  const label = speakerList(speakers);
  // "You, Speaker 1 and Speaker 4 accepted …" names who agreed; the last label is no copied line.
  return text.replace(new RegExp(`^${label}:?\\s*(?=\\p{Lu})(?!${label})`, "u"), "");
};

/** A narrated line that carries an amount or a date tells a decision: "You moved the order to 40 boxes." */
const statesAmountOrDate = (text: string, transcript: Transcript) =>
  namesTime(
    transcript.labels.reduce((rest, label) => rest.replaceAll(label, " "), text),
    transcript,
  );

/**
 * "Speaker 1 decided that the fair moves to Friday", "You and Speaker 2 accepted the proposal that
 * …": Gemma tells a decision as what the speakers did. What follows "that" is the decision. After "agreed that" it is one only when it says what
 * will happen, and a shared view otherwise.
 */
function withoutTeller(text: string, speakers: readonly Mention[]): string {
  const told = new RegExp(
    `^\\P{L}*${speakerList(speakers)}\\s*(?:(?:decided|zdecydowa\\p{L}+|postanowi\\p{L}+|ustali\\p{L}+|accepted the proposal|zaakceptowa\\p{L}+ propozycję),?\\s+(?:that|że)|(?:${AGREE}),?\\s+(?:that|że)(?=\\s.*(?<!\\p{L})(?:will|should|shall|must|ma|mają|będzie|będą)(?!\\p{L})))\\s+`,
    "iu",
  ).exec(text);
  if (told === null) return text;
  const rest = text.slice(told[0].length);
  return rest.charAt(0).toLocaleUpperCase() + rest.slice(1);
}

/**
 * "The proposal is the blue tent first": Gemma keeps the word for what the meeting went on to
 * accept. A decision that stands is told as one.
 */
const FRAMED_AS_PROPOSAL =
  /^\P{L}*(?:(?:the\s+)?proposal\s+(?:is|was)(?:\s+(?:that|to))?|propozycja\s+(?:jest|była|to)(?:\s+taka)?(?:,?\s+(?:że|żeby|aby))?)[\s:,]+/iu;

const OWN_WORK_STEMS = 3;

/** "Like I said, I'll send it today": the speaker repeats a promise and names nothing new. */
const SAID_BEFORE =
  /(?<![\p{L}'’])(?:(?:as|like) i said|i (?:already )?said|i told you|(?:jak )?(?:już )?mówił[ae]m|powiedział[ae]m)(?![\p{L}'’])/giu;

/**
 * Whether a promise told in the speaker's own words says what the work is: a verb and a word of
 * what, in the clause that promises. "It's in the folder, I'll send it today" has no such word.
 */
function namesWork(promise: string, transcript: Transcript): boolean {
  const said = asSaid(promise).replace(SAID_BEFORE, " ");
  const clauses = said.split(CLAUSE).filter((clause) => takesTask(clause));
  const named = contentWords(
    undated((clauses.length > 0 ? clauses : [said]).join(" "), transcript),
  );
  return [...named].filter((word) => word.length >= MIN_NAMING_LETTERS).length >= NAMED_TASK_WORDS;
}

/**
 * "On the list are the fair and the budget. I'll slow down for the guests." The promise is to slow
 * down, and Gemma words a task from the rest of the line. A task that says nothing of a
 * promise that names its own work, and something of the sentences around it, is not that promise.
 */
function ignoresPromise(text: string, commitment: Commitment, transcript: Transcript): boolean {
  const own = cited(transcript, commitment.evidence).filter(
    ({ speaker }) => speaker === commitment.speaker,
  );
  const pledged = own.flatMap(({ text: line }) => taking(line, FIRST_PERSON));
  const rest = own
    .flatMap(({ text: line }) => sentences(line))
    .filter((sentence) => !pledged.includes(sentence));
  const stems = supportStems(text);
  return (
    supportStems(undated(pledged.join("\n"), transcript)).size >= OWN_WORK_STEMS &&
    sharedStems(stems, pledged.join("\n")) === 0 &&
    sharedStems(stems, rest.join("\n")) > 0
  );
}

/**
 * "Od 23 do 30 listopada" for a line that says "od 23 do 30": Gemma adds the month the meeting is
 * in, and the lines it cites say only the day. The day stands without the month.
 */
function withoutUnsaidMonths(text: string, said: string): string {
  const named = calendarNames(said);
  const unsaid = (word: string) =>
    isMonth(word) && [...calendarNames(word)].every((name) => !named.has(name));
  return text
    .replace(/(?<=\p{N}(?:st|nd|rd|th)?)\s+(?:of\s+)?(\p{L}+)/gu, (kept, word: string) =>
      unsaid(word) ? "" : kept,
    )
    .replace(/(?<![\p{L}\p{N}])(\p{L}+)\s+(?=\p{N})/gu, (kept, word: string) =>
      unsaid(word) ? "" : kept,
    );
}

export function checkPart(
  raw: RawPart,
  transcript: Transcript,
  speakers: readonly Mention[],
): CheckedPart {
  const checked: CheckedPart = { decisions: [], tasks: [], questions: [], dropped: [] };
  const drop = (rule: Rule, text: string) => void checked.dropped.push({ rule, text });
  const idOf = new Map(speakers.map(({ id, label }) => [label, id]));

  const grounded = (
    item: { text: string; evidence: readonly LineRef[]; due?: string | null },
    minWords = 1,
    decided = false,
  ): (Found & { restated: { at: LineRef; sentences: Restated[] } | null }) | null => {
    const stated = clean(item.text, transcript);
    const cites = evidenceOf(item.evidence, transcript);
    if (cites === null || words(stated).length < minWords) {
      drop("fragment", stated);
      return null;
    }
    if (isSpeech(stated, transcript)) {
      drop("speech", stated);
      return null;
    }
    const restated = restatedIn(
      { text: stated, evidence: cites, due: item.due ?? null },
      transcript,
    );
    const evidence =
      evidenceOf(restated?.flatMap((sentence) => sentence.evidence) ?? [], transcript) ?? cites;
    // A recap line can move a number, so what it says counts beside the earlier lines.
    const backing = restated ? [...evidence, ...cites] : evidence;
    const said = saidIn(around(transcript, backing, WINDOW_LINES));
    const text = withoutUnsaidMonths(stated, `${said}\n${transcript.notes}`);
    if (!numbersHold(text, `${said}\n${transcript.notes}`, transcript)) {
      const at = decided && !restated ? sayingNumbers(text, cites[0], transcript) : null;
      if (at === null) {
        drop("number", text);
        return null;
      }
      // The line the model cited is where it was decided when it says the decision's words;
      // the line with the amounts is cited beside it.
      const decidedAt = cites[0] !== at && wordsHold(text, saidIn(cited(transcript, cites)));
      return {
        text,
        evidence: decidedAt ? (cites[0] < at ? [cites[0], at] : [at, cites[0]]) : [at],
        restated: null,
      };
    }
    if (!wordsHold(text, said)) {
      drop("support", text);
      return null;
    }
    return { text, evidence, restated: restated && { at: cites[0], sentences: restated } };
  };

  for (const { text: told, status, evidence } of raw.decisions) {
    if (status === "none") continue;
    const text = status === "open" ? told : withoutTeller(withoutLabel(told, speakers), speakers);
    if (status !== "final" && status !== "open" && status !== "changed") {
      drop("status", unmarked(text));
      continue;
    }
    // A decision is not a question, one person's remark or an "Agreed, with the deposit": Gemma
    // writes those where it copied the line.
    if (
      status !== "open" &&
      (text.includes("?") ||
        saysI(text, transcript) ||
        ASSENTS.test(text) ||
        ASSENTS_ALONE.test(clean(text, transcript)))
    ) {
      drop("speech", unmarked(text));
      continue;
    }
    // "Speaker 1 and Speaker 2 agreed that half a stage is worse than none" reports who shared a
    // view. A decision says what will happen.
    if (
      reportsAgreement(text, speakers) ||
      (tellsWhatOneDid(text, speakers) && !statesAmountOrDate(text, transcript))
    ) {
      drop("speech", unmarked(text));
      continue;
    }
    const read = grounded(
      { text: status === "open" ? text : text.replace(FRAMED_AS_PROPOSAL, ""), evidence },
      MIN_DECISION_WORDS,
      true,
    );
    if (!read) continue;
    // The order of the agenda is how the call runs, not something the meeting decided. The line
    // that says the item's amounts counts too; a recap item may name the agenda's topics.
    const placed = read.restated ? [] : [read.evidence[0]];
    if ([Math.min(...evidence), ...placed].some((ref) => aboutAgenda(ref, transcript))) {
      drop("status", read.text);
      continue;
    }
    // A recap sentence that leaves a matter open is the open question `leftOpen` already holds.
    const stated = read.restated?.sentences.filter((sentence) => !LEFT_OPEN.test(sentence.text));
    const found: Found =
      read.restated && stated
        ? {
            text: stated.map((sentence) => sentence.text).join(" "),
            evidence: read.evidence,
            recap: {
              at: read.restated.at,
              sentences: stated.map((sentence) => ({
                text: sentence.text,
                evidence: sentence.evidence.length > 0 ? sentence.evidence : [read.restated!.at],
              })),
            },
          }
        : plain(read);
    if (found.text === "") {
      drop("status", read.text);
      continue;
    }
    // "I'll draw the floor plan" and "Speaker 2 draws the floor plan", cited to the line where that
    // speaker commits, are the task and not a decision of the meeting. So is one that opens with
    // any speaker: Gemma names the wrong one as often as it names the wrong owner.
    const committed = transcript.commitments.filter((commitment) =>
      commitment.evidence.some((ref) => found.evidence.includes(ref)),
    );
    const labelOf = (id: SpeakerId) => speakers.find((speaker) => speaker.id === id)?.label;
    if (
      committed.length > 0 &&
      (takesTask(found.text) ||
        speakers.some(({ label }) => found.text.startsWith(`${label} `)) ||
        committed.some(
          ({ speaker }) => speaker !== "you" && found.text.includes(labelOf(speaker) ?? "\n"),
        ))
    ) {
      drop("status", found.text);
      continue;
    }
    // "Speaker 1 will have the floor plan by Tuesday" is one person's task with its deadline,
    // whether or not a promise was found on the line.
    const opensWith = speakers.find(({ label }) => found.text.startsWith(`${label} `));
    if (
      status !== "open" &&
      opensWith &&
      !/^(?:and|i|oraz)\s/iu.test(found.text.slice(opensWith.label.length + 1)) &&
      (/^(?:will|would)\s/iu.test(found.text.slice(opensWith.label.length + 1)) ||
        deadlinesIn(found.text, transcript).length > 0)
    ) {
      drop("status", found.text);
      continue;
    }
    if (
      status !== "open" &&
      !found.recap &&
      onlyTurnsDown(found.text, cited(transcript, found.evidence))
    ) {
      drop("status", found.text);
      continue;
    }
    if (status !== "open" && decidesNothing(found, transcript)) {
      drop("status", found.text);
      continue;
    }
    if (status === "open") {
      if (asksQuestion(found.text, transcript)) checked.questions.push(found);
      else drop("status", found.text);
    } else {
      const chosen = found.recap ? found.text : withoutTurnedDown(found.text);
      if (chosen === "") {
        drop("status", found.text);
        continue;
      }
      const named = withSubject({ ...found, text: chosen }, transcript);
      checked.decisions.push(
        status === "changed" || standsForNow(named.text) ? { ...named, changed: true } : named,
      );
    }
  }
  for (const action of raw.actions ?? []) {
    if (action.status === "none") continue;
    if (action.status !== "agreed") {
      drop("status", unmarked(action.task));
      continue;
    }
    const stated = unmarked(action.due);
    const found = grounded(
      { text: action.task, evidence: action.evidence, due: stated },
      MIN_TASK_WORDS,
    );
    if (!found) continue;
    // "Agenda, four things: the price list, the fleet…" lists what the meeting will talk about.
    const listsAgenda = cited(transcript, found.evidence).every(walksAgenda);
    if (listsAgenda || handsNoWork(found.evidence, transcript) || NOT_NOW.test(found.text)) {
      drop("status", found.text);
      continue;
    }
    const said = saidIn(around(transcript, found.evidence, WINDOW_LINES));
    const due =
      stated !== "" && numbersHold(stated, `${said}\n${transcript.notes}`, transcript)
        ? dueAsSaid(
            { text: found.text, due: stated },
            cited(transcript, found.evidence),
            transcript,
          )
        : null;
    const owner = ownerOf(
      { ...found, owner: idOf.get(action.owner) ?? null },
      transcript,
      speakers,
    );
    checked.tasks.push({
      ...plain(found),
      owner: heardOwner({ ...found, owner }, transcript),
      due,
    });
  }
  const asked = Object.keys(raw.commitments ?? {}).flatMap(
    (key) => transcript.commitments.find(({ ref }) => String(ref) === key) ?? [],
  );
  const misplaced: Commitment[] = [];
  /** Promises whose task Gemma worded from other lines, with a wrong number or in a word or two. */
  const unworded: Commitment[] = [];
  const redated: { commitment: Commitment; due: string }[] = [];
  // Gemma sometimes writes the next commitment's task under this one's number. The task goes
  // to the commitment whose lines say the most of it.
  const placeOf = (key: string, text: string) => {
    const stems = supportStems(text);
    const sharedWith = ({ evidence }: Pick<Commitment, "evidence">) =>
      sharedStems(stems, saidIn(cited(transcript, evidence)));
    return asked.reduce<Commitment | undefined>(
      (best, next) => (best && sharedWith(next) > sharedWith(best) ? next : best),
      asked.find(({ ref }) => String(ref) === key),
    );
  };
  for (const [key, entry] of Object.entries(raw.commitments ?? {})) {
    const own = asked.find(({ ref }) => String(ref) === key);
    if (!own || entry.status === "none") continue;
    const text = clean(entry.task ?? "", transcript);
    if (entry.status !== "agreed") {
      drop("status", text);
      continue;
    }
    const placed = placeOf(key, text)!;
    const named = (at: Commitment) =>
      namesSaid(text, at.evidence, WINDOW_LINES, transcript, speakers).every(Boolean);
    // Words shared across two languages can place a task under the wrong promise; its names say
    // which one it belongs to.
    const commitment = !named(placed) && named(own) ? own : placed;
    if (
      namesAnotherMatter(text, commitment, transcript, speakers) ||
      ignoresPromise(text, commitment, transcript)
    ) {
      drop("support", text);
      unworded.push(own);
      continue;
    }
    if (commitment !== own) {
      misplaced.push(own);
      // The other commitment has a task of its own: this one mixes the two promises, and under
      // the other's lines it would take that one's deadline.
      const theirs = raw.commitments?.[String(commitment.ref)];
      if (
        theirs?.status === "agreed" &&
        placeOf(String(commitment.ref), clean(theirs.task ?? "", transcript)) === commitment
      ) {
        drop("support", text);
        continue;
      }
    }
    if (promisesNothing(commitment, transcript) || NOT_NOW.test(text)) {
      drop("status", text);
      continue;
    }
    // "Open the window a bit": a task with no deadline that says this little is small talk.
    if (isSpeech(text, transcript)) {
      drop("speech", text);
      continue;
    }
    if (
      words(text).length < (commitment.dues.length > 0 ? NAMED_TASK_WORDS : MIN_TASK_WORDS) ||
      (commitment.dues.length === 0 && contentWords(text).size < UNDATED_TASK_WORDS)
    ) {
      drop("fragment", text);
      unworded.push(commitment);
      continue;
    }
    const said = `${saidIn(around(transcript, commitment.evidence, WINDOW_LINES))}\n${transcript.notes}`;
    // "Do it tomorrow": the work is named in the promise this one dates, a few lines up.
    if (contentWords(undated(text, transcript)).size < NAMED_TASK_WORDS) {
      const due = dueOf(commitment, { text, due: unmarked(entry.due ?? "") }, said, transcript);
      if (due !== null) redated.push({ commitment, due });
      drop("fragment", text);
      continue;
    }
    if (!numbersHold(text, said, transcript)) {
      drop("number", text);
      unworded.push(commitment);
      continue;
    }
    if (!wordsHold(text, said)) {
      drop("support", text);
      unworded.push(commitment);
      continue;
    }
    const told = toAddressed(text, commitment, transcript, speakers);
    if (told === null) {
      drop("support", text);
      unworded.push(commitment);
      continue;
    }
    const stated = unmarked(entry.due ?? "");
    checked.tasks.push({
      text: withAsked(told, commitment, transcript),
      evidence: commitment.evidence,
      owner: heardOwner(
        { text, evidence: commitment.evidence, owner: commitment.speaker },
        transcript,
      ),
      due: dueOf(commitment, { text, due: stated }, said, transcript),
    });
  }
  // A promise with a deadline is a task whatever Gemma wrote under its number. When that was
  // another commitment's task, or a task the lines do not bear out, this one is told in the
  // speaker's own words.
  for (const commitment of new Set([...misplaced, ...unworded])) {
    if (
      commitment.dues.length === 0 ||
      checked.tasks.some(({ evidence }) => evidence === commitment.evidence)
    )
      continue;
    const [promise = ""] = cited(transcript, commitment.evidence).flatMap(({ speaker, text }) =>
      speaker === commitment.speaker ? taking(text, FIRST_PERSON) : [],
    );
    const text = clean(promise.replace(TAKES_OPENING, ""), transcript).replace(
      /^\p{Ll}/u,
      (first) => first.toUpperCase(),
    );
    if (words(text).length < MIN_TASK_WORDS) continue;
    const due = dueOf(commitment, { text, due: "" }, "", transcript);
    if (!namesWork(promise, transcript)) {
      if (due !== null) redated.push({ commitment, due });
      continue;
    }
    if (due === null && !misplaced.includes(commitment)) continue;
    checked.tasks.push({ text, evidence: commitment.evidence, owner: commitment.speaker, due });
  }
  for (const { commitment, due } of redated) {
    const at = asked.indexOf(commitment);
    const named = asked
      .slice(0, at)
      .findLast(
        ({ speaker, evidence }) =>
          speaker === commitment.speaker &&
          (transcript.position.get(commitment.evidence[0]!) ?? 0) -
            (transcript.position.get(evidence.at(-1)!) ?? 0) <=
            COMMITMENT_GAP_LINES,
      );
    const task = checked.tasks.find(({ evidence }) => evidence === named?.evidence);
    if (task && task.due === null) task.due = due;
  }
  for (const { text, status, evidence } of raw.questions) {
    if (status === "none") continue;
    if (status !== "open") {
      drop("status", unmarked(text));
      continue;
    }
    const found = grounded({ text, evidence });
    if (found === null) continue;
    if (asksQuestion(found.text, transcript)) checked.questions.push(plain(found));
    else drop("status", found.text);
  }
  return checked;
}
