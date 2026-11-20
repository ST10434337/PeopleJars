/**
 * The one party this phone is in, as the host or as a player. Screens use
 * useParty() / usePartyView() and the same PartySession calls either way.
 */
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSyncExternalStore } from 'react';

import { getTransport } from '../nearby';
import { explainProblem } from '../nearby/transport';
import type { Transport } from '../nearby/transport';
import { PartyClient } from './client';
import { deleteLeftoverPartyDb, PARTY_DB, PRETEND_PARTY_DB } from './db';
import { PartyHost } from './host';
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
  return session;
}

/** Leaves (or, for the host, ends) the party and deletes everything from it on this phone. */
export async function endParty(): Promise<void> {
  const party = current;
  setCurrent(null);
  await party?.destroy();
}

/** At app start: a party file can only be left over from a crash, so delete it. */
export function cleanUpAfterCrash(): void {
  if (current) return;
  deleteLeftoverPartyDb(PARTY_DB).catch(() => {});
  deleteLeftoverPartyDb(PRETEND_PARTY_DB).catch(() => {});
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

/** What `me` sees in the current party, or null when there is none. */
export function usePartyView(me: string): PartyView | null {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return current?.view(me) ?? null;
}
