import type {
  Attendee,
  NameReason,
  PersonId,
  Segment,
  Speaker,
  SpeakerId,
  SpeakerName,
} from "../shared/meetings.ts";
import { fold, givenForms, isPolishName, isVocativeOnly } from "./speaker-names-pl.ts";

type Token = { raw: string; key: string; bare: string };
type Line = {
  voice: SpeakerId | "mic" | null;
  startMs: number;
  endMs: number;
  tokens: readonly Token[];
};
/** A line said by a cluster, the only voice evidence can name. */
type ClusterLine = Line & { voice: SpeakerId };
type Span = { start: number; end: number };

/**
 * Someone a speaker can be named after: an attendee, or a name a speaker introduced themselves
 * with. `forms` are the folded first-name forms that refer to them, vocatives included.
 * `initial` marks an email-only attendee whose first name is not known yet.
 */
type Person = {
  id: PersonId;
  name: string;
  forms: ReadonlySet<string>;
  surname: string | null;
  initial: string | null;
};

/** `cap` bounds the total one kind of evidence adds to a speaker and person. */
const EVIDENCE = {
  introduced: { weight: 4, cap: 4, reason: "introduced" },
  claimed: { weight: 2, cap: 4, reason: "introduced" },
  addressed: { weight: 2, cap: 4, reason: "addressed" },
  thanked: { weight: 1, cap: 2, reason: "thanked" },
  greeted: { weight: 1, cap: 2, reason: "addressed" },
  lastAttendee: { weight: 1.5, cap: 1.5, reason: "attendee" },
  /** The voice matched a remembered person's past the auto cutoff and lead. */
  heard: { weight: 4, cap: 4, reason: "voice" },
  /** The voice resembles a remembered person's, too little to name them alone. */
  soundsLike: { weight: 2, cap: 2, reason: "voice" },
  /** The introduction opened what the voice says, so it does not set up a demo, quote or caveat. */
  opened: { weight: 0, cap: 0, reason: null },
  /** Asked by name, but the reply talks about that person, so it only argues against other names. */
  asked: { weight: 0, cap: 0, reason: null },
  callsThem: { weight: -2, cap: -4, reason: null },
  mentionsThem: { weight: -1, cap: -2, reason: null },
} as const satisfies Record<
  string,
  { weight: number; cap: number; reason: NameReason["kind"] | null }
>;
type Evidence = {
  speaker: SpeakerId;
  person: PersonId;
  kind: keyof typeof EVIDENCE;
  /** One over the number of people a name could mean. */
  share: number;
  /** Who said the name; null for what the calendar or a voice says. */
  by: Line["voice"];
  atMs: number | null;
};

const AUTO_SCORE = 4;
const AUTO_LEAD = 2;
const SUGGEST_SCORE = 2;
/** How long a reply can take and still answer the turn before it. */
const MAX_GAP_MS = 4000;

const FILLERS = new Set(["uh", "um", "uhm", "er", "erm", "eh", "ee", "eee", "yyy", "hmm", "mhm"]);
const SENTENCE_ENDS = new Set([".", "!", "?", ";"]);
const THANKS = new Set(["thanks", "thank", "thx", "cheers", "dzieki", "dziekuje", "dziekujemy"]);
const GREETINGS = new Set(["hi", "hey", "hello", "welcome", "czesc", "hej", "witaj", "witam"]);
/** Words that can stand between the start of a clause and a name said to someone. */
const LEAD_INS = new Set([
  ...THANKS,
  ...GREETINGS,
  "you",
  "and",
  "so",
  "oh",
  "ok",
  "okay",
  "okej",
  "a",
  "i",
  "no",
  "to",
  "dzien",
  "dobry",
]);
/** Words that may follow an introduced name in the same clause. */
const AFTER_NAME = new Set("from with z ze again znowu ponownie".split(" "));
const REPORTED = new Set(["ze", "that"]);
const NEGATIONS = new Set(["not", "nie"]);
/**
 * A cue after one of these in its sentence quotes someone else ("powiedziała mi: jestem Ewa", "he's
 * like, I'm Mark") or imagines being them ("If I'm Priya…").
 */
const REPORTING = new Set(
  `powiedzial powiedziala mowil mowila mowi mowie powiada odpowiada napisal napisala pisal pisala
  pisze zapytal zapytala pyta said says told wrote asked like type typing wpisz wpisujesz wpisuje
  if jesli jezeli gdyby gdybym suppose imagine pretend zalozmy wyobraz say powiedzmy demo scenario
  scenariuszu think thinks thought mysli mysla myslal myslala uwaza uwazaja`.split(/\s+/),
);
/**
 * After one of these anywhere earlier in the line, or in the speaker's line before, the speaker
 * reads out or acts someone else's words.
 */
const READING = new Set(
  `czytam czyta przeczytam odczytam cytuje cytat glosowa glosowej czat czacie wiadomosc mail maila
  mailu pusze puszcze odtworze nagranie scenka scenke scence scenki zagrajmy odegrajmy udawajmy
  udajmy udaje read reading quote quoting voicemail recording play playing roleplay slide slides
  slajd slajdzie chat message email`.split(/\s+/),
);
const ACTING = new Set(
  "scenka scenke scence scenki scenkach roleplay roleplayu odgrywamy zagrajmy odegrajmy udawajmy".split(
    " ",
  ),
);
/** These may go on after an introduced name in the same breath: "I'm Anna and I run design". */
const GOES_ON = new Set("and i oraz".split(" "));
const SELF = new Set("i i'm i'll i've i'd my ja mam jestem moj moja".split(" "));
/** A strong cue that can also mean "I'm here" ("Jestem, Marta", "I am, Anna"). */
const PRESENT = new Set(["i am", "jestem"]);
/** In a full name's sentence these hand the floor to that person: "Tomasz Kowalski, zapraszam". */
const INVITING = new Set(
  "zapraszam prosze please go ahead over floor kolej twoja twoj you your present".split(" "),
);
/** Right after an introduced name, these present someone else: "This is Ewa. She will…". */
const THIRD_PERSON = new Set(["she", "he", "they", "who", "ona", "on", "oni", "ktory", "ktora"]);
/** Calls to the whole room, which announce someone: "Everyone, this is Anna", "Moi drodzy". */
const ROOM = new Set(
  "everyone everybody all guys folks team sluchajcie wszyscy kochani drodzy panstwo".split(" "),
);
/** Greeting the room before a weak cue opens a self-introduction: "Good morning everyone". */
const SALUTES = new Set([...GREETINGS, "morning", "afternoon", "dobry", "sorry"]);
/** A turn that opens with only these may still open with an introduction: "Sorry, I dropped. I'm Tom." */
const OPENERS = new Set([
  ...SALUTES,
  ...ROOM,
  ..."good dzien all wszystkim i i'm dropped back przepraszam wrocilem wrocilam".split(" "),
]);
/** Anywhere in a turn, these welcome someone the speaker presents: "Please welcome…", "z nami". */
const WELCOMING = [
  "please welcome",
  "welcome aboard",
  "welcome to the team",
  "say hi",
  "please meet",
  "meet our",
  "with us",
  "joining us",
  "our new",
  "my new",
  "przywitajcie",
  "powitajcie",
  "poznajcie",
  "z nami",
  "do nas",
  "nasz nowy",
  "nasza nowa",
];
/** Later in a weak cue's sentence these refer to the person named, so the speaker presents them. */
const REFERS_BACK = new Set(
  "he she it its him her his they them jej jego niego niej nim nia".split(" "),
);
/** Right after a name, these Polish third-person verbs say what that person does: "tu Ania chce…". */
const DOES = new Set("chce ma powie pokaze opowie doda przedstawi poprowadzi dolaczy".split(" "));
/**
 * A reply opening with one of these answers for the person called: they have not done it yet
 * ("Jeszcze nie"), the speaker stands in for them ("w imieniu Tomka"), or they are away ("Tomka nie
 * ma.", unlike "Nie ma problemu").
 */
const PENDING = [
  "w imieniu",
  "on behalf",
  "nie ma .",
  "nie ma ,",
  "nie ma !",
  "not yet",
  "still not",
  "still nothing",
  "jeszcze nie",
  "dalej nie",
  "nadal nie",
  "wciaz nie",
  "out sick",
  "on vacation",
  "on leave",
  "off today",
  "na urlopie",
  "na zwolnieniu",
  "chory",
  "chora",
];
/** Before a role these say who someone is to the speaker: "Anna, our new designer". */
const OURS = new Set("our nasz nasza nasi".split(" "));
const ROLE = new Set([...OURS, "my", "moj", "moja"]);
/** Opening the clause after a name's appositive, these go on about that person. */
const SUBJECTS = new Set(["she", "he", "ona", "on"]);
/** A reply that opens with one of these talks about the person called, not as them. */
const ABSENT = new Set("niego go jego mu nim ona jej niej nia he she him her his hers".split(" "));
/** In a short question these ask whether someone is here: "Ewa, you there?", "Jesteś już?". */
const PRESENCE = new Set(
  "there here us hear jest jestes jestescie slyszysz slychac dolaczyl dolaczyla".split(" "),
);
/** After "on" these ask whether someone is connected: "you on?", "on the call?", "on yet?". */
const ONLINE = new Set(["?", "the", "yet", "mute"]);
/** A reply with one of these is Polish, so "on" in it is "he": "Myślę, że on to zrobi". */
const POLISH = new Set(
  "ze sie nie tak jest ale bo mi mnie juz jeszcze wiec czy chyba moze".split(" "),
);
/** Before these a vocative form is the locative it shares its ending with ("o Tomku"). */
const LOCATIVE = new Set(["o", "w", "we", "na", "po", "przy"]);

type Cue = { words: readonly string[]; name: "after" | "before"; weak: boolean };
const cues = (phrases: string[], name: Cue["name"], weak: boolean) =>
  phrases.map((phrase): Cue => ({ words: phrase.split(" "), name, weak }));
/**
 * Phrases a speaker introduces themselves with. A weak one ("tu", "this is", "here") is also an
 * ordinary phrase, so it counts only when it opens a clause and the name closes it.
 */
const CUES = [
  ...cues(
    ["i'm", "i am", "my name is", "my name's", "jestem", "nazywam sie", "mam na imie"],
    "after",
    false,
  ),
  ...cues(["this is", "tu", "tutaj", "mowi", "z tej strony"], "after", true),
  ...cues(["here", "z tej strony"], "before", true),
];

const TOKEN = /[\p{L}\p{N}]+(?:['’]\p{L}+)*|[,.!?;:–—]/gu;

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (const [raw] of text.matchAll(TOKEN)) {
    const key = fold(raw)
      .replace(/’/g, "'")
      .replace(/[–—]/, ",");
    if (FILLERS.has(key) || (key === "," && tokens.at(-1)?.key === ",")) continue;
    tokens.push({ raw, key, bare: key.replace(/'s$/, "").replace(/'/g, "") });
  }
  return tokens;
}

const isWord = (token: Token | undefined): token is Token =>
  token !== undefined && /[\p{L}\p{N}]/u.test(token.key);
const possessive = (token: Token) => token.key.endsWith("'s");
/** The word before any contraction: "she'll" is "she". */
const head = (token: Token) => token.key.replace(/'.*/, "");
const capitalized = (token: Token) =>
  /^\p{Lu}\p{Ll}+(?:['’](?:\p{Lu}\p{Ll}+|s))?$/u.test(token.raw);
const titleCase = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
/** ASR capitalizes names but may lowercase Polish ones, so "I'm frank" never names a Frank. */
const nameShaped = (token: Token | undefined): token is Token =>
  isWord(token) && (capitalized(token) || isPolishName(token.bare));

function opensClause(tokens: readonly Token[], index: number): boolean {
  let before = index - 1;
  while (before >= 0 && LEAD_INS.has(tokens[before]!.key)) before--;
  return !isWord(tokens[before]);
}

function isVocative(
  tokens: readonly Token[],
  { start, end }: Span,
  isName: (token: Token | undefined) => boolean,
): boolean {
  const listed =
    (tokens[start - 1]?.key === "," && isName(tokens[start - 2])) ||
    (tokens[end]?.key === "," && isName(tokens[end + 1]));
  return (
    opensClause(tokens, start) && !isWord(tokens[end]) && !listed && !possessive(tokens[start]!)
  );
}

/**
 * Whether a name is said to someone rather than about them. A form only ever used to call someone
 * calls them wherever it stands ("Co sądzisz Tomku?"), unless a preposition makes it a locative
 * ("o Tomku"); lowercase it may be an ordinary word ("ago"). Nobody calls someone by a full name.
 */
function calls(
  tokens: readonly Token[],
  span: Span,
  isName: (token: Token | undefined) => boolean,
): boolean {
  if (span.end - span.start > 1) return false;
  const token = tokens[span.start]!;
  if (!isVocativeOnly(token.bare) || !capitalized(token)) return isVocative(tokens, span, isName);
  return !tokens
    .slice(Math.max(span.start - 2, 0), span.start)
    .some(({ key }) => LOCATIVE.has(key));
}

function sentenceStart(tokens: readonly Token[], index: number): number {
  let start = index;
  while (start > 0 && !SENTENCE_ENDS.has(tokens[start - 1]!.key)) start--;
  return start;
}

function sentenceEnd(tokens: readonly Token[], index: number): number {
  let end = index;
  while (end < tokens.length && !SENTENCE_ENDS.has(tokens[end]!.key)) end++;
  return end;
}

const knownName = (people: readonly Person[], token: Token | undefined) =>
  isWord(token) && (isPolishName(token.bare) || people.some(({ forms }) => forms.has(token.bare)));

function matchAt(tokens: readonly Token[], index: number, people: readonly Person[]) {
  const token = tokens[index];
  if (!nameShaped(token)) return null;
  const given = people.filter(({ forms }) => forms.has(token.bare));
  if (given.length === 0) return null;
  const next = tokens[index + 1];
  const full = isWord(next) ? given.filter(({ surname }) => surname === next.bare) : [];
  return full.length > 0
    ? { start: index, end: index + 2, people: full }
    : { start: index, end: index + 1, people: given };
}

function neighbor(lines: readonly Line[], index: number, step: 1 | -1): ClusterLine | null {
  let edge = lines[index]!;
  for (let other = index + step; other >= 0 && other < lines.length; other += step) {
    const line = lines[other]!;
    if (line.voice === null) continue;
    if (line.voice === edge.voice) {
      edge = line;
      continue;
    }
    const gap = step === 1 ? line.startMs - edge.endMs : edge.startMs - line.endMs;
    return gap <= MAX_GAP_MS && line.voice !== "mic" ? { ...line, voice: line.voice } : null;
  }
  return null;
}

/**
 * Who a name called in a line is said to. A question goes to whoever answers it; anything else
 * could point back or forward, so it counts only when the voice before and after is the same. A
 * reply that opens by talking about the person called ("zacznijmy bez niego", "Yeah. Tom's laptop
 * died") is not from them.
 */
/** Anyone may answer whether someone is here, so the answer says nothing about who they are. */
function checksPresence(tokens: readonly Token[]): boolean {
  return tokens.some((token, index) => {
    if (token.key !== "?") return false;
    const words = tokens.slice(sentenceStart(tokens, index), index).filter(isWord);
    const online = words.some(
      ({ key }, at) => key === "on" && ONLINE.has(words[at + 1]?.key ?? "?"),
    );
    return words.length <= 6 && (online || words.some((word) => PRESENCE.has(head(word))));
  });
}

function askedNext(lines: readonly Line[], line: number, { end }: Span): ClusterLine | null {
  const { tokens } = lines[line]!;
  const next = neighbor(lines, line, 1);
  if (!next || checksPresence(tokens)) return null;
  // Only a question asks someone by name: "Canadian, nice." between two of their turns does not.
  return tokens[sentenceEnd(tokens, end)]?.key === "?" ? next : null;
}

/** Whether a reply talks about the person just asked, as someone answering for them would. */
function answersFor(next: ClusterLine, people: readonly Person[]): boolean {
  const first = sentenceEnd(next.tokens, 0);
  const nod = next.tokens.slice(0, first).filter(isWord).length <= 1;
  const opening = next.tokens.slice(0, nod ? sentenceEnd(next.tokens, first + 1) : first);
  // "On" is "he" only in a Polish reply; in English it is "we wait on the vendor".
  const polish = opening.some(({ raw, key }) => /[ąćęłńóśźż]/iu.test(raw) || POLISH.has(key));
  const aboutThem = (token: Token) =>
    ABSENT.has(head(token)) ||
    (polish && token.key === "on") ||
    (nameShaped(token) && people.some(({ forms }) => forms.has(token.bare)));
  const said = ` ${opening.map(({ key }) => key).join(" ")} . `;
  return PENDING.some((phrase) => said.includes(` ${phrase} `)) || opening.some(aboutThem);
}

function attendeePerson({ name, email }: Attendee): Person {
  const id = (
    email ? `email:${email.trim().toLowerCase()}` : `name:${fold(name.trim())}`
  ) as PersonId;
  const words = name.trim().split(/\s+/);
  if (!name.includes("@"))
    return {
      id,
      name: name.trim(),
      forms: new Set(givenForms(words[0]!)),
      surname: words.length > 1 ? (tokenize(words.at(-1)!)[0]?.bare ?? null) : null,
      initial: null,
    };
  const parts = (email ?? name)
    .split("@")[0]!
    .split(/[._-]+/)
    .filter(Boolean);
  const [first = "", ...rest] = parts;
  return {
    id,
    name: parts
      .map((part) => (part.length === 1 ? `${part.toUpperCase()}.` : titleCase(part)))
      .join(" "),
    forms: new Set(first.length > 1 ? givenForms(first) : []),
    surname: rest.length > 0 ? fold(rest.at(-1)!) : null,
    initial: first.length === 1 ? fold(first) : null,
  };
}

/** A remembered person whose voice matched one of this meeting's speakers (from voice-match). */
export type HeardVoice = {
  speakerId: SpeakerId;
  person: { id: PersonId; name: string; aliases: readonly string[] };
  confident: boolean;
};
type Remembered = HeardVoice["person"];

const rememberedPerson = ({ id, name }: Remembered): Person => ({
  ...attendeePerson({ name, email: null }),
  id,
});

/**
 * An attendee whose email or full name is a remembered person's name or alias is that person, so
 * the calendar, what is said and the voice all back one id and the name the user gave them.
 */
function attendeeOrRemembered(attendee: Attendee, remembered: readonly Remembered[]): Person {
  const invited = attendeePerson(attendee);
  const keys = new Set(
    [attendee.email, attendee.name].flatMap((key) => (key?.trim() ? [fold(key.trim())] : [])),
  );
  const same = remembered.filter(({ name, aliases }) =>
    [name, ...aliases].some((key) => keys.has(fold(key.trim()))),
  );
  if (same.length !== 1) return invited;
  const person = rememberedPerson(same[0]!);
  const forms = new Set([...person.forms, ...invited.forms]);
  return {
    ...person,
    forms,
    surname: person.surname ?? invited.surname,
    initial: forms.size > 0 ? null : (person.initial ?? invited.initial),
  };
}

const givenLike = (token: Token | undefined): token is Token =>
  nameShaped(token) && !possessive(token);

/** Whether an introduced name ends its clause, unless it starts reported speech ("…, że", "…:"). */
function closesClause(tokens: readonly Token[], index: number): boolean {
  const token = tokens[index];
  const reported =
    token?.key === ":" || (token?.key === "," && REPORTED.has(tokens[index + 1]?.key ?? ""));
  return isWord(token) ? AFTER_NAME.has(token.key) : !reported;
}

/** Whether a strong cue's name goes on as the speaker: "I'm Anna and I run design". */
const goesOn = (tokens: readonly Token[], index: number) => {
  const next = tokens[index + 1];
  return (
    GOES_ON.has(tokens[index]?.key ?? "") &&
    isWord(next) &&
    (SELF.has(next.key) || /\p{L}[ęm]$/u.test(next.raw)) &&
    !nameShaped(next)
  );
};

/**
 * A cue that is denied ("nie jestem", "I'm not") or quotes someone else does not introduce,
 * including a quote the speaker's line before leads into ("He literally said," / "I'm Tom…").
 */
function disowned(
  tokens: readonly Token[],
  index: number,
  after: number,
  before: readonly Token[],
): boolean {
  const negated = [tokens[index - 1], tokens[after]].some((token) =>
    NEGATIONS.has(token?.key ?? ""),
  );
  const lead = before.slice(sentenceStart(before, Math.max(before.length - 1, 0)));
  const quoted =
    tokens.slice(0, index).some(({ key }) => key === ":" || READING.has(key)) ||
    tokens.slice(sentenceStart(tokens, index), index).some(({ key }) => REPORTING.has(key)) ||
    before.some(({ key }) => READING.has(key)) ||
    lead.some(({ key }) => REPORTING.has(key));
  return negated || quoted;
}

const aside = (tokens: readonly Token[], end: number) => {
  const next = tokens.find((token, index) => index >= end && isWord(token));
  return next !== undefined && THIRD_PERSON.has(head(next));
};

/**
 * Whether a weak cue from `start` to `end` presents someone else: it follows a call to the room
 * ("Team, this is Anna", unlike "Hi everyone, this is Anna"), the turn welcomes them ("Please welcome
 * our new designer"), the name takes a role said from the speaker's side ("Anna, our new designer"),
 * or the clause after the name's appositive goes on about them ("Anna from design, and she'll run
 * research").
 */
function presents(tokens: readonly Token[], start: number, end: number): boolean {
  const opening = sentenceStart(tokens, start);
  const call = tokens.slice(opening, start).filter(isWord);
  if (call.some(({ key }) => ROOM.has(key)) && !call.some(({ key }) => SALUTES.has(key)))
    return true;
  // An earlier sentence about the room or "our" team leads into presenting someone: "Okay, I think
  // that's everybody. Anna here.", "To jest nasz zespół. A tu Kasia."
  const earlier = tokens.slice(0, opening).filter(isWord);
  const salutes = earlier.some(({ key }) => SALUTES.has(key));
  if (earlier.some(({ key }) => (ROOM.has(key) && !salutes) || OURS.has(key))) return true;
  if (WELCOMING.some((phrase) => says(tokens, phrase))) return true;
  const rest = tokens.slice(end, sentenceEnd(tokens, end));
  if (rest.some((token) => REFERS_BACK.has(head(token)))) return true;
  // "This is Ada. It schedules…" presents a thing.
  const after = tokens.slice(end).find(isWord);
  if (after && head(after) === "it") return true;
  const pause = rest.findIndex((token) => !isWord(token));
  const predicate = pause < 0 ? rest : rest.slice(0, pause);
  if (predicate.some(({ raw, key }) => /ł[ao]?$/u.test(raw) || DOES.has(key))) return true;
  if (tokens[end]?.key === "," && ROLE.has(tokens[end + 1]?.key ?? "")) return true;
  if (!tokens[end] || SENTENCE_ENDS.has(tokens[end].key)) return false;
  const clause = tokens.findIndex((token, index) => index > end && !isWord(token));
  if (clause < 0) return false;
  const next = tokens.slice(clause + 1).find((token) => isWord(token) && !LEAD_INS.has(token.key));
  return next !== undefined && SUBJECTS.has(head(next));
}

const says = (tokens: readonly Token[], phrase: string) =>
  ` ${tokens.map(({ key }) => key).join(" ")} `.includes(` ${phrase} `);

/** A clause that ends in a question asks about someone: "Anna here?", "Tu Tomek?". */
const asks = (tokens: readonly Token[], end: number) =>
  tokens[tokens.findIndex((token, index) => index >= end && !isWord(token))]?.key === "?";

type Intro = {
  line: number;
  speaker: SpeakerId;
  span: Span;
  people: readonly PersonId[];
  weak: boolean;
  /** The first thing the voice says, ending at the name: "Hi, I'm Rachel from finance." */
  opening: boolean;
};

/**
 * Finds self-introductions and returns the people they name. An introduced name that matches
 * no attendee becomes a new person, but only when it is a known first name or someone else in
 * the meeting calls the speaker by it, so "Same here" or "I'm Polish" never names anyone.
 */
function findIntros(lines: readonly Line[], attendees: readonly Person[]) {
  let people = attendees;
  const intros: Intro[] = [];
  const selves = new Map<SpeakerId, Set<string>>();
  const isName = (token: Token | undefined) => knownName(people, token);
  const surnameLike = (token: Token | undefined): token is Token =>
    isWord(token) &&
    !possessive(token) &&
    (people.some(({ surname }) => surname === token.bare) || capitalized(token));
  const calledByOthers = (word: string, voice: Line["voice"]) =>
    lines.some(
      (line) =>
        line.voice !== voice &&
        line.tokens.some(
          (token, index) =>
            token.bare === word &&
            isVocative(line.tokens, { start: index, end: index + 1 }, isName),
        ),
    );

  function resolve(phrase: readonly Token[], voice: Line["voice"]): readonly PersonId[] {
    const [first, last] = phrase as [Token, Token | undefined];
    const fits = (person: Person) =>
      person.forms.has(first.bare) ||
      (person.initial !== null &&
        givenForms(first.raw).some((form) => form.startsWith(person.initial!)));
    const matched = people.filter((person) =>
      last && person.surname !== null
        ? person.surname === last.bare && fits(person)
        : person.forms.has(first.bare),
    );
    const name = phrase.map(({ raw }) => titleCase(raw)).join(" ");
    const [only] = matched;
    if (matched.length === 1 && only!.initial !== null) {
      const named = { ...only!, name, forms: new Set(givenForms(first.raw)), initial: null };
      people = people.map((person) => (person === only ? named : person));
    }
    if (matched.length > 0) return matched.map(({ id }) => id);
    if (!isPolishName(first.bare) && !calledByOthers(first.bare, voice)) return [];
    const person: Person = {
      id: `name:${fold(name)}` as PersonId,
      name,
      forms: new Set(givenForms(first.raw)),
      surname: last?.bare ?? null,
      initial: null,
    };
    people = [...people, person];
    return [person.id];
  }

  const spoken = new Set<SpeakerId>();
  lines.forEach(({ voice, tokens }, line) => {
    if (voice === null || voice === "mic") return;
    const firstTurn = !spoken.has(voice);
    if (tokens.some((token) => isWord(token) && !OPENERS.has(token.key))) spoken.add(voice);
    const before = lines[line - 1]?.voice === voice ? lines[line - 1]!.tokens : [];
    const afterStrongCue = new Set<number>();
    const found: Intro[] = [];
    for (let index = 0; index < tokens.length; index++)
      for (const cue of CUES) {
        if (!cue.words.every((word, offset) => tokens[index + offset]?.key === word)) continue;
        const after = index + cue.words.length;
        if (disowned(tokens, index, after, before)) continue;
        // "I'm the other one. Tomasz Kowalski", not "I'm going to take attendance. Tomasz Kowalski".
        const said = tokens.slice(after, sentenceEnd(tokens, index)).filter(isWord);
        if (!cue.weak && said.length <= 3) afterStrongCue.add(sentenceEnd(tokens, index) + 1);
        let start = after;
        // "I'm, uh, Tomek" still introduces; "Tu, Marta, masz link" hands something over, and
        // "Jestem, Marta" or "I am, Anna" says the speaker is here.
        const here = PRESENT.has(cue.words.join(" "));
        if (!cue.weak && !here) while (tokens[start]?.key === ",") start++;
        const spans =
          cue.name === "after"
            ? [
                { start, end: start + 2 },
                { start, end: start + 1 },
              ]
            : [
                { start: index - 2, end: index },
                { start: index - 1, end: index },
              ];
        for (const span of spans) {
          const phrase = tokens.slice(Math.max(span.start, 0), span.end);
          // The name ends the clause the cue opens, so "I'm Anna Kim's manager", "I'm Tom-level
          // busy" or "jestem Kamila zastępcą" name no one, and a strong cue may go on as the
          // speaker ("I'm Anna and I run design"). A name only said to someone ("Jestem Aniu")
          // answers a call.
          const placed =
            cue.name === "after"
              ? (!cue.weak || opensClause(tokens, index)) &&
                (closesClause(tokens, span.end) || (!cue.weak && goesOn(tokens, span.end)))
              : opensClause(tokens, span.start) && closesClause(tokens, after);
          if (span.start < 0 || !placed || !givenLike(phrase[0])) continue;
          if (isVocativeOnly(phrase[0].bare)) continue;
          if (phrase.length === 2 && !surnameLike(phrase[1])) continue;
          const [from, to] = [Math.min(index, span.start), Math.max(span.end, after)];
          if (aside(tokens, to) || asks(tokens, to)) break;
          if (cue.weak && presents(tokens, from, to)) break;
          const named = resolve(phrase, voice);
          const self = named.length > 0 ? named.join() : `name:${phrase[0].bare}`;
          (selves.get(voice) ?? selves.set(voice, new Set()).get(voice)!).add(self);
          if (named.length === 0) continue;
          // After the name the speaker may say where they are from or go on about themselves
          // ("I'm Nora, I lead product."), not about something else ("…, at least that's what
          // the tile says", "I'm Jan Kowalski, the plant director, thank you for having me").
          const tail = tokens.slice(to, sentenceEnd(tokens, index));
          const rest = tail.slice(1).filter(isWord);
          const opening =
            firstTurn &&
            tokens
              .slice(0, sentenceStart(tokens, from))
              .every((token) => !isWord(token) || OPENERS.has(token.key)) &&
            (tail.length === 0 ||
              AFTER_NAME.has(tail[0]!.key) ||
              (tail[0]!.key === "," &&
                (rest.length <= 3 || SELF.has(rest[0]!.key) || SELF.has(head(rest[0]!)))));
          found.push({ line, speaker: voice, span, people: named, weak: cue.weak, opening });
          if (!cue.weak) afterStrongCue.add(sentenceEnd(tokens, index) + 1);
          break;
        }
      }
    // Weak cues naming different people list who is where: "Tu Ania, tu Tomek."
    const listed = new Set(found.filter(({ weak }) => weak).map(({ people: ids }) => ids.join()));
    intros.push(...found.filter(({ weak }) => !weak || listed.size < 2));
    if (!firstTurn) return;
    // A speaker's first turn may follow a strong cue with a sentence that is only their full
    // name: "I'm the other one. Tomasz Kowalski, frontend."
    for (const start of afterStrongCue) {
      const match = matchAt(tokens, start, attendees);
      if (!match || match.end - match.start < 2 || isWord(tokens[match.end])) continue;
      const end = sentenceEnd(tokens, start);
      const sentence = tokens.slice(start, end).filter(isWord);
      const greets = sentence.some(
        ({ key }) => GREETINGS.has(key) || THANKS.has(key) || INVITING.has(key),
      );
      if (sentence.length <= 4 && !greets && tokens[end]?.key !== "?" && !aside(tokens, match.end))
        intros.push({
          line,
          speaker: voice,
          span: match,
          people: match.people.map(({ id }) => id),
          weak: false,
          opening: false,
        });
    }
  });
  return { people, intros, selves };
}

function collectEvidence(
  lines: readonly Line[],
  people: readonly Person[],
  intros: readonly Intro[],
) {
  const evidence: Evidence[] = [];
  const add = (
    speaker: SpeakerId,
    ids: readonly PersonId[],
    kind: Evidence["kind"],
    atMs: number | null,
    by: Line["voice"],
  ) => {
    for (const person of ids)
      evidence.push({ speaker, person, kind, share: 1 / ids.length, atMs, by });
  };
  for (const { line, speaker, people: ids, weak, opening } of intros) {
    add(speaker, ids, weak ? "claimed" : "introduced", lines[line]!.startMs, speaker);
    if (opening) add(speaker, ids, "opened", lines[line]!.startMs, speaker);
  }
  const isName = (token: Token | undefined) => knownName(people, token);
  const credited = new Set<string>();

  lines.forEach(({ voice, tokens, startMs }, line) => {
    const speaker = voice === "mic" ? null : voice;
    const introduced = intros.filter((intro) => intro.line === line);
    for (let index = 0; index < tokens.length; index++) {
      const within = introduced.find(({ span }) => index >= span.start && index < span.end);
      if (within) {
        index = within.span.end - 1;
        continue;
      }
      const match = matchAt(tokens, index, people);
      if (!match) continue;
      index = match.end - 1;
      const ids = match.people.map(({ id }) => id);
      const sole = ids.length === 1 ? ids : [];
      if (!calls(tokens, match, isName)) {
        if (speaker && capitalized(tokens[match.start]!))
          add(speaker, sole, "mentionsThem", startMs, voice);
        continue;
      }
      if (speaker) add(speaker, sole, "callsThem", startMs, voice);
      const acknowledged = acknowledgement(tokens, match.start);
      const target = acknowledged ? neighbor(lines, line, -1) : askedNext(lines, line, match);
      const kind =
        acknowledged ?? (target && answersFor(target, match.people) ? "asked" : "addressed");
      // "Marta? Marta, halo?" is one call, however often the line repeats the name.
      const once = `${line} ${kind} ${ids.join()}`;
      if (!target || credited.has(once)) continue;
      credited.add(once);
      add(target.voice, ids, kind, startMs, voice);
    }
  });
  return evidence;
}

/** Thanks or a greeting earlier in the sentence answers the previous speaker, not the next. */
function acknowledgement(tokens: readonly Token[], index: number): "thanked" | "greeted" | null {
  const word = tokens
    .slice(sentenceStart(tokens, index), index)
    .findLast(({ key }) => THANKS.has(key) || GREETINGS.has(key));
  return word ? (THANKS.has(word.key) ? "thanked" : "greeted") : null;
}

type Decision = { person: PersonId; kind: "auto" | "suggested" };

function decide(evidence: readonly Evidence[]): Map<SpeakerId, Decision> {
  const totals = new Map<SpeakerId, Map<PersonId, Map<Evidence["kind"], number>>>();
  for (const { speaker, person, kind, share } of evidence) {
    const people = totals.get(speaker) ?? totals.set(speaker, new Map()).get(speaker)!;
    const kinds = people.get(person) ?? people.set(person, new Map()).get(person)!;
    kinds.set(kind, (kinds.get(kind) ?? 0) + EVIDENCE[kind].weight * share);
  }
  const score = (speaker: SpeakerId, person: PersonId) =>
    [...(totals.get(speaker)?.get(person) ?? [])].reduce((sum, [kind, total]) => {
      const { cap } = EVIDENCE[kind];
      return sum + (cap > 0 ? Math.min(total, cap) : Math.max(total, cap));
    }, 0);
  const decisions = new Map<SpeakerId, Decision>();
  for (const [speaker, people] of totals) {
    const [top, second] = [...people.keys()]
      .map((person) => ({ person, score: score(speaker, person) }))
      .toSorted((a, b) => b.score - a.score);
    const lead = top!.score - Math.max(second?.score ?? 0, 0);
    // A name the speaker did not give themselves must also fit them better than anyone else.
    const rival = Math.max(
      0,
      ...[...totals.keys()].map((other) => (other === speaker ? 0 : score(other, top!.person))),
    );
    const kinds = people.get(top!.person)!;
    const own = kinds.has("introduced");
    const about = (person: PersonId) =>
      evidence.filter((item) => item.speaker === speaker && item.person === person);
    // Neither proves a name alone: "I'm Anna" may be role-play, a quote or a demo, and a colleague
    // may answer when Anna is called. A speaker who says the name and then answers to it is Anna.
    // Talking about or to that person afterwards ("I sat down at Anna's desk", "Thanks Rachel")
    // says someone else shares the voice. An introduction set up by something else first, or
    // followed by a caveat, may be a demo, a quote or someone else's account.
    const answered =
      kinds.has("opened") && about(top!.person).some(({ kind }) => kind === "addressed");
    // A remembered voice is a sign of its own, but a cluster that merged two people may carry the
    // other one's name, so the voice counts only when nothing in the meeting gives the speaker
    // another name. A name that fits several people, the remembered one among them, does not.
    const mention = ({ kind, atMs, by }: Evidence) => `${kind} ${atMs} ${by}`;
    const fitsTop = new Set(about(top!.person).map(mention));
    const namedOtherwise = evidence.some(
      (item) =>
        item.speaker === speaker &&
        item.person !== top!.person &&
        EVIDENCE[item.kind].weight > 0 &&
        !fitsTop.has(mention(item)),
    );
    const heard = kinds.has("heard") && !namedOtherwise;
    const independent =
      (answered || heard) && !kinds.has("mentionsThem") && !kinds.has("callsThem");
    // Another voice asking the speaker by someone else's name outweighs their own word ("OK
    // Sarah, seriously, what's next?" after an impression), and any sign outweighs a half-given name.
    // A remembered voice that is someone else's outweighs both.
    const contradicted = [...people.keys()].some(
      (person) =>
        person !== top!.person &&
        about(person).some(
          ({ kind, share, by }) =>
            share === 1 &&
            by !== speaker &&
            (kind === "addressed" ||
              kind === "asked" ||
              kind === "heard" ||
              (!own && EVIDENCE[kind].weight > 0)),
        ),
    );
    if (
      independent &&
      !contradicted &&
      top!.score >= AUTO_SCORE &&
      lead >= AUTO_LEAD &&
      ((own && answered) || top!.score - rival >= AUTO_LEAD)
    )
      decisions.set(speaker, { person: top!.person, kind: "auto" });
    else if (top!.score >= SUGGEST_SCORE && lead > 0)
      decisions.set(speaker, { person: top!.person, kind: "suggested" });
  }
  return decisions;
}

/**
 * When every attendee but one is matched to a speaker and one speaker is left, the last attendee
 * is likely the last speaker.
 */
function lastAttendee(
  speakers: readonly Speaker[],
  attendees: readonly Person[],
  decisions: ReadonlyMap<SpeakerId, Decision>,
): Evidence | null {
  if (attendees.length !== speakers.length) return null;
  const claimed = new Set<string>();
  const unnamed = speakers.filter(({ id, naming }) => {
    if (naming.kind === "confirmed") claimed.add(naming.personId ?? `name:${fold(naming.name)}`);
    const decision = decisions.get(id);
    if (decision?.kind === "auto") claimed.add(decision.person);
    return naming.kind !== "confirmed" && decision?.kind !== "auto";
  });
  const unclaimed = attendees.filter(({ id }) => !claimed.has(id));
  const [speaker] = unnamed;
  const [person] = unclaimed;
  return unnamed.length === 1 && unclaimed.length === 1
    ? {
        speaker: speaker!.id,
        person: person!.id,
        kind: "lastAttendee",
        share: 1,
        atMs: null,
        by: null,
      }
    : null;
}

/**
 * Names the speakers of a meeting from what is said in it: self-introductions, being addressed
 * by name just before speaking, being thanked or greeted just after, the calendar attendees, and
 * the voices of people the user chose to remember (`heard`). A confident name is `auto`, a likely
 * one `suggested`; a confirmed name is kept as it is.
 */
export function nameSpeakers(
  segments: readonly Segment[],
  speakers: readonly Speaker[],
  candidates: readonly Attendee[],
  heard: readonly HeardVoice[] = [],
): ReadonlyMap<SpeakerId, SpeakerName> {
  const lines = segments
    .toSorted((a, b) => a.startMs - b.startMs)
    .map((segment): Line => ({
      voice: segment.source === "mic" ? "mic" : segment.speakerId,
      startMs: segment.startMs,
      endMs: segment.endMs,
      tokens: tokenize(segment.text),
    }));
  const remembered = [...new Map(heard.map(({ person }) => [person.id, person])).values()];
  const attendees = [
    ...new Map(
      candidates
        .filter(({ name, email }) => name.trim() || email)
        .map((attendee) => attendeeOrRemembered(attendee, remembered))
        .map((person) => [person.id, person]),
    ).values(),
  ];
  // A remembered person can be named by what is said like an attendee, but only the calendar says
  // who was invited.
  const uninvited = remembered
    .filter(({ id }) => !attendees.some((person) => person.id === id))
    .map(rememberedPerson);
  const { people, intros, selves } = findIntros(lines, [...attendees, ...uninvited]);
  const evidence = [
    ...collectEvidence(lines, people, intros),
    ...heard.map(({ speakerId, person, confident }): Evidence => ({
      speaker: speakerId,
      person: person.id,
      kind: confident ? "heard" : "soundsLike",
      share: 1,
      by: null,
      atMs: null,
    })),
  ];
  let decisions = decide(evidence);
  const last = lastAttendee(speakers, attendees, decisions);
  if (last) {
    evidence.push(last);
    decisions = decide(evidence);
  }
  const byId = new Map(people.map((person) => [person.id, person]));
  // In a meeting that acts out a scene, any introduction may be a part someone plays.
  const acting = lines.some(({ tokens }) =>
    tokens.some(
      ({ key }, index) =>
        ACTING.has(key) || (key === "role" && tokens[index + 1]?.key.startsWith("play")),
    ),
  );
  // Only the calendar says who is really in the meeting. Anything said in it can be acted: a
  // call-centre script, a demo persona or an interpreter speaking as someone else, with a colleague
  // playing along by that name. So a name nobody invited needs a click.
  const outsider = (person: PersonId) => !attendees.some(({ id }) => id === person);
  // A remembered voice says who is speaking whatever the calendar or a scene says, but not which
  // of two names a speaker gave themselves.
  const voiced = (speaker: SpeakerId, person: PersonId) =>
    heard.some(
      (voice) => voice.confident && voice.speakerId === speaker && voice.person.id === person,
    );
  // A speaker who introduced themselves by a name that is not the voice's, even one nobody knows
  // ("this is Bob"), may be a cluster that merged two people, so the voice only suggests.
  const introducedOtherwise = (speaker: SpeakerId, person: PersonId) =>
    [...(selves.get(speaker) ?? [])].some((self) => !self.split(",").includes(person));
  return new Map(
    speakers.map(({ id, naming }): [SpeakerId, SpeakerName] => {
      const decision = decisions.get(id);
      if (naming.kind === "confirmed") return [id, naming];
      if (!decision) return [id, { kind: "unnamed" }];
      const reasons = evidence.flatMap(({ speaker, person, kind, atMs }) => {
        const reason = EVIDENCE[kind].reason;
        return speaker === id && person === decision.person && reason
          ? [{ kind: reason, atMs }]
          : [];
      });
      return [
        id,
        {
          kind:
            (selves.get(id)?.size ?? 0) > 1 ||
            (voiced(id, decision.person) && introducedOtherwise(id, decision.person)) ||
            (!voiced(id, decision.person) && (acting || outsider(decision.person)))
              ? "suggested"
              : decision.kind,
          name: byId.get(decision.person)!.name,
          personId: decision.person,
          reasons,
        },
      ];
    }),
  );
}
