/**
 * The one party this phone is in (step 5: always as the host). Screens use
 * useParty() for the host object and usePartyView() for what they should show.
 */
import { useSyncExternalStore } from 'react';

import { deleteLeftoverPartyDb } from './db';
import { PartyHost } from './host';
import type { PartyView } from './types';

let current: PartyHost | null = null;
const listeners = new Set<() => void>();
const notify = () => {
  for (const fn of [...listeners]) fn();
};

export function getParty(): PartyHost | null {
  return current;
}

export async function hostParty(name: string, host: { id: string; name: string }): Promise<PartyHost> {
  if (current) await endParty();
  current = await PartyHost.create(name, host);
  notify();
  return current;
}

/** Ends the party and deletes all its data (the pool, players, scores). */
export async function endParty(): Promise<void> {
  const party = current;
  current = null;
  notify();
  await party?.destroy();
}

/** At app start: a party file can only be left over from a crash, so delete it. */
export function cleanUpAfterCrash(): void {
  if (!current) deleteLeftoverPartyDb().catch(() => {});
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  let unsubParty = current?.subscribe(fn);
  let party = current;
  const onSwap = () => {
    if (party === current) return;
    unsubParty?.();
    party = current;
    unsubParty = current?.subscribe(fn);
  };
  listeners.add(onSwap);
  return () => {
    listeners.delete(fn);
    listeners.delete(onSwap);
    unsubParty?.();
  };
}

export function useParty(): PartyHost | null {
  return useSyncExternalStore(subscribe, getParty, getParty);
}

/** What `me` sees in the current party, or null when there is none. */
export function usePartyView(me: string): PartyView | null {
  const snapshot = () => current?.view(me) ?? null;
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
