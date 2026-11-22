import * as SQLite from 'expo-sqlite';

import {
  legacyRead,
  LegacyData,
  legacyWriteEntries,
  legacyWritePeople,
  legacyWriteSettings,
} from './legacyStorage';
import { isSaid, saidFromLegacy } from './said';
import type { Entry, Person } from './types';

/**
 * On the phone everything lives in a SQLite database: one row per note and per
 * person, so saving a change writes only that row, however big the jar gets.
 *
 * The first time 1.4 runs, the old key-value storage is copied in, inside one
 * transaction that only commits if every note made it across. The old storage
 * is left untouched as a fallback. If the database cannot be opened at all, the
 * app keeps using the old storage instead.
 *
 * The first time 1.6 runs, every note's date is rewritten from `saidAt` (epoch
 * ms) and `hasTime` to `said`, which keeps only the parts that are known (see
 * `said.ts`). Also all or nothing; if it fails, notes are converted as they load
 * and it is tried again next start.
 */

const DB_NAME = 'peoplejars.db';

let mode: 'sqlite' | 'legacy' = 'sqlite';
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export let storageKind = 'SQLite database';

function open(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      `);
      return db;
    })();
  }
  return dbPromise;
}

const UPSERT_ENTRY = 'INSERT INTO entries (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data';
const UPSERT_PERSON = 'INSERT INTO people (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data';
const UPSERT_KV = 'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value';

/** Runs one prepared statement for many rows. */
async function runMany(db: SQLite.SQLiteDatabase, sql: string, rows: (string | null)[][]) {
  if (!rows.length) return;
  const stmt = await db.prepareAsync(sql);
  try {
    for (const row of rows) await stmt.executeAsync(row);
  } finally {
    await stmt.finalizeAsync();
  }
}

/** Copies the pre-1.4 storage into the database, all or nothing. */
async function migrate(db: SQLite.SQLiteDatabase) {
  const old = await legacyRead();
  const entries = old.entries.filter(
    (e): e is { id: string } => !!e && typeof e === 'object' && typeof (e as { id?: unknown }).id === 'string',
  );
  await db.withTransactionAsync(async () => {
    await runMany(db, UPSERT_ENTRY, entries.map((e) => [e.id, JSON.stringify(e)]));
    await runMany(db, UPSERT_PERSON, old.people.filter((p) => p && typeof p.id === 'string').map((p) => [p.id, JSON.stringify(p)]));
    if (old.settingsRaw) await db.runAsync(UPSERT_KV, 'settings', old.settingsRaw);
    const copied = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM entries');
    const distinct = new Set(entries.map((e) => e.id)).size;
    // Throwing rolls the whole copy back; the old storage is still read next time.
    if ((copied?.n ?? 0) < distinct) throw new Error(`Copied ${copied?.n} of ${distinct} notes`);
    await db.runAsync(UPSERT_KV, 'migratedFromAsyncStorage', new Date().toISOString());
  });
}

/** A stored note rewritten with `said` in place of `saidAt` and `hasTime`, or null if it needs no change. */
function withSaid(data: string): string | null {
  let raw: unknown;
  try {
    raw = JSON.parse(data);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const { saidAt, hasTime, ...rest } = raw as Record<string, unknown>;
  if (!('saidAt' in raw) && !('hasTime' in raw) && 'said' in raw) return null;
  return JSON.stringify({ ...rest, said: isSaid(rest.said) ? rest.said : saidFromLegacy(saidAt, hasTime) });
}

/** 1.6: rewrites every note's date as `said`, all or nothing. */
async function migrateDates(db: SQLite.SQLiteDatabase) {
  const rows = await db.getAllAsync<{ id: string; data: string }>('SELECT id, data FROM entries');
  const changed: string[][] = [];
  for (const row of rows) {
    const data = withSaid(row.data);
    if (data != null) changed.push([data, row.id]);
  }
  await db.withTransactionAsync(async () => {
    await runMany(db, 'UPDATE entries SET data = ? WHERE id = ?', changed);
    await db.runAsync(UPSERT_KV, 'datesAsText', new Date().toISOString());
  });
}

export async function loadAll(): Promise<LegacyData> {
  let db: SQLite.SQLiteDatabase;
  try {
    db = await open();
    const done = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', 'migratedFromAsyncStorage');
    if (!done) await migrate(db);
  } catch (err) {
    console.warn('People Jars: database unavailable, using the old storage', err);
    mode = 'legacy';
    storageKind = 'key-value storage (fallback)';
    return legacyRead();
  }
  try {
    const datesDone = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', 'datesAsText');
    if (!datesDone) await migrateDates(db);
  } catch (err) {
    // Nothing is lost: normalizeEntry converts old dates as they load, and this runs again next start.
    console.warn('People Jars: could not rewrite note dates yet', err);
  }
  const [entryRows, peopleRows, settingsRow] = await Promise.all([
    db.getAllAsync<{ data: string }>('SELECT data FROM entries ORDER BY rowid'),
    db.getAllAsync<{ data: string }>('SELECT data FROM people ORDER BY rowid'),
    db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', 'settings'),
  ]);
  const parse = (s: string): unknown => {
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  };
  return {
    entries: entryRows.map((r) => parse(r.data)).filter(Boolean),
    people: peopleRows.map((r) => parse(r.data)).filter(Boolean) as Person[],
    settingsRaw: settingsRow?.value ?? null,
  };
}

/** Saves what changed: `upserts` are new or edited notes, `deletes` are removed ids. */
export async function saveEntries(all: Entry[], upserts: Entry[], deletes: string[]): Promise<void> {
  if (mode === 'legacy') return legacyWriteEntries(all);
  if (!upserts.length && !deletes.length) return;
  const db = await open();
  await db.withTransactionAsync(async () => {
    await runMany(db, UPSERT_ENTRY, upserts.map((e) => [e.id, JSON.stringify(e)]));
    await runMany(db, 'DELETE FROM entries WHERE id = ?', deletes.map((id) => [id]));
  });
}

export async function savePeople(all: Person[], upserts: Person[], deletes: string[]): Promise<void> {
  if (mode === 'legacy') return legacyWritePeople(all);
  if (!upserts.length && !deletes.length) return;
  const db = await open();
  await db.withTransactionAsync(async () => {
    await runMany(db, UPSERT_PERSON, upserts.map((p) => [p.id, JSON.stringify(p)]));
    await runMany(db, 'DELETE FROM people WHERE id = ?', deletes.map((id) => [id]));
  });
}

export async function saveSettings(json: string): Promise<void> {
  if (mode === 'legacy') return legacyWriteSettings(json);
  const db = await open();
  await db.runAsync(UPSERT_KV, 'settings', json);
}
