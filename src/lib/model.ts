import { isSaid, saidFromLegacy } from './said';
import type { Entry, EntryType, QuoteKind, QuoteLine, RelatedRef } from './types';

export const TYPE_LABEL: Record<EntryType, string> = { quote: 'Quote', joke: 'Joke', fact: 'Fact' };

const asString = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

/**
 * Brings a stored or restored note up to the current shape. Notes saved before
 * jokes and facts existed have no type, so they become quotes. Notes from before
 * 1.6 have `saidAt` and `hasTime` instead of `said`.
 */
export function normalizeEntry(raw: unknown, makeId: () => string): Entry | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Partial<Entry> & Record<string, unknown>;
  if (typeof e.id !== 'string' || !Array.isArray(e.lines)) return null;
  const type: EntryType = e.type === 'joke' || e.type === 'fact' ? e.type : 'quote';
  const lines: QuoteLine[] = (e.lines as unknown[]).filter(Boolean).map((rawLine) => {
    const l = rawLine as Partial<QuoteLine>;
    const line: QuoteLine = {
      id: typeof l.id === 'string' && l.id ? l.id : makeId(),
      personId: type === 'quote' && typeof l.personId === 'string' ? l.personId : null,
      text: asString(l.text),
      kind: l.kind === 'paraphrase' ? 'paraphrase' : 'direct',
    };
    if (type === 'joke') line.character = asString(l.character);
    if (l.note) line.note = asString(l.note);
    return line;
  });
  const related: RelatedRef[] = Array.isArray(e.related)
    ? (e.related as RelatedRef[]).filter((r) => r && r.kind === 'person' && typeof r.id === 'string')
    : [];
  const punchlineId =
    type === 'joke' && typeof e.punchlineId === 'string' && lines.some((l) => l.id === e.punchlineId) ? e.punchlineId : null;
  const entry: Entry = {
    id: e.id,
    type,
    ownerId: type !== 'quote' && typeof e.ownerId === 'string' ? e.ownerId : null,
    lines,
    context: type === 'fact' ? '' : asString(e.context),
    punchlineId,
    related,
    said: isSaid(e.said) ? e.said : saidFromLegacy(e.saidAt, e.hasTime),
    explicit: !!e.explicit,
    starred: !!e.starred,
    createdAt: typeof e.createdAt === 'number' ? e.createdAt : Date.now(),
    source: e.source === 'import' || e.source === 'shared' ? e.source : 'manual',
  };
  if (typeof e.sharedBy === 'string' && e.sharedBy) entry.sharedBy = e.sharedBy;
  return entry;
}

/** Same date and same words = the same note. Used to spot duplicates when importing or receiving notes. */
export function noteSignature(said: string | null, texts: string[]): string {
  return `${said ?? 'x'}|${texts.join('|').toLowerCase()}`;
}

export interface Credit {
  personId: string | null;
  kind: QuoteKind;
}

/** Who gets credit for saying something in this note: each quote line, or the joke teller once. Facts: nobody. */
export function credits(e: Entry): Credit[] {
  if (e.type === 'quote') return e.lines.map((l) => ({ personId: l.personId, kind: l.kind }));
  if (e.type === 'joke') return [{ personId: e.ownerId, kind: e.lines[0]?.kind ?? 'direct' }];
  return [];
}

/** How a person is part of a note: said/told/is the subject of it, only related to it, or not at all. */
export function involvement(e: Entry, personId: string): 'direct' | 'related' | null {
  if (e.ownerId === personId) return 'direct';
  if (e.type === 'quote' && e.lines.some((l) => l.personId === personId)) return 'direct';
  if (e.related.some((r) => r.id === personId)) return 'related';
  return null;
}

/** Every person directly in a note (not related ones). */
export function directPeople(e: Entry): string[] {
  const ids = new Set<string>();
  if (e.ownerId) ids.add(e.ownerId);
  if (e.type === 'quote') for (const l of e.lines) if (l.personId) ids.add(l.personId);
  return [...ids];
}

/** Rewrites every person reference. Return null from `map` to remove the reference. */
export function mapPeople(e: Entry, map: (id: string) => string | null): Entry {
  const seen = new Set<string>();
  const related: RelatedRef[] = [];
  for (const r of e.related) {
    const id = map(r.id);
    if (id && !seen.has(id)) {
      seen.add(id);
      related.push({ kind: 'person', id });
    }
  }
  return {
    ...e,
    ownerId: e.ownerId ? map(e.ownerId) : null,
    lines: e.lines.map((l) => (l.personId ? { ...l, personId: map(l.personId) } : l)),
    related,
  };
}

export function mentionsPerson(e: Entry, id: string): boolean {
  return e.ownerId === id || e.related.some((r) => r.id === id) || e.lines.some((l) => l.personId === id);
}

/** Index of the first punchline line, or -1 when there is none. */
export function punchlineIndex(e: Pick<Entry, 'type' | 'lines' | 'punchlineId'>): number {
  if (e.type !== 'joke' || !e.punchlineId) return -1;
  return e.lines.findIndex((l) => l.id === e.punchlineId);
}

/** Kept out of the jars: someone hidden speaks in it, told it, or it is about them ("related" does not count). */
export function hiddenFromJar(e: Entry, hidden: string[]): boolean {
  if (!hidden.length) return false;
  return directPeople(e).some((id) => hidden.includes(id));
}

/** With a "show only" list set, a note comes out of the jars only if someone on it speaks in it, told it, or it is about them. */
export function onlyInJar(e: Entry, only: string[]): boolean {
  if (!only.length) return true;
  return directPeople(e).some((id) => only.includes(id));
}

/** Hidden while the passcode lock is on: anything marked [E]. */
export function isLockable(e: Entry): boolean {
  return e.explicit;
}
