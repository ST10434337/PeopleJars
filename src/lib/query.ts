import { credits, involvement } from './model';
import type { Entry, EntryType, Person, QuoteKind, QuoteLine } from './types';

export interface Filters {
  text: string;
  personIds: string[];
  /** Empty = every type. */
  types: EntryType[];
  /** Date.getDay() values: 0 = Sunday. Empty = any day. */
  weekdays: number[];
  kind: 'any' | QuoteKind;
  from: number | null;
  to: number | null;
  starredOnly: boolean;
  explicitOnly: boolean;
  sort: 'newest' | 'oldest';
}

export const EMPTY_FILTERS: Filters = {
  text: '',
  personIds: [],
  types: [],
  weekdays: [],
  kind: 'any',
  from: null,
  to: null,
  starredOnly: false,
  explicitOnly: false,
  sort: 'newest',
};

export function activeFilterCount(f: Filters): number {
  return (
    (f.personIds.length ? 1 : 0) +
    (f.types.length ? 1 : 0) +
    (f.weekdays.length ? 1 : 0) +
    (f.kind !== 'any' ? 1 : 0) +
    (f.from != null || f.to != null ? 1 : 0) +
    (f.starredOnly ? 1 : 0) +
    (f.explicitOnly ? 1 : 0)
  );
}

export interface Match {
  entry: Entry;
  /** The lines in this note that satisfied the filters (quotes can match on some lines only). */
  lines: QuoteLine[];
}

export function search(entries: Entry[], peopleById: Record<string, Person>, f: Filters): Match[] {
  const q = f.text.trim().toLowerCase();
  const people = new Set(f.personIds);
  const days = new Set(f.weekdays);
  const types = new Set(f.types);
  const name = (id: string | null | undefined) => (id ? (peopleById[id]?.name.toLowerCase() ?? '') : '');
  const out: Match[] = [];

  for (const entry of entries) {
    if (types.size && !types.has(entry.type)) continue;
    if (f.starredOnly && !entry.starred) continue;
    if (f.explicitOnly && !entry.explicit) continue;
    if (days.size || f.from != null || f.to != null) {
      if (entry.saidAt == null) continue;
      if (days.size && !days.has(new Date(entry.saidAt).getDay())) continue;
      if (f.from != null && entry.saidAt < f.from) continue;
      if (f.to != null && entry.saidAt > f.to) continue;
    }
    if (people.size && ![...people].some((id) => involvement(entry, id))) continue;

    if (entry.type !== 'quote') {
      if (f.kind !== 'any' && (entry.type === 'fact' || entry.lines[0]?.kind !== f.kind)) continue;
      if (q) {
        const hay = [
          entry.context,
          name(entry.ownerId),
          ...entry.related.map((r) => name(r.id)),
          ...entry.lines.flatMap((l) => [l.text, l.note ?? '', l.character ?? '']),
        ]
          .join('\n')
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      out.push({ entry, lines: entry.lines });
      continue;
    }

    // Quotes: show only the lines that match, unless the match is on the note as a whole.
    const relatedHit = [...people].some((id) => entry.related.some((r) => r.id === id));
    const wholeHit =
      q.length > 0 && (entry.context.toLowerCase().includes(q) || entry.related.some((r) => name(r.id).includes(q)));
    const lines = entry.lines.filter((l) => {
      if (people.size && !relatedHit && !(l.personId && people.has(l.personId))) return false;
      if (f.kind !== 'any' && l.kind !== f.kind) return false;
      if (!q || wholeHit) return true;
      return l.text.toLowerCase().includes(q) || (l.note ?? '').toLowerCase().includes(q) || name(l.personId).includes(q);
    });
    if (lines.length) out.push({ entry, lines });
  }

  const dir = f.sort === 'newest' ? -1 : 1;
  out.sort((a, b) => {
    const x = a.entry.saidAt;
    const y = b.entry.saidAt;
    if (x == null && y == null) return (a.entry.createdAt - b.entry.createdAt) * dir;
    if (x == null) return 1;
    if (y == null) return -1;
    return (x - y) * dir || (a.entry.createdAt - b.entry.createdAt) * dir;
  });
  return out;
}

export interface PersonCount {
  personId: string | null;
  count: number;
  direct: number;
  paraphrase: number;
}

/** Things said per person (quote lines, jokes told), biggest first. Facts do not count. */
export function countByPerson(items: { entry: Entry; lines?: QuoteLine[] }[]): PersonCount[] {
  const map = new Map<string | null, PersonCount>();
  for (const { entry, lines } of items) {
    const list =
      entry.type === 'quote' && lines ? lines.map((l) => ({ personId: l.personId, kind: l.kind })) : credits(entry);
    for (const c of list) {
      let row = map.get(c.personId);
      if (!row) {
        row = { personId: c.personId, count: 0, direct: 0, paraphrase: 0 };
        map.set(c.personId, row);
      }
      row.count++;
      if (c.kind === 'direct') row.direct++;
      else row.paraphrase++;
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

/** How many things were said: quote lines plus jokes. */
export function countSaid(entries: Entry[]): number {
  let n = 0;
  for (const e of entries) n += credits(e).length;
  return n;
}

export function countTypes(entries: Entry[]): { quotes: number; jokes: number; facts: number } {
  let quotes = 0;
  let jokes = 0;
  let facts = 0;
  for (const e of entries) {
    if (e.type === 'quote') quotes += e.lines.length;
    else if (e.type === 'joke') jokes++;
    else facts++;
  }
  return { quotes, jokes, facts };
}

/** Things said in each month of `year`. */
export function countByMonth(entries: Entry[], year: number): number[] {
  const out = new Array<number>(12).fill(0);
  for (const e of entries) {
    if (e.saidAt == null) continue;
    const d = new Date(e.saidAt);
    if (d.getFullYear() === year) out[d.getMonth()] += credits(e).length;
  }
  return out;
}

/** Things said by Date.getDay() index (0 = Sunday). */
export function countByWeekday(entries: Entry[]): number[] {
  const out = new Array<number>(7).fill(0);
  for (const e of entries) {
    if (e.saidAt == null) continue;
    out[new Date(e.saidAt).getDay()] += credits(e).length;
  }
  return out;
}

/** Things said by hour of day, only for notes whose time is known. */
export function countByHour(entries: Entry[]): number[] {
  const out = new Array<number>(24).fill(0);
  for (const e of entries) {
    if (e.saidAt == null || !e.hasTime) continue;
    out[new Date(e.saidAt).getHours()] += credits(e).length;
  }
  return out;
}

export function yearsOf(entries: Entry[]): number[] {
  const set = new Set<number>();
  for (const e of entries) if (e.saidAt != null) set.add(new Date(e.saidAt).getFullYear());
  return [...set].sort((a, b) => a - b);
}

export function inRange(entries: Entry[], from: number | null, to: number | null): Entry[] {
  if (from == null && to == null) return entries;
  return entries.filter((e) => e.saidAt != null && (from == null || e.saidAt >= from) && (to == null || e.saidAt <= to));
}

/** The calendar day with the most things said. */
export function busiestDay(entries: Entry[]): { day: number; count: number } | null {
  const map = new Map<number, number>();
  for (const e of entries) {
    if (e.saidAt == null) continue;
    const d = new Date(e.saidAt);
    const key = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    map.set(key, (map.get(key) ?? 0) + credits(e).length);
  }
  let best: { day: number; count: number } | null = null;
  for (const [day, count] of map) if (count > 0 && (!best || count > best.count)) best = { day, count };
  return best;
}

/** Up to `n` items picked at random (a shuffled copy, cut short). */
export function randomSample<T>(items: T[], n: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}
