/** "direct" = the exact words (double quotes). "paraphrase" = the gist (single quotes). */
export type QuoteKind = 'direct' | 'paraphrase';

/** quote: things real people said. joke: a joke someone told. fact: something about a person. */
export type EntryType = 'quote' | 'joke' | 'fact';

export interface Person {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

/** One line of a quote or joke. A fact is stored as a single line. */
export interface QuoteLine {
  id: string;
  /** Quote: who said this line (null = not assigned yet). Always null for jokes and facts. */
  personId: string | null;
  /** Joke: the character saying the line. Empty or missing = narration. Characters are not People. */
  character?: string;
  text: string;
  /** Quote: per line. Joke: every line carries the joke's wording. */
  kind: QuoteKind;
  /** Optional note about this line, e.g. what they did while saying it. */
  note?: string;
}

/** Something a note is related to. Only people for now; kept open so notes can link to notes later. */
export interface RelatedRef {
  kind: 'person';
  id: string;
}

/** One note in the jar. */
export interface Entry {
  id: string;
  type: EntryType;
  /** Joke: who told it. Fact: who it is about. Always null for quotes (people are on the lines). */
  ownerId: string | null;
  lines: QuoteLine[];
  /** Quotes and jokes only. */
  context: string;
  /** Joke: id of the line where the punchline starts (it and the lines after it are hidden). null = no punchline. */
  punchlineId: string | null;
  related: RelatedRef[];
  /**
   * When it was said, keeping only what is known: '2024', '2024-03', '2024-03-14'
   * or '2024-03-14T13:50' (see `said.ts`). null = date unknown. Before 1.6 this was
   * `saidAt` (epoch ms) plus `hasTime`; `normalizeEntry` still reads that.
   */
  said: string | null;
  explicit: boolean;
  starred: boolean;
  createdAt: number;
  source: 'manual' | 'import' | 'shared';
  /** Shared notes: the name of the friend who sent it. */
  sharedBy?: string;
}

/** A friend's phone this phone has met (sharing or a party), remembered so matching is automatic next time. */
export interface Friend {
  /** Their phone's random id. */
  phoneId: string;
  /** The name they go by on their phone (their Me name). */
  name: string;
  /** Which of your people they are. */
  personId: string;
  lastSeen: number;
}

export type DateMode = 'now' | 'date' | 'none';

/** 'last' = the last line (follows along as lines are added), 'none' = no punchline, otherwise a line id. */
export type PunchlineChoice = string;

/** What the editor form works on before it becomes an Entry. */
export interface EntryDraft {
  type: EntryType;
  ownerId: string | null;
  lines: QuoteLine[];
  context: string;
  punchline: PunchlineChoice;
  /** Joke wording, applied to every line on save. */
  wording: QuoteKind;
  /** Related people ids. */
  related: string[];
  dateMode: DateMode;
  /** The picked date, at whatever precision. Only used when dateMode is 'date'. */
  said: string;
  explicit: boolean;
  starred: boolean;
}

/** The jars on the Jar tab. */
export type JarKind = 'normal' | 'jokes' | 'facts' | 'explicit';
/** Jars that are glass with a screw lid (the explicit one is a corked potion). */
export type GlassJarKind = Exclude<JarKind, 'explicit'>;
export type LidStyle = 'plain' | 'grooved' | 'screw';
export type PotionColor = 'purple' | 'green' | 'blue' | 'red' | 'gold';
export type PotionShape = 'flask' | 'bottle' | 'labelled';

export interface Settings {
  /** The person who is you. null = not set. */
  meId: string | null;
  /** Notes credit you as "Me" and lists tag you. Off: your name everywhere. Your own profile always says Me. */
  showMeAsMe: boolean;
  /** Random id for this install, so friends' phones recognise it. Made on first start; never in backups. */
  phoneId: string;
  friends: Friend[];
  passcodeHash: string | null;
  passcodeSalt: string | null;
  /** How to read ambiguous imported dates: 16/11 (true) or 11/16 (false). */
  dayFirst: boolean;
  /** People whose notes never come out of any jar. */
  jarHidden: string[];
  /** When not empty, only these people's notes come out of the jars (hidden people still stay out). */
  jarOnly: string[];
  /** Shaking the phone draws a note (the Shake button always does). */
  jarShake: boolean;
  /**
   * Reading notes (the jar's pop-up and the note viewer): what shows straight away.
   * Anything off stays hidden until Reveal is tapped. Date off also hides the time.
   */
  jarShowDate: boolean;
  jarShowTime: boolean;
  /** Who said, told or is in the note. Off: guess first, then Reveal. */
  readShowWho: boolean;
  /** The context and related people. Off by default: they wait for Reveal. */
  readShowContext: boolean;
  /** The viewer's "tap the sides" hint stops once next or previous has been used. */
  viewerNavUsed: boolean;
  /** Find duplicates: groups marked "Not duplicates" (their note ids, sorted, joined with |). */
  dupIgnored: string[];
  /** Jokes / facts can come out of the normal jar and the explicit jar. */
  jarShowJokes: boolean;
  jarShowFacts: boolean;
  /** Extra jars holding only jokes / only facts. */
  jokesJar: boolean;
  factsJar: boolean;
  /** While unlocked, [E] notes can also come out of every other jar (they always go in the explicit jar). */
  explicitInAllJars: boolean;
  potionColor: PotionColor;
  potionShape: PotionShape;
  lids: Record<GlassJarKind, LidStyle>;
  /** Reached 300 notes: jar sizes and potion shapes can be changed. Never goes back. */
  jarSizesUnlocked: boolean;
  /**
   * Secrets found, as scrambled marks (see secrets.ts), so neither settings nor
   * backups name them. Read them with readMarks().
   */
  marks: string[];
  /** The 300-notes message has been seen. */
  jarSizesSeen: boolean;
  /** How much bigger than normal each jar is (1 = default). */
  jarScale: Record<JarKind, number>;
}

export const DEFAULT_SETTINGS: Settings = {
  meId: null,
  showMeAsMe: true,
  phoneId: '',
  friends: [],
  passcodeHash: null,
  passcodeSalt: null,
  dayFirst: true,
  jarHidden: [],
  jarOnly: [],
  jarShake: true,
  jarShowDate: true,
  jarShowTime: true,
  readShowWho: true,
  readShowContext: false,
  viewerNavUsed: false,
  dupIgnored: [],
  jarShowJokes: true,
  jarShowFacts: false,
  jokesJar: false,
  factsJar: false,
  explicitInAllJars: false,
  potionColor: 'purple',
  potionShape: 'bottle',
  lids: { normal: 'plain', jokes: 'screw', facts: 'screw' },
  jarSizesUnlocked: false,
  jarSizesSeen: false,
  marks: [],
  jarScale: { normal: 1, jokes: 1, facts: 1, explicit: 1 },
};
