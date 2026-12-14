import type { NumberedLine } from "./lines.ts";
import type { Evidence, LineRef, SpeakerId } from "./provider.ts";

export const UNASSIGNED = "Unassigned";

// "none" marks the one placeholder item a list must hold when the part has nothing for it.
export const decisionStatuses = ["final", "rejected", "open", "changed", "none"] as const;
export const taskStatuses = ["agreed", "moved", "dropped", "idea", "done", "none"] as const;
export const questionStatuses = ["open", "answered", "none"] as const;

/** One sentence of an item read from a recap, with the lines that first said it. */
export type Restated = { text: string; evidence: readonly LineRef[] };

/**
 * An item that passed the checks, with the lines it was said in. One the model read from the
 * closing recap also carries the recap line and each of its sentences, so the sentences that
 * repeat an earlier item can be told from the ones only the recap states.
 */
export type Found = {
  text: string;
  evidence: Evidence;
  recap?: { at: LineRef; sentences: readonly Restated[] };
  /** Gemma marked the decision as changed afterwards; `dropChanged` settles whether it was. */
  changed?: true;
  /** Found by the rulings read alone, after the parts were read. */
  ruling?: true;
};
export type FoundTask = Found & { owner: SpeakerId | null; due: string | null };

export type Checked = {
  decisions: readonly Found[];
  tasks: readonly FoundTask[];
  questions: readonly Found[];
};

type Entry<T> = T & { ref: string; part: number };
type Decision = Entry<Found>;
type Task = Entry<FoundTask>;

export type Ledger = {
  decisions: readonly Decision[];
  tasks: readonly Task[];
  questions: readonly Entry<Found>[];
  next: number;
};

export const emptyLedger: Ledger = { decisions: [], tasks: [], questions: [], next: 1 };

export const describeLedger = (
  { decisions, tasks, questions }: Ledger,
  label: (owner: SpeakerId | null) => string,
) =>
  [
    "Decisions:",
    ...decisions.map(({ text }) => `- ${text}`),
    "Tasks:",
    ...tasks.map(({ owner, text, due }) => `- ${label(owner)}: ${text}${due ? ` (${due})` : ""}`),
    "Open questions:",
    ...questions.map(({ text }) => `- ${text}`),
  ].join("\n");

/** A stretch of the meeting with what was decided in it, then what was taken on or left open, in the order said. */
export type Section = { start: LineRef; decisions: readonly string[]; others: readonly string[] };

/** More decisions than a 2 to 6 word heading can name, so the heading named the first one. */
const DECISIONS_PER_SECTION = 2;

/**
 * The items under the stretch each was first said in. A stretch where nothing was decided, taken
 * on or left open was small talk or an aside, and gets no section. A stretch with more decisions
 * than a heading names is cut at the longest pause between two of them.
 */
export function sections(
  { decisions, tasks, questions }: Ledger,
  lines: readonly NumberedLine[],
  cuts: readonly number[],
) {
  const index = new Map(lines.map(({ ref }, at) => [ref, at]));
  const said = <T extends { evidence: Evidence; text: string }>(items: readonly T[]) =>
    items
      .map(({ evidence: [ref], text }) => ({ at: index.get(ref)!, text }))
      .toSorted((a, b) => a.at - b.at);
  const decided = said(decisions);
  // A ruling found afterwards joins the section it was said in and does not cut it in two.
  const cutting = said(decisions.filter(({ ruling }) => !ruling));
  const others = said([...tasks, ...questions]);
  const split = (start: number, end: number): [number, number][] => {
    const inside = cutting.filter(({ at }) => at >= start && at < end).map(({ at }) => at);
    let cut: { at: number; pauseMs: number } | null = null;
    for (let next = 1; inside.length > DECISIONS_PER_SECTION && next < inside.length; next++) {
      for (let at = inside[next - 1]! + 1; at <= inside[next]!; at++) {
        const pauseMs = lines[at]!.startMs - lines[at - 1]!.startMs;
        if (cut === null || pauseMs > cut.pauseMs) cut = { at, pauseMs };
      }
    }
    return cut === null ? [[start, end]] : [...split(start, cut.at), ...split(cut.at, end)];
  };
  const bounds = [0, ...cuts, lines.length];
  return bounds.slice(1).flatMap((end, part) =>
    split(bounds[part]!, end).flatMap(([start, stop]): Section[] => {
      const within = (items: typeof decided) =>
        items.filter(({ at }) => at >= start && at < stop).map(({ text }) => text);
      const section = {
        start: lines[start]!.ref,
        decisions: within(decided),
        others: within(others),
      };
      return section.decisions.length + section.others.length === 0 ? [] : [section];
    }),
  );
}

/** Lower case without diacritics, so "Wysłać" and an ASR's "wyslac" are one word. */
export const fold = (text: string) =>
  text.toLocaleLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");

export const words = (text: string) => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];

const STOP_WORDS = new Set(
  (
    "a an and are as at be been being but by can could did do does for from had has have he her " +
    "him his i if in into is it its may me might must my no not now of on or our shall she should " +
    "so than that the their them then there these they this those to too up us was we were will " +
    "with would you your " +
    "albo ale bez by dla do i ich ja jak jako jego jej jest juz lub ma mamy my na nad nie o od on " +
    "ona oni oraz po pod przez przy sa sie ta tak takze te tego tej ten to ty tylko tym u w we wy " +
    "z za ze"
  ).split(" "),
);

const STEM_LENGTH = 6;

export const contentWords = (text: string, stem = STEM_LENGTH) =>
  new Set(
    words(text)
      .filter((word) => !STOP_WORDS.has(word))
      .map((word) => word.slice(0, stem)),
  );

const ENDING_LENGTH = 3;
const SHORTEST_STEM = 4;

/**
 * Polish changes the end of a word and English adds to it, so two words are one when they agree
 * on all but the last three letters: "umowę" and "umowy", "piątek" and "piątku", "send" and
 * "sending", but not "contract" and "contact". Six letters in common are enough for a long word.
 */
export function alike(a: string, b: string): boolean {
  const longer = Math.max(a.length, b.length);
  const needed = Math.min(STEM_LENGTH, Math.max(SHORTEST_STEM, longer - ENDING_LENGTH));
  return a === b || (Math.min(a.length, b.length) >= needed && a.startsWith(b.slice(0, needed)));
}

const keyWords = (text: string) => [
  ...new Set(words(text).filter((word) => !STOP_WORDS.has(word))),
];

/** How many words of the text with fewer are said in the other, and how many it has. */
export function sharedWords(a: string, b: string): { shared: number; of: number } {
  const [fewer, more] = [keyWords(a), keyWords(b)].toSorted((x, y) => x.length - y.length);
  return {
    shared: fewer!.filter((word) => more!.some((other) => alike(word, other))).length,
    of: fewer!.length,
  };
}

export function sameItem(a: string, b: string): boolean {
  const { shared, of } = sharedWords(a, b);
  return of >= 2 && shared === of;
}

/**
 * Two items that cite a common line are one item said twice when half of the shorter one's words
 * are in the other. A line alone is not enough: one recap line names several tasks.
 */
function sameCited(a: Found, b: Found): boolean {
  if (!a.evidence.some((ref) => b.evidence.includes(ref))) return false;
  const { shared, of } = sharedWords(a.text, b.text);
  return shared > 0 && shared * 2 >= of;
}

const MIN_SUBJECT_WORD_LENGTH = 5;

/** Speaker labels are left out: "Speaker 2" in two tasks does not make them one subject. */
const subjectWords = (text: string, labels: readonly string[]) =>
  new Set(
    words(labels.reduce((rest, label) => rest.replaceAll(label, " "), text)).filter(
      (word) => word.length >= MIN_SUBJECT_WORD_LENGTH || /\d/.test(word),
    ),
  );

const SHARED_SUBJECT_WORDS = 2;

export const MAX_EVIDENCE = 3;

const earliest = (a: readonly LineRef[], b: readonly LineRef[]) =>
  [...new Set([...a, ...b])].toSorted((x, y) => x - y).slice(0, MAX_EVIDENCE) as [
    LineRef,
    ...LineRef[],
  ];

function merge<T extends Decision | Task>(
  items: readonly T[],
  item: T,
  same: (earlier: T, later: T) => boolean,
): T[] {
  const at = items.findIndex((earlier) => same(earlier, item));
  if (at < 0) return [...items, item];
  const earlier = items[at]!;
  const fuller = contentWords(earlier.text).size > contentWords(item.text).size ? earlier : item;
  const other = fuller === item ? earlier : item;
  return items.with(at, {
    ...item,
    ...("due" in fuller && "due" in other && { due: fuller.due ?? other.due }),
    text: fuller.text,
    ref: earlier.ref,
    evidence: earliest(earlier.evidence, item.evidence),
  });
}

const JOINED_MAX_CHARS = 240;

/**
 * Two decisions read from the same single line are one decision in two sentences: "we move to the
 * new printer" and "the old lease is not renewed" on one line stand or fall together.
 */
const readTogether = (a: Found, b: Found) =>
  !a.recap &&
  !b.recap &&
  a.evidence.length === 1 &&
  b.evidence.length === 1 &&
  a.evidence[0] === b.evidence[0] &&
  a.text.length + b.text.length < JOINED_MAX_CHARS;

const sameFound = (a: Found, b: Found) => sameCited(a, b) || sameItem(a.text, b.text);
/** "So it's still open." "It's still open." Two questions read from lines that follow each other. */
const sameQuestion = (a: Found, b: Found) =>
  sameFound(a, b) ||
  (sharesWord(a.text, b.text) &&
    a.evidence.some((ref) => b.evidence.some((other) => Math.abs(ref - other) <= 1)));
// A recap item and an earlier one are compared sentence by sentence, in `dropRestated`.
const sameDecision = (a: Found, b: Found) => !a.recap === !b.recap && sameFound(a, b);
// A task under another owner is a hand-over or a second person's own task: the pair step decides.
const sameTask = (a: Task, b: Task) => a.owner === b.owner && sameFound(a, b);

export function applyPart(ledger: Ledger, part: number, checked: Checked): Ledger {
  let { decisions, tasks, questions, next } = ledger;
  for (const found of checked.decisions) {
    const decision = { ...found, ref: `D${next++}`, part };
    const at = decisions.findIndex((earlier) => sameDecision(earlier, decision));
    const beside = at < 0 ? decisions.findIndex((earlier) => readTogether(earlier, decision)) : -1;
    decisions =
      beside < 0
        ? merge(decisions, decision, sameDecision)
        : decisions.with(beside, {
            ...decisions[beside]!,
            text: `${decisions[beside]!.text} ${decision.text}`,
          });
  }
  for (const found of checked.tasks) {
    tasks = merge(tasks, { ...found, ref: `T${next++}`, part }, sameTask);
  }
  for (const found of checked.questions) {
    questions = merge(questions, { ...found, ref: `Q${next++}`, part }, sameQuestion);
  }
  return { decisions, tasks, questions, next };
}

/**
 * The decisions of a second read of the same lines that the first read does not have. One that
 * cites a line an item already cites, or says what one says, is that item again and is left out,
 * so the second read only adds.
 */
export function addDecisions(
  ledger: Ledger,
  found: readonly Decision[] | readonly Found[],
): Ledger {
  const decisions = [...ledger.decisions];
  let { next } = ledger;
  const has = (item: Found) =>
    [...decisions, ...ledger.tasks, ...ledger.questions].some(
      (earlier) =>
        earlier.evidence.some((ref) => item.evidence.includes(ref)) ||
        sameItem(earlier.text, item.text),
    );
  for (const item of found) {
    if (!has(item)) decisions.push({ ...item, ref: `D${next++}`, part: 1 });
  }
  return { ...ledger, decisions, next };
}

/** A question the meeting went on to settle is not open. */
export function dropSettledQuestions(ledger: Ledger): Ledger {
  return {
    ...ledger,
    questions: ledger.questions.filter(
      (question) => !ledger.decisions.some((decision) => sameFound(question, decision)),
    ),
  };
}

function names(subject: string, text: string): boolean {
  const [named, said] = [keyWords(subject), keyWords(text)];
  return named.length > 0 && named.every((word) => said.some((other) => alike(word, other)));
}

const SAME_MATTER_WORDS = 3;
/**
 * "Does the move come before or after the rent change?" already asks what the close calls "move
 * timing versus the rent change, open": three words in common, and half of the shorter one's.
 */
function asksSame(matter: string, question: string): boolean {
  const { shared, of } = sharedWords(matter, question);
  return shared >= SAME_MATTER_WORDS && shared * 2 >= of;
}

/** A decision cited this close before a matter is left open, or just after, is that matter. */
const OPEN_REACH_BEFORE = 10;
const OPEN_REACH_AFTER = 3;

/**
 * What the meeting says it leaves open is an open question, and what Gemma filed as decided around
 * that line on the same subject is not a decision. A question Gemma wrote there on the subject
 * stands for it, and so does one anywhere that names the whole subject; another that shares a word
 * with it ("room booking" for "room layout") is another question. Only a question the meeting
 * parked stays or stands for a matter: of the 19 in the fixtures that were not parked, 18 were
 * answered within a few lines, became a task, or were an aside. One of those asked how far along
 * the thing was whose plan the meeting left open ten lines later, and stood in for that matter.
 */
export function keepOpen(
  ledger: Ledger,
  leftOpen: readonly (Found & { subject: string })[],
  parked: (question: Found) => boolean,
): Ledger {
  const on = ({ subject, evidence }: Found & { subject: string }, item: Found) =>
    sharesWord(subject, item.text) &&
    evidence.some((line) =>
      item.evidence.some(
        (ref) => ref >= line - OPEN_REACH_BEFORE && ref <= line + OPEN_REACH_AFTER,
      ),
    );
  const undecided = (decision: Found) => leftOpen.some((matter) => on(matter, decision));
  const kept = ledger.questions.filter(parked);
  const asked = (matter: Found & { subject: string }) =>
    kept.some(
      (question) =>
        on(matter, question) ||
        names(matter.subject, question.text) ||
        asksSame(matter.text, question.text),
    );
  let { next } = ledger;
  return {
    ...ledger,
    decisions: ledger.decisions.filter((decision) => !undecided(decision)),
    questions: [
      ...kept,
      ...leftOpen
        .filter((matter) => !asked(matter))
        .map(({ text, evidence }) => ({ text, evidence, ref: `Q${next++}`, part: 0 })),
    ],
    next,
  };
}

/** A task opens with its verb: "Call Odeta" and "Call Odeta tomorrow about the plan". */
function sameAction(a: string, b: string): boolean {
  const [verb, other] = [keyWords(a)[0], keyWords(b)[0]];
  return (
    verb !== undefined &&
    other !== undefined &&
    alike(verb, other) &&
    sharedWords(a, b).shared >= SHARED_SUBJECT_WORDS
  );
}

const lastCited = (item: Found) => item.evidence.at(-1)!;

const saidAt = (decision: Decision) => decision.recap?.at ?? decision.evidence[0];

/** "Catering." before the sentences on catering names their subject and states nothing. */
const isHeading = (sentence: string) => keyWords(sentence).length < 2;

/**
 * A closing recap says again what the meeting settled, several outcomes to a line, and Gemma copies
 * the line as one decision. Asked whether that line and an earlier decision were the same, it said
 * yes to two different ones in turn and both carriers of a decision were dropped. So code compares:
 * a recap sentence whose words and numbers an earlier decision states is a repeat, and the earlier
 * decision keeps its place and its lines. What is left of the recap item is what only the recap
 * states, such as a date it moves. When all that is left names what the meeting turned down ("We're
 * not going with the caterer."), nothing is.
 */
export function dropRestated(
  ledger: Ledger,
  states: (decision: string, sentence: string) => boolean,
  turnsDown: (sentence: string) => boolean = () => false,
): Ledger {
  const repeats = (sentence: string, earlier: Decision) => {
    const said = keyWords(sentence);
    const stated = keyWords(earlier.text);
    const shared = said.filter((word) => stated.some((other) => alike(word, other))).length;
    return shared >= Math.max(2, said.length / 2) && states(earlier.text, sentence);
  };
  let decisions = ledger.decisions;
  for (const { ref } of ledger.decisions.toSorted((a, b) => saidAt(a) - saidAt(b))) {
    const decision = decisions.find((kept) => kept.ref === ref)!;
    if (!decision.recap) continue;
    const earlier = decisions.filter((other) => saidAt(other) < saidAt(decision));
    const { sentences } = decision.recap;
    const kept = sentences.filter(
      ({ text }) => isHeading(text) || !earlier.some((other) => repeats(text, other)),
    );
    const stated = kept.filter(({ text }) => !isHeading(text));
    const trimmed = kept.length < sentences.length;
    if (stated.length === 0 || (trimmed && stated.every(({ text }) => turnsDown(text)))) {
      decisions = decisions.filter((other) => other.ref !== ref);
    } else if (trimmed) {
      decisions = decisions.map((other) =>
        other.ref === ref
          ? {
              ...decision,
              text: kept.map(({ text }) => text).join(" "),
              evidence: earliest(
                stated[0]!.evidence,
                stated.flatMap(({ evidence }) => evidence),
              ),
              recap: { ...decision.recap!, sentences: kept },
            }
          : other,
      );
    }
  }
  return { ...ledger, decisions };
}

const RECAP_TASKS = 2;
const RECAP_WORDS = 4;
const RECAP_SHARE = 2 / 3;
const MIN_RECAP_LETTERS = 3;

/**
 * "So: the banner and the flyers, I check and print, and I'll ring Odeta." A speaker who sums up at
 * the end promises again what the tasks before already hold, and Gemma writes the line as one more
 * task. A task from the close of the meeting, with no deadline of its own, that mostly says the
 * words of two or more earlier tasks is that recap.
 */
const recapWords = (task: Task) =>
  keyWords(task.text).filter((word) => word.length >= MIN_RECAP_LETTERS);

export function dropRecapped(ledger: Ledger, closes: (task: FoundTask) => boolean): Ledger {
  const tasks = ledger.tasks.filter((task) => {
    if (task.due || !closes(task)) return true;
    const told = recapWords(task);
    const shared = ledger.tasks
      .filter((other) => lastCited(other) < task.evidence[0]!)
      .map((other) =>
        told.filter((word) => recapWords(other).some((earlier) => alike(word, earlier))),
      );
    return !(
      told.length >= RECAP_WORDS &&
      shared.filter((common) => common.length >= 2).length >= RECAP_TASKS &&
      new Set(shared.flat()).size >= told.length * RECAP_SHARE
    );
  });
  return { ...ledger, tasks };
}

export const sharesWord = (a: string, b: string) => sharedWords(a, b).shared > 0;

/**
 * One task said again under another owner was handed over, and the later owner has it. Where the
 * later owner says so ("I'll ring him, not you"), `takesOver`, the same verb on one shared word is
 * enough: a hand-over mostly says "him" and "it", while one word alone is shared by any two tasks
 * about one client. Asked whether two such tasks were one, Gemma also said yes to a report for a
 * client and a call to him, so the words decide. Where they also name what they take ("Let me take
 * the brochure"), a task on that under the first owner is the one handed over, whatever verb the
 * two were written with. `takesOver` gives what the later owner names, or null.
 */
export function dropHandedOver(
  ledger: Ledger,
  takesOver: (later: Task, earlier: Task) => string | null = () => null,
): Ledger {
  const handedOver = (task: Task, later: Task) => {
    const taken = takesOver(later, task);
    return (
      taken !== null &&
      (sameAction(task.text, later.text) ||
        (sharesWord(taken, task.text) &&
          sharedWords(task.text, later.text).shared >= SHARED_SUBJECT_WORDS))
    );
  };
  return {
    ...ledger,
    tasks: ledger.tasks.filter(
      (task) =>
        !ledger.tasks.some(
          (later) =>
            later.owner !== task.owner &&
            lastCited(later) > lastCited(task) &&
            (sameItem(task.text, later.text) || handedOver(task, later)),
        ),
    ),
  };
}

/**
 * A task goes to whoever took it over in a line no task was read from: with nothing read there, no
 * later task can replace it, and it would stay with its first owner.
 */
export function handOver(
  ledger: Ledger,
  takenOverAt: (task: Task) => { ref: LineRef; owner: SpeakerId } | null,
): Ledger {
  return {
    ...ledger,
    tasks: ledger.tasks.map((task) => {
      const taken = takenOverAt(task);
      if (taken === null || ledger.tasks.some(({ evidence }) => evidence.includes(taken.ref)))
        return task;
      const [first, ...rest] = [...task.evidence, taken.ref].slice(-MAX_EVIDENCE);
      return { ...task, owner: taken.owner, evidence: [first!, ...rest] };
    }),
  };
}

/** A decision whose date a later decision on the same subject moved no longer holds. */
export function dropMoved(
  ledger: Ledger,
  moves: (earlier: string, later: string) => boolean,
  labels: readonly string[] = [],
  namesDate: (word: string) => boolean = () => false,
): Ledger {
  const shared = (a: string, b: string) => {
    const subjects = subjectWords(b, labels);
    return [...subjectWords(a, labels)].filter((word) => subjects.has(word) && !namesDate(word))
      .length;
  };
  return {
    ...ledger,
    decisions: ledger.decisions.filter(
      (decision) =>
        !ledger.decisions.some(
          (later) =>
            lastCited(later) > lastCited(decision) &&
            // Two lines of the closing recap tell two matters, each with its own date.
            !(decision.recap && later.recap) &&
            shared(decision.text, later.text) >= SHARED_SUBJECT_WORDS &&
            moves(decision.text, later.text),
        ),
    ),
  };
}

const REVISED_SUBJECT_WORDS = 3;

/**
 * A plan decided again is the later telling: "Stage one is the north and east blocks." and, at the
 * end, "Finally: stage one is the south block and the north one." Two decisions on one subject
 * mostly add to each other, so the later one has to say that it revises, `revises`, and share
 * three words of its subject with the earlier.
 */
export function dropRevised(
  ledger: Ledger,
  revises: (later: Found) => boolean,
  labels: readonly string[] = [],
  namesDate: (word: string) => boolean = () => false,
): Ledger {
  const shared = (a: string, b: string) => {
    const subjects = [...subjectWords(b, labels)];
    return [...subjectWords(a, labels)].filter(
      (word) => !namesDate(word) && subjects.some((other) => alike(word, other)),
    ).length;
  };
  return {
    ...ledger,
    decisions: ledger.decisions.filter(
      (decision) =>
        !ledger.decisions.some(
          (later) =>
            later.evidence[0] > lastCited(decision) &&
            // A ruling is one line told in a few words; the decision before it tells the plan.
            !later.ruling &&
            !(decision.recap && later.recap) &&
            shared(decision.text, later.text) >= REVISED_SUBJECT_WORDS &&
            revises(later),
        ),
    ),
  };
}

/**
 * Gemma marks as "changed" both the decision the meeting went on to change and the one that changes
 * it ("The fair moves to the fourth, not the second"). The first has another decision on its
 * subject at the same line or after it, and goes; the second is the last word and stays.
 */
export function dropChanged(ledger: Ledger, labels: readonly string[] = []): Ledger {
  const sharesSubject = (a: string, b: string) => {
    const subjects = [...subjectWords(b, labels)];
    return [...subjectWords(a, labels)].some((word) =>
      subjects.some((other) => alike(word, other)),
    );
  };
  return {
    ...ledger,
    decisions: ledger.decisions.filter(
      (decision) =>
        !decision.changed ||
        !ledger.decisions.some(
          (other) =>
            other !== decision &&
            !other.changed &&
            lastCited(other) >= lastCited(decision) &&
            sharesSubject(decision.text, other.text),
        ),
    ),
  };
}

/**
 * What the meeting called off and later put back on is on. One shared word is enough here, since
 * the two say opposite things about it: "No picnic this year." and "The picnic is back on."
 */
export function dropPutBackOn(
  ledger: Ledger,
  putsBackOn: (earlier: Decision, later: Decision) => boolean,
  labels: readonly string[] = [],
): Ledger {
  const sharesSubject = (a: string, b: string) => {
    const subjects = [...subjectWords(b, labels)];
    return [...subjectWords(a, labels)].some((word) =>
      subjects.some((other) => alike(word, other)),
    );
  };
  return {
    ...ledger,
    decisions: ledger.decisions.filter(
      (decision) =>
        !ledger.decisions.some(
          (later) =>
            lastCited(later) > lastCited(decision) &&
            sharesSubject(decision.text, later.text) &&
            putsBackOn(decision, later),
        ),
    ),
  };
}

type Item = Decision | Task;

export type Pair = {
  id: string;
  earlier: Item;
  later: Item;
  dropOnYes: Item;
};

// Each pair is a model step of about 1.5 s; 40 of them took a minute of the 90 minute fixture.
const MAX_PAIRS = 10;

const owner = (item: Item) => ("owner" in item ? item.owner : null);
const due = (item: Item) => "due" in item && (item.due ?? "") !== "";

function pairOf(earlier: Item, later: Item, labels: readonly string[]): Omit<Pair, "id"> | null {
  const subjects = subjectWords(later.text, labels);
  const shared = [...subjectWords(earlier.text, labels)].filter((word) =>
    [...subjects].some((other) => alike(word, other)),
  );
  if (shared.length < SHARED_SUBJECT_WORDS) return null;
  // What a recap item repeats is settled by `dropRestated`.
  if (earlier.recap || later.recap) return null;
  // Two owners' tasks are settled by `dropHandedOver`.
  if (owner(earlier) !== owner(later)) return null;
  // Of one task said twice, the telling with the deadline stays; otherwise the fuller one.
  const [dated, alsoDated] = [due(earlier), due(later)];
  const keepsEarlier =
    dated === alsoDated ? contentWords(earlier.text).size >= contentWords(later.text).size : dated;
  return { earlier, later, dropOnYes: keepsEarlier ? later : earlier };
}

/** Pairs in the order the items were said, by the last line each cites. */
const of = (items: readonly Item[], labels: readonly string[]) =>
  items
    .toSorted((a, b) => lastCited(a) - lastCited(b))
    .flatMap((later, at, said) =>
      said.slice(0, at).flatMap((earlier) => pairOf(earlier, later, labels) ?? []),
    );

/** `spent` is how many of the pair questions another step of the run has already used up. */
export function candidatePairs(
  { decisions, tasks }: Ledger,
  labels: readonly string[] = [],
  spent = 0,
): Pair[] {
  return [...of(decisions, labels), ...of(tasks, labels)]
    .slice(0, Math.max(0, MAX_PAIRS - spent))
    .map((pair, index) => Object.assign(pair, { id: `P${index + 1}` }));
}

const citedAt = <T extends Found>(item: T, evidence: Evidence | undefined): T =>
  evidence ? { ...item, evidence } : item;

/**
 * Gemma's "yes" behaves like "contains", and it said yes to a recap line against the decision
 * it repeats and again against a different decision, so both wordings of the first went. An
 * item kept by one answer therefore stands for the one it replaced and is not dropped by
 * another, and an answer whose kept item is already gone drops nothing.
 */
export function dropConfirmed(
  ledger: Ledger,
  pairs: readonly Pair[],
  confirmed: ReadonlySet<string>,
): Ledger {
  const dropped = new Set<string>();
  const kept = new Map<string, Evidence>();
  for (const { id, earlier, later, dropOnYes } of pairs) {
    if (!confirmed.has(id)) continue;
    const stays = dropOnYes === earlier ? later : earlier;
    if (dropped.has(stays.ref) || kept.has(dropOnYes.ref)) continue;
    dropped.add(dropOnYes.ref);
    // The wording that stays may be the later one; the item was still first said earlier. Its
    // own lines stay cited: Gemma also says yes to the discussion that led up to a decision.
    const own = kept.get(stays.ref) ?? stays.evidence;
    const first = Math.min(...dropOnYes.evidence);
    kept.set(stays.ref, first < own[0] ? [first, ...own.slice(0, MAX_EVIDENCE - 1)] : own);
  }
  const cited = <T extends Decision | Task>(items: readonly T[]) =>
    items.filter(({ ref }) => !dropped.has(ref)).map((item) => citedAt(item, kept.get(item.ref)));
  return { ...ledger, decisions: cited(ledger.decisions), tasks: cited(ledger.tasks) };
}
