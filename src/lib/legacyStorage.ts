import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Entry, Person } from './types';

/**
 * The key-value storage used up to version 1.3: people and settings as single
 * values, notes split into chunks of 200. On Android it is now only read once,
 * to move everything into the SQLite database (and is left in place as a
 * fallback). The web preview keeps using it.
 */

export const K_PEOPLE = 'pj:people';
export const K_SETTINGS = 'pj:settings';
const K_CHUNK_COUNT = 'pj:entries:count';
const chunkKey = (i: number) => `pj:entries:${i}`;
const CHUNK_SIZE = 200;

let lastChunks: string[] = [];

export interface LegacyData {
  people: Person[];
  settingsRaw: string | null;
  /** Raw stored notes; the store normalizes them. */
  entries: unknown[];
}

export async function legacyRead(): Promise<LegacyData> {
  const [p, s, count] = await Promise.all([
    AsyncStorage.getItem(K_PEOPLE),
    AsyncStorage.getItem(K_SETTINGS),
    AsyncStorage.getItem(K_CHUNK_COUNT),
  ]);
  const n = Number(count ?? '0') || 0;
  const entries: unknown[] = [];
  const chunks: string[] = [];
  if (n) {
    const pairs = await AsyncStorage.multiGet(Array.from({ length: n }, (_, i) => chunkKey(i)));
    for (const [, value] of pairs) {
      if (!value) continue;
      chunks.push(value);
      entries.push(...(JSON.parse(value) as unknown[]));
    }
  }
  // Only trust the cache when every chunk was present; otherwise the next save rewrites all.
  lastChunks = chunks.length === n ? chunks : [];
  return { people: p ? (JSON.parse(p) as Person[]) : [], settingsRaw: s, entries };
}

export async function legacyWriteEntries(entries: Entry[]): Promise<void> {
  const chunks: string[] = [];
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    chunks.push(JSON.stringify(entries.slice(i, i + CHUNK_SIZE)));
  }
  const sets: [string, string][] = [];
  chunks.forEach((c, i) => {
    if (lastChunks[i] !== c) sets.push([chunkKey(i), c]);
  });
  if (chunks.length !== lastChunks.length) sets.push([K_CHUNK_COUNT, String(chunks.length)]);
  const removes: string[] = [];
  for (let i = chunks.length; i < lastChunks.length; i++) removes.push(chunkKey(i));
  if (sets.length) await AsyncStorage.multiSet(sets);
  if (removes.length) await AsyncStorage.multiRemove(removes);
  lastChunks = chunks;
}

export async function legacyWritePeople(people: Person[]): Promise<void> {
  await AsyncStorage.setItem(K_PEOPLE, JSON.stringify(people));
}

export async function legacyWriteSettings(json: string): Promise<void> {
  await AsyncStorage.setItem(K_SETTINGS, json);
}
