import { directPeople } from './model';
import { saidPrecision } from './said';
import type { Entry } from './types';

/**
 * Finding notes that look the same, for Settings → Find duplicates.
 *
 * "Same words": the same type, and the same words once capitals, punctuation
 * and spacing are ignored, whatever the dates (a shared copy can have a
 * different date). "Nearly the same" also catches typos and small changes.
 */

export type DuplicateMode = 'same' | 'near';

export interface DuplicateGroup {
  /** Stable for the same notes, so "Not duplicates" can be remembered. */
  key: string;
  /** Most detailed first: the first is the suggested one to keep. */
  notes: Entry[];
  /** Different people said (or are in) these, so they may not be duplicates at all. */
  differentPeople: boolean;
}

/** Lower case, letters and digits only, single spaces. */
export function wordsOf(e: Entry): string {
  return e.lines
    .map((l) => l.text)
    .join(' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const PRECISION_SCORE = { time: 3, day: 2, month: 1, year: 0.5 } as const;

/** How much a note holds, to suggest which copy to keep: a star, context, related people, a more exact date. */
function detail(e: Entry): number {
  return (
    (e.starred ? 8 : 0) +
    (e.context.trim() ? 4 : 0) +
    (e.related.length ? 2 : 0) +
    (e.lines.some((l) => l.note?.trim()) ? 2 : 0) +
    (e.said ? PRECISION_SCORE[saidPrecision(e.said)] : 0)
  );
}

function makeGroup(notes: Entry[]): DuplicateGroup {
  const sorted = [...notes].sort((a, b) => detail(b) - detail(a) || a.createdAt - b.createdAt);
  const people = new Set(sorted.map((e) => directPeople(e).sort().join(',')));
  return {
    key: sorted
      .map((e) => e.id)
      .sort()
      .join('|'),
    notes: sorted,
    differentPeople: people.size > 1,
  };
}

/** Edit distance, giving up (returning max + 1) once it can't be within `max`. */
function distanceWithin(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Two notes' words are nearly the same: at most about 1 change in every 8 letters. */
function near(a: string, b: string): boolean {
  const longest = Math.max(a.length, b.length);
  if (longest < 8) return a === b;
  const max = Math.max(1, Math.floor(longest / 8));
  return distanceWithin(a, b, max) <= max;
}

/** Groups of two or more notes that look the same. Notes with no words are skipped. */
export function findDuplicates(entries: Entry[], mode: DuplicateMode): DuplicateGroup[] {
  const words = new Map<string, string>();
  for (const e of entries) {
    const w = wordsOf(e);
    if (w) words.set(e.id, `${e.type}:${w}`);
  }

  // Same words: a straight lookup.
  if (mode === 'same') {
    const byWords = new Map<string, Entry[]>();
    for (const e of entries) {
      const w = words.get(e.id);
      if (!w) continue;
      const list = byWords.get(w);
      if (list) list.push(e);
      else byWords.set(w, [e]);
    }
    return [...byWords.values()].filter((g) => g.length > 1).map(makeGroup);
  }

  // Nearly the same: only compare notes that share at least one longer word, then join matches into groups.
  const notes = entries.filter((e) => words.has(e.id));
  const parent = new Map(notes.map((e) => [e.id, e.id]));
  const root = (id: string): string => {
    let r = id;
    while (parent.get(r) !== r) r = parent.get(r) as string;
    parent.set(id, r);
    return r;
  };
  const join = (a: string, b: string) => {
    const ra = root(a);
    const rb = root(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const byWord = new Map<string, string[]>();
  for (const e of notes) {
    const w = words.get(e.id) as string;
    const distinct = new Set(w.split(' ').filter((t) => t.length >= 4));
    // A short note with no long words is only compared with exact copies, found below.
    for (const t of distinct) {
      const list = byWord.get(t);
      if (list) list.push(e.id);
      else byWord.set(t, [e.id]);
    }
  }
  const compared = new Set<string>();
  for (const ids of byWord.values()) {
    // A very common word ("that", "what") says nothing; skip it rather than compare everything.
    if (ids.length < 2 || ids.length > 60) continue;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const pair = ids[i] < ids[j] ? `${ids[i]}|${ids[j]}` : `${ids[j]}|${ids[i]}`;
        if (compared.has(pair)) continue;
        compared.add(pair);
        const a = words.get(ids[i]) as string;
        const b = words.get(ids[j]) as string;
        if (a.split(':')[0] === b.split(':')[0] && near(a, b)) join(ids[i], ids[j]);
      }
    }
  }
  // Exact copies always count, even short ones.
  const exact = new Map<string, string>();
  for (const e of notes) {
    const w = words.get(e.id) as string;
    const first = exact.get(w);
    if (first) join(first, e.id);
    else exact.set(w, e.id);
  }

  const groups = new Map<string, Entry[]>();
  for (const e of notes) {
    const r = root(e.id);
    const list = groups.get(r);
    if (list) list.push(e);
    else groups.set(r, [e]);
  }
  return [...groups.values()].filter((g) => g.length > 1).map(makeGroup);
}

/** What to do with one group: keep one note (null: delete them all) and delete the rest. */
export interface DuplicatePlan {
  keep: string | null;
  remove: string[];
}
