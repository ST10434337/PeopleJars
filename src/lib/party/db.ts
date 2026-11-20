/**
 * The host's party database: its own SQLite file, separate from the jar, so
 * ending a party is just deleting the file and a party can never touch your
 * notes. The pool is one row per note, so 8 players × 1,000 notes stays quick;
 * the rest of the game (players, scores, history) is one small JSON row.
 * The web preview uses db.web.ts (memory) instead.
 */
import * as SQLite from 'expo-sqlite';

import type { PoolNote } from './types';

/** Your party, and the pretend party you can join for testing (both deleted when they end). */
export const PARTY_DB = 'party.db';
export const PRETEND_PARTY_DB = 'pretend-party.db';

export interface PartyDb {
  /** keepExisting: leave notes already in the pool as they are (adding mid-game), instead of replacing them. */
  addNotes(notes: PoolNote[], opts?: { keepExisting?: boolean }): Promise<void>;
  removeContributor(playerId: string): Promise<void>;
  /** Total and unplayed notes, overall and per contributor. */
  counts(): Promise<{ total: number; left: number; byPlayer: Record<string, number> }>;
  /** A random unplayed note, or null when the pool is empty. */
  drawRandom(): Promise<PoolNote | null>;
  markUsed(id: string): Promise<void>;
  /** Empty the pool (Play again). */
  clearPool(): Promise<void>;
  saveState(json: string): Promise<void>;
  /** The last saved game (see PartyHost.resume), or null. */
  loadState(): Promise<string | null>;
  /** Close and delete the file. */
  destroy(): Promise<void>;
}

/**
 * The saved game in a party file left behind (the app closed mid-party), without
 * keeping it open. Null when there's none; an empty or broken file is deleted.
 */
export async function peekPartyDb(name: string = PARTY_DB): Promise<string | null> {
  let value: string | null = null;
  try {
    const db = await SQLite.openDatabaseAsync(name);
    try {
      const table = await db.getFirstAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'kv'");
      if (table) value = (await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', ['state']))?.value ?? null;
    } finally {
      await db.closeAsync();
    }
  } catch {
    value = null;
  }
  if (!value) await deleteLeftoverPartyDb(name);
  return value;
}

/** Deletes a party file left behind by a crash or a killed app. Safe to call any time that party isn't open. */
export async function deleteLeftoverPartyDb(name: string = PARTY_DB): Promise<void> {
  try {
    await SQLite.deleteDatabaseAsync(name);
  } catch {
    // No file: nothing to clean up.
  }
}

/** keep: open the file as it is (resuming); otherwise any old file is deleted first. */
export async function openPartyDb(name: string = PARTY_DB, opts?: { keep?: boolean }): Promise<PartyDb> {
  if (!opts?.keep) await deleteLeftoverPartyDb(name);
  const db = await SQLite.openDatabaseAsync(name);
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS pool (
      id TEXT PRIMARY KEY NOT NULL,
      contributor TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS pool_unused ON pool (used);
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  `);

  let open = true;
  return {
    async addNotes(notes, opts) {
      if (!notes.length) return;
      const verb = opts?.keepExisting ? 'INSERT OR IGNORE' : 'INSERT OR REPLACE';
      await db.withTransactionAsync(async () => {
        const stmt = await db.prepareAsync(`${verb} INTO pool (id, contributor, used, data) VALUES (?, ?, 0, ?)`);
        try {
          for (const n of notes) await stmt.executeAsync([n.id, n.contributor, JSON.stringify(n)]);
        } finally {
          await stmt.finalizeAsync();
        }
      });
    },
    async removeContributor(playerId) {
      await db.runAsync('DELETE FROM pool WHERE contributor = ?', [playerId]);
    },
    async counts() {
      const rows = await db.getAllAsync<{ contributor: string; total: number; remaining: number }>(
        'SELECT contributor, COUNT(*) AS total, SUM(CASE WHEN used = 0 THEN 1 ELSE 0 END) AS remaining FROM pool GROUP BY contributor',
      );
      const byPlayer: Record<string, number> = {};
      let total = 0;
      let left = 0;
      for (const r of rows) {
        byPlayer[r.contributor] = r.total;
        total += r.total;
        left += r.remaining ?? 0;
      }
      return { total, left, byPlayer };
    },
    async drawRandom() {
      const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM pool WHERE used = 0 ORDER BY RANDOM() LIMIT 1');
      return row ? (JSON.parse(row.data) as PoolNote) : null;
    },
    async markUsed(id) {
      await db.runAsync('UPDATE pool SET used = 1 WHERE id = ?', [id]);
    },
    async clearPool() {
      await db.runAsync('DELETE FROM pool');
    },
    async saveState(json) {
      if (!open) return;
      await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', ['state', json]);
    },
    async loadState() {
      const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', ['state']);
      return row?.value ?? null;
    },
    async destroy() {
      if (!open) return;
      open = false;
      try {
        await db.closeAsync();
      } finally {
        await deleteLeftoverPartyDb(name);
      }
    },
  };
}
