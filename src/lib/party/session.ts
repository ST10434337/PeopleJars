/**
 * The one party this phone is in, as the host or as a player. Screens use
 * useParty() / usePartyView() and the same PartySession calls either way.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSyncExternalStore } from 'react';

import { getTransport } from '../nearby';
import { explainProblem } from '../nearby/transport';
import type { Transport } from '../nearby/transport';
import { PartyClient } from './client';
import { deleteLeftoverPartyDb, PARTY_DB, peekPartyDb, PRETEND_PARTY_DB } from './db';
import { PartyHost, Snapshot } from './host';
import { PartyHostLink } from './link';
import { pretendJoinTransport, stopPretendParty } from './pretendParty';
import type { Contribution, PartyAction, PartyView } from './types';

export interface PartySession {
  role: 'host' | 'player';
  subscribe(fn: () => void): () => void;
  view(me: string): PartyView | null;
  act(me: string, a: PartyAction): Promise<void>;
  contribute(me: string, c: Contribution): Promise<{ added: number; skipped: number }>;
  lastPicks(me: string): string[];
  /** Host only: pretend players. */
  addBot(): void;
  removeBot(id: string): Promise<void>;
  /** Players: 'lost' when the host's phone dropped out, 'ended' when the host ended the party. */
  status: 'ok' | 'lost' | 'rejoining' | 'ended';
  /** Host: why friends can't join (Nearby couldn't start), or null. */
  problem: { title: string; body: string; openSettings: boolean; detail: string } | null;
  /** Host: try making the lobby visible again. Player: rejoin after a drop. */
  retry(): Promise<void>;
  destroy(): Promise<void>;
}

class HostSession implements PartySession {
  readonly role = 'host' as const;
  status = 'ok' as const;
  problem: PartySession['problem'] = null;
  private link: PartyHostLink | null = null;

  constructor(
    readonly host: PartyHost,
    private transport: Transport | null,
  ) {}

  subscribe = (fn: () => void) => this.host.subscribe(fn);
  view = (me: string) => this.host.view(me);
  act = (me: string, a: PartyAction) => this.host.act(me, a);
  contribute = (me: string, c: Contribution) => this.host.contribute(me, c);
  lastPicks = (me: string) => this.host.lastPicks(me);
  addBot = () => this.host.addBot();
  removeBot = (id: string) => this.host.removeBot(id);

  /** Makes the lobby visible to friends' phones (real Nearby only). */
  async retry() {
    if (!this.transport) return;
    await this.link?.stop();
    this.link = new PartyHostLink(this.host, this.transport);
    try {
      await this.link.start();
      this.problem = null;
    } catch (e) {
      this.problem = explainProblem(e);
      await this.link.stop();
      this.link = null;
    }
    this.host.touch();
  }

  async destroy() {
    await this.link?.stop();
    await this.host.destroy();
  }
}

class PlayerSession implements PartySession {
  readonly role = 'player' as const;
  problem = null;

  constructor(readonly client: PartyClient) {}

  get status(): PartySession['status'] {
    const s = this.client.status;
    return s === 'lost' ? 'lost' : s === 'rejoining' ? 'rejoining' : s === 'ended' ? 'ended' : 'ok';
  }

  subscribe = (fn: () => void) => this.client.subscribe(fn);
  view = () => this.client.viewFor();
  act = (_me: string, a: PartyAction) => this.client.act(a);
  contribute = (_me: string, c: Contribution) => this.client.contribute(c);
  lastPicks = () => this.client.lastPicks();
  addBot = () => {};
  removeBot = async () => {};

  async retry() {
    await this.client.rejoin();
  }

  async destroy() {
    await this.client.destroy();
    if (this.client.kind === 'pretend') await stopPretendParty();
  }
}

// ---------------------------------------------------------------------------

let current: PartySession | null = null;
/** Bumped whenever the party changes in any way, so useSyncExternalStore sees a new snapshot. */
let version = 0;
const listeners = new Set<() => void>();
let unsubCurrent: (() => void) | null = null;

const bump = () => {
  version++;
  // While playing in someone's party, keep 'when' fresh (at most once a minute), so the
  // 30 minutes to rejoin count from the last moment you were in it.
  if (current?.role === 'player' && remembered && Date.now() - remembered.at > 60_000) {
    remember({ ...remembered, at: Date.now() });
  }
  for (const fn of [...listeners]) fn();
};

/**
 * The screen stays on for the whole party (not per screen), because a phone
 * that locks may drop the connection. Failures (e.g. a browser without wake
 * lock) are ignored.
 */
const AWAKE_TAG = 'jar-party';
function stayAwake(on: boolean) {
  (on ? activateKeepAwakeAsync(AWAKE_TAG) : deactivateKeepAwake(AWAKE_TAG)).catch(() => {});
}

function setCurrent(next: PartySession | null) {
  if (next && !current) stayAwake(true);
  if (!next && current) stayAwake(false);
  unsubCurrent?.();
  unsubCurrent = null;
  current = next;
  if (next) unsubCurrent = next.subscribe(bump);
  bump();
}

export function getParty(): PartySession | null {
  return current;
}

/**
 * The connection for joining a friend's party: real Nearby where the app has
 * it; in development without it (Expo Go, web), the pretend party.
 */
export function joinTransport(): Transport | null {
  const t = getTransport();
  if (t?.kind === 'nearby') return t;
  return __DEV__ ? pretendJoinTransport() : null;
}

export async function hostParty(name: string, host: { id: string; name: string }): Promise<PartySession> {
  if (current) await endParty();
  await stopPretendParty();
  savedParty = null; // a new party replaces any game left behind
  const h = await PartyHost.create(name, host);
  const t = getTransport();
  const session = new HostSession(h, t?.kind === 'nearby' ? t : null);
  setCurrent(session);
  // Friends can only join over real Nearby; without it you still play with pretend players.
  if (t?.kind === 'nearby') await session.retry();
  return session;
}

/** A client that has joined becomes the current party. */
export async function becomePlayer(client: PartyClient): Promise<PartySession> {
  if (current) await endParty();
  const session = new PlayerSession(client);
  setCurrent(session);
  const joined = client.joined;
  if (joined && client.kind === 'nearby') remember({ ...joined, at: Date.now() });
  return session;
}

/** Leaves (or, for the host, ends) the party and deletes everything from it on this phone. */
export async function endParty(): Promise<void> {
  const party = current;
  if (party?.role === 'player') forget(); // leaving on purpose: nothing to rejoin
  setCurrent(null);
  await party?.destroy();
}

// ---------------------------------------------------------------------------
// Getting back in after the app closes (by accident, or Android closed it).
// ---------------------------------------------------------------------------

/**
 * How long a party can be picked up again after the app closes. After that the
 * host's saved game (quotes included) is deleted, and players' phones forget it.
 */
export const RESUME_WINDOW_MS = 30 * 60_000;

/** A game this phone was hosting when the app closed. */
export interface SavedParty {
  name: string;
  savedAt: number;
  phase: 'lobby' | 'playing';
  players: number;
}

/** A party this phone was playing in when the app closed: just its name and code. */
export interface RememberedParty {
  name: string;
  code: string;
  at: number;
}

const REMEMBERED_KEY = 'pj:lastParty';
let savedParty: SavedParty | null = null;
let remembered: RememberedParty | null = null;

function remember(r: RememberedParty) {
  remembered = r;
  AsyncStorage.setItem(REMEMBERED_KEY, JSON.stringify(r)).catch(() => {});
}

function forget() {
  if (!remembered) return;
  remembered = null;
  AsyncStorage.removeItem(REMEMBERED_KEY).catch(() => {});
  bump();
}

/** Forget the party this phone was in (Forget on the Party tab). */
export function forgetRememberedParty(): void {
  forget();
}

/**
 * At app start. The pretend party never survives. A game this phone was hosting is
 * offered for resuming if it was going on within the last 30 minutes; otherwise
 * it's deleted. Same window for a party this phone had joined.
 */
export async function checkLeftoverParties(): Promise<void> {
  deleteLeftoverPartyDb(PRETEND_PARTY_DB).catch(() => {});
  if (current) return;
  const now = Date.now();

  const raw = await peekPartyDb(PARTY_DB).catch(() => null);
  let snap: Snapshot | null = null;
  try {
    snap = raw ? (JSON.parse(raw) as Snapshot) : null;
  } catch {
    snap = null;
  }
  const st = snap?.state;
  if (snap && st && st.phase !== 'ended' && now - snap.savedAt < RESUME_WINDOW_MS) {
    savedParty = { name: st.name, savedAt: snap.savedAt, phase: st.phase, players: st.players.length };
  } else {
    savedParty = null;
    if (raw) await deleteLeftoverPartyDb(PARTY_DB).catch(() => {});
  }

  try {
    const r = JSON.parse((await AsyncStorage.getItem(REMEMBERED_KEY)) ?? 'null') as RememberedParty | null;
    remembered = r && typeof r.name === 'string' && typeof r.code === 'string' && now - r.at < RESUME_WINDOW_MS ? r : null;
    if (!remembered) await AsyncStorage.removeItem(REMEMBERED_KEY);
  } catch {
    remembered = null;
  }
  bump();
}

/** Pick up the game this phone was hosting. Null if it couldn't be read. */
export async function resumeParty(): Promise<PartySession | null> {
  if (current) await endParty();
  savedParty = null;
  const h = await PartyHost.resume();
  if (!h) {
    bump();
    return null;
  }
  const t = getTransport();
  const session = new HostSession(h, t?.kind === 'nearby' ? t : null);
  setCurrent(session);
  if (t?.kind === 'nearby') await session.retry();
  return session;
}

export async function discardSavedParty(): Promise<void> {
  savedParty = null;
  bump();
  await deleteLeftoverPartyDb(PARTY_DB).catch(() => {});
}


function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const getVersion = () => version;

export function useParty(): PartySession | null {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return current;
}

export function useSavedParty(): SavedParty | null {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return savedParty;
}

export function useRememberedParty(): RememberedParty | null {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return remembered;
}

/** What `me` sees in the current party, or null when there is none. */
export function usePartyView(me: string): PartyView | null {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return current?.view(me) ?? null;
}
