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
  /** Local epoch ms of when it was said. null = date unknown. */
  saidAt: number | null;
  /** false when only the day is known, not the time. */
  hasTime: boolean;
  explicit: boolean;
  starred: boolean;
  createdAt: number;
  source: 'manual' | 'import';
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
  date: number;
  hasTime: boolean;
  explicit: boolean;
  starred: boolean;
}

export interface Settings {
  passcodeHash: string | null;
  passcodeSalt: string | null;
  /** How to read ambiguous imported dates: 16/11 (true) or 11/16 (false). */
  dayFirst: boolean;
  /** With a passcode set, hide every fact (not just [E] ones) until unlocked. */
  lockFacts: boolean;
  /** People whose notes never come out of either jar. */
  jarHidden: string[];
  /** Show when a drawn note was said. Off also hides the time. */
  jarShowDate: boolean;
  jarShowTime: boolean;
  /** While unlocked, [E] notes can also come out of the normal jar (they always go in the explicit jar). */
  explicitInNormalJar: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  passcodeHash: null,
  passcodeSalt: null,
  dayFirst: true,
  lockFacts: false,
  jarHidden: [],
  jarShowDate: true,
  jarShowTime: true,
  explicitInNormalJar: false,
};
