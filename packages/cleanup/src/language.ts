export type LanguageProfile = {
  chatOpeners: readonly string[];
  fillers: readonly string[];
  hesitations: readonly string[];
  spokenSymbols: readonly string[];
  numberFormatWords: readonly string[];
  numbers: {
    cardinals: ReadonlyMap<string, number>;
    ordinals: ReadonlyMap<string, number>;
    betweenDigits: ReadonlyMap<string, string>;
    decimalWord: string;
    ordinalSuffixes: readonly string[];
    joiners: readonly string[];
    joinersAfter: "hundreds" | "tens";
    pronounsAfterOrdinal: readonly string[];
    countsOrdinals: boolean;
    separators: { thousands: string; decimal: string };
    splitCompound?: RegExp;
  };
  negations: readonly string[];
  corrections: readonly string[];
  contractions: readonly { stems: readonly string[]; suffixes: Record<string, string> }[];
  contractionStemSpellings: Record<string, string>;
  spellings: Record<string, string>;
  phrases: Record<string, string>;
  singleLetterWords: readonly string[];
  capitalizedWords: readonly string[];
  abbreviations: { midSentence: readonly string[]; final: readonly string[]; ordinalDot: boolean };
  clauseWords: readonly string[];
  sentenceOpeners: string;
  sentenceClosers: string;
  stopWords: readonly string[];
  thresholds: { minWordRecall: number; edgeRecallWords: number };
};

const words = (list: string) => list.split(" ");
const lines = (list: string) => list.split(/\s+/);

const englishCardinals = new Map<string, number>([
  ...words(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
  ).map((word, value) => [word, value] as const),
  ...words("twenty thirty forty fifty sixty seventy eighty ninety").map(
    (word, i) => [word, 20 + 10 * i] as const,
  ),
  ...Object.entries({ hundred: 100, thousand: 1_000, million: 1_000_000, billion: 1_000_000_000 }),
]);
const englishIrregularOrdinals: Record<string, string> = {
  one: "first",
  two: "second",
  three: "third",
  five: "fifth",
  eight: "eighth",
  nine: "ninth",
  twelve: "twelfth",
};

const englishPronouns = "i you he she it we they that there here what who where how when";

const english: LanguageProfile = {
  chatOpeners: [
    "sorry",
    "i am sorry",
    "i can not",
    "as an ai",
    "sure",
    "certainly",
    "of course",
    "here is",
  ],
  fillers: [
    ...words(
      "um umm uh uhm er erm ah eh oh hmm hm mm mhm like so actually basically literally just",
    ),
    "you know",
    "i mean",
    "kind of",
    "sort of",
  ],
  hesitations: words("um umm uh uhm er erm hm hmm mm"),
  spokenSymbols: [
    ...words(
      "dot comma period colon semicolon slash dash hyphen at percent dollar dollars euro euros pound pounds cent cents degree degrees hashtag oclock",
    ),
    "o clock",
    "am",
    "pm",
    "new line",
    "new paragraph",
    "question mark",
    "exclamation mark",
    "exclamation point",
    "quote",
    "unquote",
    "end quote",
  ],
  numberFormatWords: words("a an the and of to point half quarter past"),
  numbers: {
    cardinals: englishCardinals,
    ordinals: new Map(
      [...englishCardinals].map(([word, value]) => [
        englishIrregularOrdinals[word] ?? `${word.replace(/y$/, "ie")}th`,
        value,
      ]),
    ),
    betweenDigits: new Map([
      ["point", "."],
      ["oh", "0"],
    ]),
    decimalWord: "point",
    ordinalSuffixes: words("st nd rd th"),
    joiners: ["and"],
    joinersAfter: "hundreds",
    pronounsAfterOrdinal: ["one"],
    // S1-mini rewrites "the first one is ... the second one is ..." as a list and drops the
    // ordinals without changing the meaning, so English does not compare spoken ordinals.
    countsOrdinals: false,
    separators: { thousands: ",", decimal: "." },
  },
  negations: words("not no never"),
  corrections: words("no wait"),
  contractions: [
    { stems: words(englishPronouns), suffixes: { ll: "will", ve: "have", d: "would" } },
    {
      stems: words("you we they that there here what who where how when"),
      suffixes: { re: "are" },
    },
    { stems: words("he she it that there here what who where how when"), suffixes: { s: "is" } },
    { stems: words("would should could must might"), suffixes: { nt: "not", ve: "have" } },
    {
      stems: words("is are was were has have had do does did need ca wo sha ai"),
      suffixes: { nt: "not" },
    },
  ],
  contractionStemSpellings: { ca: "can", wo: "will", sha: "shall", ai: "is" },
  spellings: {
    lets: "let us",
    cannot: "can not",
    dunno: "do not know",
    lemme: "let me",
    gimme: "give me",
    yall: "you all",
    gonna: "going to",
    wanna: "want to",
    gotta: "got to",
    kinda: "kind of",
    sorta: "sort of",
    cause: "because",
    til: "until",
    till: "until",
    ok: "okay",
    k: "okay",
    yeah: "yes",
    thanks: "thank you",
    alright: "all right",
    versus: "vs",
    mister: "mr",
    missus: "mrs",
    doctor: "dr",
    professor: "prof",
    im: "i am",
  },
  phrases: { "e mail": "email", "et cetera": "etc" },
  singleLetterWords: ["i", "a"],
  capitalizedWords: ["i"],
  abbreviations: {
    midSentence: words("mr mrs ms dr prof sr jr st vs etc"),
    final: words("etc vs dr mr mrs ms jr sr inc ltd"),
    ordinalDot: false,
  },
  clauseWords: words("and but so or then because which while"),
  sentenceOpeners: "({[",
  sentenceClosers: `"'”’)]`,
  stopWords:
    lines(`about above after again against also although always among another anyone anything around
  because been before being below between both cannot could does doing down during each either
  else enough even ever every first from further have having here hers herself himself however
  into itself just know last least less like made make many maybe more most much must myself near
  need never next once only other ought ours ourselves over own perhaps quite rather really same
  shall should since some something still such than that their theirs them themselves then there
  these they thing things think this those though through thus together under until upon very
  want well were what whatever when where whether which while whom whose will with within without
  would your yours yourself yourselves okay yeah basically actually honestly kind sort going mean`),
  thresholds: { minWordRecall: 0.8, edgeRecallWords: 8 },
};

const forms = (entries: Record<string, number>) =>
  Object.entries(entries).flatMap(([list, value]) =>
    words(list).map((word) => [word, value] as const),
  );
const ordinalForms = (stems: Record<string, number>, endings: string) =>
  Object.entries(stems).flatMap(([stem, value]) =>
    words(endings).map((ending) => [stem + ending, value] as const),
  );

const polish: LanguageProfile = {
  chatOpeners: [
    "oczywiście",
    "jasne",
    "oto",
    "chętnie",
    "przepraszam",
    "przykro mi",
    "nie mogę",
    "proszę bardzo",
    "jako model",
    "jako ai",
  ],
  fillers: [
    ...words(
      "yyy yyyy yy eee eeee ee eem em emm mmm mm hmm hm mhm eh ehm no jakby wiesz znaczy generalnie właściwie więc",
    ),
    "w sensie",
    "tak jakby",
    "wiesz co",
    "po prostu",
    "to znaczy",
  ],
  hesitations: words("yy ee eem em emm mm hm hmm ehm"),
  spokenSymbols: [
    ...words(
      "kropka przecinek dwukropek średnik ukośnik slash myślnik łącznik małpa procent procenty procentów zł złoty złote złotych złotówek euro dolar dolary dolarów stopień stopnie stopni hasztag cudzysłów pytajnik wykrzyknik",
    ),
    "nowa linia",
    "nowy akapit",
    "znak zapytania",
    "otwórz cudzysłów",
    "zamknij cudzysłów",
  ],
  numberFormatWords: words("pół półtora półtorej wpół ćwierć za po"),
  numbers: {
    cardinals: new Map(
      forms({
        zero: 0,
        "jeden jedna jedno jednego jednej jednemu jednym jedną": 1,
        "dwa dwie dwóch dwu dwom dwoma dwiema": 2,
        "trzy trzech trzem trzema": 3,
        "cztery czterech czterem czterema": 4,
        "pięć pięciu pięcioma": 5,
        "sześć sześciu sześcioma": 6,
        "siedem siedmiu siedmioma": 7,
        "osiem ośmiu ośmioma": 8,
        "dziewięć dziewięciu dziewięcioma": 9,
        "dziesięć dziesięciu dziesięcioma": 10,
        "jedenaście jedenastu": 11,
        "dwanaście dwunastu": 12,
        "trzynaście trzynastu": 13,
        "czternaście czternastu": 14,
        "piętnaście piętnastu": 15,
        "szesnaście szesnastu": 16,
        "siedemnaście siedemnastu": 17,
        "osiemnaście osiemnastu": 18,
        "dziewiętnaście dziewiętnastu": 19,
        "dwadzieścia dwudziestu": 20,
        "trzydzieści trzydziestu": 30,
        "czterdzieści czterdziestu": 40,
        "pięćdziesiąt pięćdziesięciu": 50,
        "sześćdziesiąt sześćdziesięciu": 60,
        "siedemdziesiąt siedemdziesięciu": 70,
        "osiemdziesiąt osiemdziesięciu": 80,
        "dziewięćdziesiąt dziewięćdziesięciu": 90,
        "sto stu": 100,
        "dwieście dwustu": 200,
        "trzysta trzystu": 300,
        "czterysta czterystu": 400,
        "pięćset pięciuset": 500,
        "sześćset sześciuset": 600,
        "siedemset siedmiuset": 700,
        "osiemset ośmiuset": 800,
        "dziewięćset dziewięciuset": 900,
        "tysiąc tysiąca tysiące tysięcy tysiącu tysiącem": 1_000,
        "milion miliona miliony milionów milionem": 1_000_000,
        "miliard miliarda miliardy miliardów": 1_000_000_000,
      }),
    ),
    ordinals: new Map([
      ...forms({
        "drugi druga drugie drugiego drugiej drugiemu drugim drugą": 2,
        "trzeci trzecia trzecie trzeciego trzeciej trzeciemu trzecim trzecią": 3,
      }),
      ...ordinalForms(
        {
          pierwsz: 1,
          czwart: 4,
          piąt: 5,
          szóst: 6,
          siódm: 7,
          ósm: 8,
          dziewiąt: 9,
          dziesiąt: 10,
          jedenast: 11,
          dwunast: 12,
          trzynast: 13,
          czternast: 14,
          piętnast: 15,
          szesnast: 16,
          siedemnast: 17,
          osiemnast: 18,
          dziewiętnast: 19,
          dwudziest: 20,
          trzydziest: 30,
          czterdziest: 40,
          pięćdziesiąt: 50,
          sześćdziesiąt: 60,
          siedemdziesiąt: 70,
          osiemdziesiąt: 80,
          dziewięćdziesiąt: 90,
          setn: 100,
          tysięczn: 1_000,
        },
        "y a e ego ej emu ym ą",
      ),
    ]),
    betweenDigits: new Map([
      ["przecinek", "."],
      ["kropka", "."],
    ]),
    decimalWord: "przecinek",
    ordinalSuffixes: [],
    joiners: [],
    joinersAfter: "hundreds",
    pronounsAfterOrdinal: [],
    countsOrdinals: true,
    separators: { thousands: "", decimal: "," },
  },
  negations: words("nie nigdy"),
  corrections: words("nie przepraszam sorry znaczy"),
  contractions: [],
  contractionStemSpellings: {},
  spellings: {
    okej: "ok",
    okay: "ok",
    doktor: "dr",
    profesor: "prof",
    numer: "nr",
    we: "w",
    ze: "z",
  },
  phrases: {
    "e mail": "email",
    "i tak dalej": "itd",
    "i tym podobne": "itp",
    "na przykład": "np",
  },
  singleLetterWords: words("a i o u w z"),
  capitalizedWords: [],
  abbreviations: {
    midSentence: words("np tzn tj itd itp ul nr godz dr prof mgr inż św wg r"),
    final: words("itd itp np tj tzn r tys mln mld dr prof mgr inż św ul nr godz"),
    ordinalDot: false,
  },
  clauseWords: words(
    "i a ale lub albo czy bo więc że żeby gdy kiedy jeśli jeżeli ponieważ który która które którzy",
  ),
  sentenceOpeners: "({[„«",
  sentenceClosers: `"'”’)]»`,
  stopWords: lines(`albo bardzo będzie będą bo było była były chce chcę coraz czyli dlatego gdzie
  jakby jakiś jakie jaki jako jednak jeszcze jest jesteś jestem jeśli jeżeli już kiedy która które
  który którzy mamy może można mnie moje mój nawet nich nigdy niech nic nich niego niej nimi oraz
  ponieważ potem przez przy również sobie swoje swój także teraz tego tej temu tutaj tylko tych
  wiesz więc wszystko właśnie wtedy żeby jakoś znaczy generalnie właściwie okej`),
  thresholds: { minWordRecall: 0.8, edgeRecallWords: 8 },
};

const germanUnits = "ein zwei drei vier fünf sechs sieben acht neun";
const germanTens = "zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig";
const germanCardinals = new Map<string, number>([
  ...words(
    "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn",
  ).map((word, value) => [word, value] as const),
  ["zwo", 2],
  ...words(germanTens).map((tens, i) => [tens, 20 + 10 * i] as const),
  ...words(germanTens).flatMap((tens, i) =>
    words(germanUnits).map((unit, u) => [`${unit}und${tens}`, 20 + 10 * i + u + 1] as const),
  ),
  ...forms({
    "hundert einhundert": 100,
    "tausend eintausend": 1_000,
    "million millionen": 1_000_000,
    "milliarde milliarden": 1_000_000_000,
  }),
]);
const germanIrregularOrdinals: Record<string, string> = {
  eins: "erst",
  drei: "dritt",
  sieben: "siebt",
  acht: "acht",
};
const germanOrdinalStem = (word: string, value: number) =>
  germanIrregularOrdinals[word] ?? (value < 20 ? `${word}t` : `${word}st`);

const german: LanguageProfile = {
  chatOpeners: [
    "gerne",
    "natürlich",
    "klar",
    "sicher",
    "hier ist",
    "hier sind",
    "es tut mir leid",
    "entschuldigung",
    "ich kann nicht",
    "als ki",
    "als sprachmodell",
  ],
  fillers: [
    ...words(
      "äh ähm öh öhm eh ehm hm hmm mhm mm naja also halt quasi sozusagen eigentlich irgendwie eben",
    ),
    "na ja",
    "weißt du",
    "sag ich mal",
  ],
  hesitations: words("äh ähm öh öhm ehm hm hmm mm"),
  spokenSymbols: [
    ...words(
      "punkt komma doppelpunkt semikolon strichpunkt schrägstrich slash bindestrich at prozent euro dollar cent grad uhr hashtag fragezeichen ausrufezeichen anführungszeichen",
    ),
    "neue zeile",
    "neuer absatz",
    "klammer auf",
    "klammer zu",
  ],
  numberFormatWords: words(
    "ein eine einen einem einer eines halb halbe halben viertel dreiviertel nach vor",
  ),
  numbers: {
    cardinals: germanCardinals,
    ordinals: new Map(
      [...germanCardinals]
        .filter(([word]) => !["null", "zwo", "einhundert", "eintausend"].includes(word))
        .filter(([, value]) => value <= 1_000)
        .flatMap(([word, value]) =>
          words("e en er es em").map(
            (ending) => [germanOrdinalStem(word, value) + ending, value] as const,
          ),
        ),
    ),
    betweenDigits: new Map([["komma", "."]]),
    decimalWord: "komma",
    ordinalSuffixes: [],
    joiners: [],
    joinersAfter: "hundreds",
    pronounsAfterOrdinal: [],
    countsOrdinals: true,
    separators: { thousands: ".", decimal: "," },
    splitCompound: /(?<=hundert|tausend)(?=\p{L})|(?<=\p{L})(?<!^ein)(?=hundert|tausend)/u,
  },
  negations: words(
    "nicht nie niemals nein kein keine keinen keinem keiner keines nichts niemand nirgends",
  ),
  corrections: words("nein nee sorry entschuldigung quatsch"),
  contractions: [],
  contractionStemSpellings: {},
  spellings: {
    okay: "ok",
    okey: "ok",
    doktor: "dr",
    professor: "prof",
    nummer: "nr",
    beziehungsweise: "bzw",
    zirka: "ca",
    circa: "ca",
  },
  phrases: { "e mail": "email", "zum beispiel": "zb", "und so weiter": "usw" },
  singleLetterWords: [],
  capitalizedWords: [],
  abbreviations: {
    midSentence: words("bzw ca dr prof hr fr nr str evtl ggf inkl zzgl vgl bspw usw etc sog"),
    final: words("usw etc bzw ca evtl ggf inkl zzgl vgl dr prof nr str hr fr"),
    ordinalDot: true,
  },
  clauseWords: words(
    "und aber oder denn weil dass sondern wenn als damit obwohl während dann also",
  ),
  sentenceOpeners: "({[„»‚",
  sentenceClosers: `"'“‘”’)]«»`,
  stopWords: lines(`aber alle allem allen aller alles also anders auch bevor beim bitte bloß dann
  darf darum dass dein deine dem denen denn deren dessen dies diese diesem diesen dieser dieses
  doch dort durch eben eigentlich einem einen einer eines etwa etwas euch euer habe haben hast hatte
  hatten hier hinter immer irgendwie jede jedem jeden jeder jedes jetzt kann kannst keine keinem
  keinen keiner können könnte machen mache macht mein meine meinem meinen mehr meiner muss müssen
  nach nicht nichts noch nämlich oder ohne quasi schon sehr sein seine sich sind soll sollen
  sollte sondern sonst sozusagen über unser unsere unter viel vielleicht voll vom von während
  wann warum weil weiß welche welchem welchen welcher welches wenn werde werden wieder will wird
  wirklich wollen wurde würde zwar zwischen okay`),
  thresholds: { minWordRecall: 0.8, edgeRecallWords: 8 },
};

const spanish: LanguageProfile = {
  chatOpeners: [
    "claro",
    "por supuesto",
    "aquí está",
    "aquí tienes",
    "con gusto",
    "lo siento",
    "no puedo",
    "como ia",
    "como modelo de lenguaje",
  ],
  fillers: [
    ...words("eh ehm em mmm mm hmm hm este pues bueno tipo digamos sabes"),
    "o sea",
    "a ver",
    "en plan",
  ],
  hesitations: words("ehm em mm hm hmm"),
  spokenSymbols: [
    ...words(
      "punto coma barra guion guión arroba euro euros dólar dólares céntimos grados hashtag comillas",
    ),
    "dos puntos",
    "punto y coma",
    "por ciento",
    "nueva línea",
    "nuevo párrafo",
    "signo de interrogación",
    "signo de exclamación",
    "abrir comillas",
    "cerrar comillas",
  ],
  numberFormatWords: words("un una unos unas el la los las de del y con media medio cuarto menos"),
  numbers: {
    cardinals: new Map(
      forms({
        cero: 0,
        uno: 1,
        dos: 2,
        tres: 3,
        cuatro: 4,
        cinco: 5,
        seis: 6,
        siete: 7,
        ocho: 8,
        nueve: 9,
        diez: 10,
        once: 11,
        doce: 12,
        trece: 13,
        catorce: 14,
        quince: 15,
        dieciséis: 16,
        diecisiete: 17,
        dieciocho: 18,
        diecinueve: 19,
        veinte: 20,
        "veintiuno veintiún veintiuna": 21,
        veintidós: 22,
        veintitrés: 23,
        veinticuatro: 24,
        veinticinco: 25,
        veintiséis: 26,
        veintisiete: 27,
        veintiocho: 28,
        veintinueve: 29,
        treinta: 30,
        cuarenta: 40,
        cincuenta: 50,
        sesenta: 60,
        setenta: 70,
        ochenta: 80,
        noventa: 90,
        "cien ciento": 100,
        "doscientos doscientas": 200,
        "trescientos trescientas": 300,
        "cuatrocientos cuatrocientas": 400,
        "quinientos quinientas": 500,
        "seiscientos seiscientas": 600,
        "setecientos setecientas": 700,
        "ochocientos ochocientas": 800,
        "novecientos novecientas": 900,
        mil: 1_000,
        "millón millones": 1_000_000,
      }),
    ),
    ordinals: new Map(
      forms({
        "primero primera primeros primeras primer": 1,
        "segundo segunda segundos segundas": 2,
        "tercero tercera terceros terceras tercer": 3,
        "quinto quinta": 5,
        "sexto sexta": 6,
        "séptimo séptima": 7,
        "octavo octava": 8,
        "noveno novena": 9,
        "décimo décima": 10,
      }),
    ),
    betweenDigits: new Map([
      ["coma", "."],
      ["punto", "."],
    ]),
    decimalWord: "coma",
    ordinalSuffixes: ["º", "ª", ".º", ".ª"],
    joiners: ["y"],
    joinersAfter: "tens",
    pronounsAfterOrdinal: [],
    countsOrdinals: true,
    separators: { thousands: ".,", decimal: ",." },
  },
  negations: words("no nunca jamás ni tampoco nada nadie ningún ninguno ninguna"),
  corrections: words("no perdón perdona digo bueno"),
  contractions: [],
  contractionStemSpellings: {},
  spellings: {
    okey: "ok",
    doctor: "dr",
    doctora: "dra",
    señor: "sr",
    señora: "sra",
    señorita: "srta",
    usted: "ud",
    ustedes: "uds",
    etcétera: "etc",
  },
  phrases: { "e mail": "email", "por ejemplo": "p ej" },
  singleLetterWords: words("a e o u y"),
  capitalizedWords: [],
  abbreviations: {
    midSentence: words("sr sra srta dr dra ud uds etc pág aprox av"),
    final: words("etc sr sra srta dr dra ud uds aprox"),
    ordinalDot: false,
  },
  clauseWords: words("y e o u pero porque que cuando aunque mientras entonces pues si"),
  sentenceOpeners: "({[¿¡«“",
  sentenceClosers: `"'”’)]»`,
  stopWords: lines(`ahora algo alguien algún alguna alguno antes aquel aquella aquí bien bueno cada
  como cómo con contra cosa cosas cual cuál cuando cuándo desde donde dónde ella ellas ellos entonces
  entre era eran eres esa esas ese eso esos esta está estaba están estar estas este esto estos
  estoy hace hacer hasta hay luego mejor mismo mucho muchos muy nada nadie nosotros nunca otra
  otras otro otros para pero poco porque pues puede pueden puedo quien quién sabes según sobre
  solo sólo somos también tanto tener tengo tiene tienen todo todos tipo una unas unos usted
  vamos vale vosotros digamos okey`),
  thresholds: { minWordRecall: 0.8, edgeRecallWords: 8 },
};

export const languageProfiles = {
  en: english,
  pl: polish,
  de: german,
  es: spanish,
} satisfies Record<string, LanguageProfile>;

export type Language = keyof typeof languageProfiles;

export const LANGUAGES = Object.keys(languageProfiles) as Language[];

// S1-mini is trained on English only.
const S1_MINI_LANGUAGES: readonly Language[] = ["en"];

export function profiledLanguage(language: string): Language | undefined {
  return LANGUAGES.find((candidate) => candidate === language);
}

export function s1MiniLanguage(language: string): Language | undefined {
  return S1_MINI_LANGUAGES.find((candidate) => candidate === language);
}

export function perLanguage<T>(build: (profile: LanguageProfile) => T): Record<Language, T> {
  return Object.fromEntries(
    Object.entries(languageProfiles).map(([language, profile]) => [language, build(profile)]),
  ) as Record<Language, T>;
}
