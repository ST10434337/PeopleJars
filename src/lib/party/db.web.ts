/**
 * Web preview version of the party database: kept in memory (SQLite on the web
 * needs extra server headers, and the preview only holds test data). Same
 * functions as db.ts.
 */
import type { PartyDb } from './db';
import type { PoolNote } from './types';

export type { PartyDb } from './db';

export const PARTY_DB = 'party.db';
export const PRETEND_PARTY_DB = 'pretend-party.db';

export async function deleteLeftoverPartyDb(_name?: string): Promise<void> {}

export async function openPartyDb(_name?: string): Promise<PartyDb> {
  const pool = new Map<string, { note: PoolNote; used: boolean }>();
  return {
    async addNotes(notes) {
      for (const n of notes) pool.set(n.id, { note: n, used: false });
    },
    async removeContributor(playerId) {
      for (const [id, row] of pool) if (row.note.contributor === playerId) pool.delete(id);
    },
    async counts() {
      const byPlayer: Record<string, number> = {};
      let left = 0;
      for (const row of pool.values()) {
        byPlayer[row.note.contributor] = (byPlayer[row.note.contributor] ?? 0) + 1;
        if (!row.used) left++;
      }
      return { total: pool.size, left, byPlayer };
    },
    async drawRandom() {
      const unused = [...pool.values()].filter((r) => !r.used);
      return unused.length ? unused[Math.floor(Math.random() * unused.length)].note : null;
    },
    async markUsed(id) {
      const row = pool.get(id);
      if (row) row.used = true;
    },
    async clearPool() {
      pool.clear();
    },
    async saveState() {},
    async destroy() {
      pool.clear();
    },
  };
}
