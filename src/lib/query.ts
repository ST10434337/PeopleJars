import { credits, involvement } from './model';
import { compareSaid, saidDay, saidHour, saidMonth, saidStartMs, saidWeekday, saidWithin, saidYear } from './said';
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
      if (entry.said == null) continue;
      // Only a note whose day is known can be on a weekday.
      if (days.size) {
        const day = saidWeekday(entry.said);
        if (day == null || !days.has(day)) continue;
      }
      // The whole of the note's period has to fit: '2024' is not "in March 2024".
      if (!saidWithin(entry.said, f.from, f.to)) continue;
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
    const x = a.entry.said;
    const y = b.entry.said;
    if (x == null && y == null) return (a.entry.createdAt - b.entry.createdAt) * dir;
    if (x == null) return 1;
    if (y == null) return -1;
    return compareSaid(x, y) * dir || (a.entry.createdAt - b.entry.createdAt) * dir;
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

// Each chart only counts notes that are known at least that exactly: a note
// from "2024" counts in 2024 but in no month, and "March 2024" on no weekday.

/** Things said in each month of `year`. Notes with only a year are left out. */
export function countByMonth(entries: Entry[], year: number): number[] {
  const out = new Array<number>(12).fill(0);
  for (const e of entries) {
    if (e.said == null || saidYear(e.said) !== year) continue;
    const month = saidMonth(e.said);
    if (month != null) out[month] += credits(e).length;
  }
  return out;
}

/** Things said by Date.getDay() index (0 = Sunday), only for notes whose day is known. */
export function countByWeekday(entries: Entry[]): number[] {
  const out = new Array<number>(7).fill(0);
  for (const e of entries) {
    const day = e.said == null ? null : saidWeekday(e.said);
    if (day != null) out[day] += credits(e).length;
  }
  return out;
}

/** Things said by hour of day, only for notes whose time is known. */
export function countByHour(entries: Entry[]): number[] {
  const out = new Array<number>(24).fill(0);
  for (const e of entries) {
    const hour = e.said == null ? null : saidHour(e.said);
    if (hour != null) out[hour] += credits(e).length;
  }
  return out;
}

/** Notes that can't be counted in a chart because their date isn't that exact (dated ones only). */
export function tooVague(entries: Entry[], needs: 'month' | 'day' | 'time'): number {
  const length = needs === 'month' ? 7 : needs === 'day' ? 10 : 16;
  return entries.filter((e) => e.said != null && e.said.length < length).length;
}

export function yearsOf(entries: Entry[]): number[] {
  const set = new Set<number>();
  for (const e of entries) if (e.said != null) set.add(saidYear(e.said));
  return [...set].sort((a, b) => a - b);
}

/** Notes whose whole period falls inside the range, so '2024' is in 2024 but not in March 2024. */
export function inRange(entries: Entry[], from: number | null, to: number | null): Entry[] {
  if (from == null && to == null) return entries;
  return entries.filter((e) => e.said != null && saidWithin(e.said, from, to));
}

/** The calendar day with the most things said (local ms of its start). Only notes whose day is known. */
export function busiestDay(entries: Entry[]): { day: number; count: number } | null {
  const map = new Map<string, number>();
  for (const e of entries) {
    const day = e.said == null ? null : saidDay(e.said);
    if (day != null) map.set(day, (map.get(day) ?? 0) + credits(e).length);
  }
  let best: { day: string; count: number } | null = null;
  for (const [day, count] of map) if (count > 0 && (!best || count > best.count)) best = { day, count };
  return best ? { day: saidStartMs(best.day), count: best.count } : null;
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
