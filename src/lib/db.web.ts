import { legacyRead, LegacyData, legacyWriteEntries, legacyWritePeople, legacyWriteSettings } from './legacyStorage';
import type { Entry, Person } from './types';

/**
 * Web preview storage: the browser's local storage, as before. (SQLite on the
 * web needs extra server headers, and the preview only ever holds test data.)
 * Same functions as db.ts; the full lists are written, the changes are ignored.
 */

export const storageKind = 'local storage (web)';

export function loadAll(): Promise<LegacyData> {
  return legacyRead();
}

export function saveEntries(all: Entry[], _upserts: Entry[], _deletes: string[]): Promise<void> {
  return legacyWriteEntries(all);
}

export function savePeople(all: Person[], _upserts: Person[], _deletes: string[]): Promise<void> {
  return legacyWritePeople(all);
}

export function saveSettings(json: string): Promise<void> {
  return legacyWriteSettings(json);
}
