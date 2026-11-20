/**
 * Jar Party: the game's data. The host phone owns a PartyState; every player
 * (pretend ones too) sees a PartyView made from it and sends PartyActions back.
 * See docs/ROADMAP.md, "5. Jar Party".
 *
 * "Session people" are everyone a guess can name: the players (by player id) and
 * people who aren't here (ids starting "nh:"). Notes in the pool use session
 * ids, never anyone's own person ids.
 */
import type { Entry, EntryType, QuoteKind } from '../types';

export interface PartySettings {
  /** Notes each reader reads in their turn. */
  perRound: number;
  /** How many times everyone reads. */
  laps: number;
  allowExplicit: boolean;
}

export const DEFAULT_PARTY_SETTINGS: PartySettings = { perRound: 3, laps: 1, allowExplicit: false };
export const MAX_PLAYERS = 8;
export const MIN_PLAYERS = 2;

export interface Player {
  /** Their phone id (pretend players: "bot-…"). */
  id: string;
  name: string;
  isHost: boolean;
  /** A pretend player, played by this phone. */
  isBot: boolean;
  /** Their phone dropped out. They can rejoin and keep their score; the game doesn't wait for them. */
  away: boolean;
  ready: boolean;
  /** Notes they put in the pool. */
  notes: number;
  score: number;
  color: string;
}

/** Someone in the notes who isn't playing ("nh:…" ids). */
export interface NotHere {
  id: string;
  name: string;
  /** Player who added them. Same-name people from different players are never merged. */
  addedBy: string;
  color: string;
}

/** A note in the pool. */
export interface PoolNote {
  id: string;
  contributor: string;
  /** The contributor's own note id, so Play again can skip notes already played. */
  sourceId: string;
  /** Person ids are session ids (player id or "nh:…"), or null. */
  note: Entry;
  /** Session id → what the contributor calls them ("Saz (Luke: Sarah)"). */
  localNames: Record<string, string>;
}

/** What a player sends in to the pool. */
export interface Contribution {
  /** Their own notes, with their own person ids. */
  notes: Entry[];
  /** Their person id → who that is in the game. */
  mapping: Record<string, PersonTarget>;
  /** Their person id → their name for them. */
  names: Record<string, string>;
}

export type PersonTarget =
  | { kind: 'player'; id: string }
  | { kind: 'notHere'; id: string }
  | { kind: 'newNotHere'; name: string };

/** The note being read right now (the host and the reader see all of it). */
export interface Question {
  poolId: string;
  note: Entry;
  contributor: string;
  localNames: Record<string, string>;
  /** Quotes: the line being asked about. */
  askLineId: string | null;
  /** Session id of the right answer. */
  answer: string;
  /** Hidden words (see words.ts for the keys). */
  masks: string[];
  /** Player id → session id they guessed (locked or still changeable). */
  guesses: Record<string, string>;
  /** Player id → true once their guess is locked. Auto-reveal waits for everyone's to be. */
  locked?: Record<string, boolean>;
  /** Player id → when they last changed their guess (the host locks it a few seconds later). */
  changedAt?: Record<string, number>;
}

export type Stage = 'draw' | 'preparing' | 'guessing' | 'revealed';

export interface HistoryItem {
  n: number;
  readerId: string;
  note: Entry;
  askLineId: string | null;
  answer: string;
  contributor: string;
  localNames: Record<string, string>;
  guesses: Record<string, string>;
}

export interface PartyState {
  name: string;
  /** Read out so friends join the right party. */
  code: string;
  hostId: string;
  settings: PartySettings;
  players: Player[];
  notHere: NotHere[];
  phase: 'lobby' | 'playing' | 'ended';
  /** Reader for each turn (player ids). */
  order: string[];
  turn: number;
  /** Notes finished in this turn. */
  inTurn: number;
  stage: Stage;
  question: Question | null;
  history: HistoryItem[];
  /** Pool notes not yet played or skipped, and all of them. */
  poolLeft: number;
  poolTotal: number;
}

export type PartyAction =
  | { t: 'settings'; settings: Partial<PartySettings> }
  /** Ready without (more) notes: you can play without adding any. */
  | { t: 'ready' }
  /** Take your notes back out to change them. */
  | { t: 'unready' }
  | { t: 'start' }
  | { t: 'draw' }
  | { t: 'skip' }
  | { t: 'lockIn'; askLineId: string | null; masks: string[] }
  /** Choose (or change to) a person. Counts straight away; lock: true locks it too (pretend players). */
  | { t: 'guess'; personId: string; lock?: boolean }
  /** Lock your guess now (the countdown ended, or Lock in now). */
  | { t: 'lockGuess' }
  /** Take back a guess that isn't locked yet. */
  | { t: 'unguess' }
  | { t: 'reveal' }
  | { t: 'next' }
  | { t: 'end' }
  | { t: 'playAgain' };

// ---------------------------------------------------------------------------
// What one player sees.
// ---------------------------------------------------------------------------

export interface MaskedLine {
  id: string;
  /** Who said it, or null when hidden (the line being asked about, or hidden by the reader). */
  who: string | null;
  asked: boolean;
  /** Jokes: the character saying it. */
  character?: string;
  text: string;
  note?: string;
  kind: QuoteKind;
}

/** The note as the guessers see it: hidden words blanked, no date, no related people, no contributor. */
export interface MaskedQuestion {
  type: EntryType;
  context: string;
  lines: MaskedLine[];
  /** Jokes: index of the first punchline line, -1 for none. */
  punchline: number;
  explicit: boolean;
}

export interface GuessOption {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
}

export interface Reveal {
  note: Entry;
  askLineId: string | null;
  answer: GuessOption;
  /** Names of players who got it right. */
  rightNames: string[];
  myGuess: GuessOption | null;
  contributorName: string;
}

export interface PartyView {
  me: string;
  isHost: boolean;
  name: string;
  code: string;
  settings: PartySettings;
  phase: PartyState['phase'];
  players: Player[];
  /** Everyone a guess can name, players first. */
  people: GuessOption[];
  summary: { notes: number; people: number; ready: number; players: number };
  turn: {
    readerId: string;
    readerName: string;
    iAmReader: boolean;
    note: number;
    of: number;
    turn: number;
    turns: number;
  } | null;
  stage: Stage;
  /** Reader only, while choosing: the whole note and its answer. */
  draft: {
    note: Entry;
    answer: GuessOption;
    /** "Luke: Sarah" style: what the contributor calls the answer. */
    answerLocalName: string | null;
    contributorName: string;
    localNames: Record<string, string>;
    /** Starting points the reader can change: the asked line and the words hidden so far. */
    askLineId: string | null;
    masks: string[];
  } | null;
  question: MaskedQuestion | null;
  myGuess: GuessOption | null;
  guessed: number;
  guessers: number;
  /** Who still has to guess. */
  waitingFor: string[];
  /** Your guess is locked (can't change any more). */
  myGuessLocked: boolean;
  /** Who has chosen but whose guess isn't locked yet. */
  choosing: string[];
  reveal: Reveal | null;
  history: {
    n: number;
    readerName: string;
    note: Entry;
    askLineId: string | null;
    answer: GuessOption;
    myGuess: GuessOption | null;
    /** null when you were the reader. */
    right: boolean | null;
  }[];
  poolLeft: number;
  /** Your earlier picks not yet played (pre-ticked when you add notes again). */
  myPicks: string[];
}
