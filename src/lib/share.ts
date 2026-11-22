/**
 * Share with a friend: what goes over the connection.
 *
 * 1. On connecting, both phones send `hello` (phone id, Me name, a random nonce).
 *    Both nonces make the 4-digit code both screens show, so people can check
 *    they reached the right phone.
 * 2. The sender sends `offer` (how many notes and parts), then the package split
 *    into `part`s, because one message has to stay small (see MAX_TEXT).
 * 3. The receiver looks through them and answers `reply` (how many it added) or
 *    `decline`. Either side can send `cancel`.
 *
 * Notes travel with the sender's person ids as plain refs, plus a list of who
 * those refs are: the sender, the receiver, or someone else.
 */
import { directPeople, mapPeople, normalizeEntry } from './model';
import { MAX_TEXT } from './nearby/transport';
import type { Entry, Person } from './types';

/**
 * Raise this whenever what goes between phones changes. Both phones check the
 * other's hello and hang up on a different version, before anything is sent.
 * 1: first version (no check). 2: dates keep only what is known (`said`), 1.6.
 */
export const SHARE_VERSION = 2;

/**
 * Put in front of the name a phone shows while sharing. Every People Jars phone
 * uses the same Nearby service, so this keeps Share from listing party lobbies
 * (and the Party from listing phones that are sharing).
 */
export const SHARE_TAG = 'share:';

export type ShareRole = 'sender' | 'receiver' | 'other';

export interface SharedPerson {
  /** The sender's id for this person: only meaningful inside one package. */
  ref: string;
  /** What the sender calls them. */
  name: string;
  color: string;
  role: ShareRole;
}

export interface SharePackage {
  people: SharedPerson[];
  notes: Entry[];
}

export type ShareMsg =
  | { t: 'hello'; v: number; phoneId: string; name: string; nonce: string }
  | { t: 'offer'; id: string; notes: number; parts: number }
  | { t: 'part'; id: string; i: number; data: string }
  | { t: 'reply'; id: string; added: number; skipped: number }
  | { t: 'decline'; id: string }
  | { t: 'cancel' };

export const encodeMsg = (m: ShareMsg): string => JSON.stringify(m);

export function decodeMsg(text: string): ShareMsg | null {
  try {
    const m = JSON.parse(text) as ShareMsg;
    return m && typeof m === 'object' && typeof m.t === 'string' ? m : null;
  } catch {
    return null;
  }
}

/** Room left in each message for the part's own wrapping. */
const PART_SIZE = MAX_TEXT - 200;

/**
 * Splits text into pieces that each stay under PART_SIZE once written inside a
 * message. That is measured escaped, not raw: the package is JSON, so every
 * quote mark in it takes two characters when wrapped in another JSON string.
 */
export function splitIntoParts(text: string): string[] {
  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    let size = Math.min(PART_SIZE, text.length - start);
    let piece = text.slice(start, start + size);
    while (size > 1 && JSON.stringify(piece).length > PART_SIZE) {
      size = Math.floor(size * 0.8);
      piece = text.slice(start, start + size);
    }
    parts.push(piece);
    start += size;
  }
  return parts.length ? parts : [''];
}

export function newNonce(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/**
 * The same 4 digits on both phones, made from both phones' nonces. It only helps
 * people check they connected to the right phone; it is not a security measure.
 */
export function pairCode(a: string, b: string): string {
  const s = [a, b].sort().join(':');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return String((h >>> 0) % 10000).padStart(4, '0');
}

/** Everyone a note mentions: who said, told or is the subject of it, and related people. */
export function peopleInNotes(notes: Entry[]): string[] {
  const ids = new Set<string>();
  for (const e of notes) {
    for (const id of directPeople(e)) ids.add(id);
    for (const r of e.related) ids.add(r.id);
  }
  return [...ids];
}

/** Packs notes for sending. Favourites, dates added and who sent them before stay behind. */
export function buildPackage(
  notes: Entry[],
  peopleById: Record<string, Person>,
  roleOf: (personId: string) => ShareRole,
): SharePackage {
  const people = peopleInNotes(notes)
    .map((id) => peopleById[id])
    .filter((p): p is Person => !!p)
    .map((p) => ({ ref: p.id, name: p.name, color: p.color, role: roleOf(p.id) }));
  const packed = notes.map((e) => {
    const { sharedBy: _sharedBy, ...rest } = e;
    return { ...rest, starred: false, source: 'shared' as const };
  });
  return { people, notes: packed };
}

/** In a receiver's mapping, someone who will be added as a new person. */
export const NEW_PERSON = 'new:';

/**
 * Turns the ticked notes of a package into notes and people for this phone.
 * `mapping` gives each ref an existing person id, or `new:<ref>` to add them
 * (unless someone by that name exists by then). Returns what to save, and the
 * final person id for every ref.
 */
export function acceptPackage(
  pkg: SharePackage,
  chosen: Entry[],
  mapping: Record<string, string>,
  people: Person[],
  fromName: string,
  makeId: () => string,
): { entries: Entry[]; newPeople: Person[]; idFor: Record<string, string> } {
  const used = new Set(peopleInNotes(chosen));
  const idFor: Record<string, string> = {};
  const newPeople: Person[] = [];
  const now = Date.now();
  for (const p of pkg.people) {
    const target = mapping[p.ref];
    if (!target) continue;
    if (!target.startsWith(NEW_PERSON)) {
      idFor[p.ref] = target;
      continue;
    }
    if (!used.has(p.ref)) continue;
    const existing = [...people, ...newPeople].find((x) => x.name.toLowerCase() === p.name.toLowerCase());
    if (existing) {
      idFor[p.ref] = existing.id;
      continue;
    }
    const person: Person = { id: makeId(), name: p.name, color: p.color, createdAt: now };
    newPeople.push(person);
    idFor[p.ref] = person.id;
  }
  const entries: Entry[] = chosen.map((n) => ({
    ...mapPeople(n, (ref) => idFor[ref] ?? null),
    id: makeId(),
    createdAt: now,
    source: 'shared',
    sharedBy: fromName,
    starred: false,
  }));
  return { entries, newPeople, idFor };
}

const ROLES: ShareRole[] = ['sender', 'receiver', 'other'];

/** Unpacks what arrived, checking everything: it came from another phone. Null if it is not a package. */
export function readPackage(json: string, makeId: () => string): SharePackage | null {
  let data: { people?: unknown; notes?: unknown };
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (!data || !Array.isArray(data.people) || !Array.isArray(data.notes)) return null;

  const people: SharedPerson[] = [];
  const refs = new Set<string>();
  for (const raw of data.people as Partial<SharedPerson>[]) {
    if (!raw || typeof raw.ref !== 'string' || refs.has(raw.ref)) continue;
    const name = typeof raw.name === 'string' ? raw.name.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
    if (!name) continue;
    refs.add(raw.ref);
    people.push({
      ref: raw.ref,
      name,
      color: typeof raw.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color : '#7A6F80',
      role: ROLES.includes(raw.role as ShareRole) ? (raw.role as ShareRole) : 'other',
    });
  }

  const notes: Entry[] = [];
  for (const raw of data.notes) {
    const entry = normalizeEntry(raw, makeId);
    if (!entry || entry.lines.length === 0) continue;
    // Drop any person reference the package does not explain.
    notes.push(mapPeople(entry, (id) => (refs.has(id) ? id : null)));
  }
  return { people, notes };
}
