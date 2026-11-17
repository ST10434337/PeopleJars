import { punchlineIndex } from './model';
import type { Entry, Person, QuoteLine } from './types';

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const CSV_HEADER = [
  'Date',
  'Time',
  'Day',
  'Type',
  'Person',
  'Character',
  'Wording',
  'Text',
  'Line note',
  'Punchline',
  'Context',
  'Related',
  'Explicit',
  'Favourite',
  'Note ID',
  'Line',
  'Added',
];

function cell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Local date as YYYY-MM-DD, which sorts and imports cleanly in spreadsheets. */
export function isoDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * One row per line. A quote with three lines becomes three rows that share a
 * Note ID. Person is the speaker for quotes, the teller for jokes and the
 * subject for facts. Starts with a byte-order mark so Excel reads accents and
 * emoji correctly.
 */
export function toCsv(items: { entry: Entry; lines?: QuoteLine[] }[], peopleById: Record<string, Person>): string {
  const sorted = [...items].sort((a, b) => {
    const x = a.entry.saidAt;
    const y = b.entry.saidAt;
    if (x == null && y == null) return a.entry.createdAt - b.entry.createdAt;
    if (x == null) return 1;
    if (y == null) return -1;
    return x - y || a.entry.createdAt - b.entry.createdAt;
  });
  const name = (id: string | null) => (id ? (peopleById[id]?.name ?? 'Unknown') : 'Unknown');

  const rows: string[] = [CSV_HEADER.join(',')];
  for (const { entry, lines } of sorted) {
    const when = entry.saidAt != null ? new Date(entry.saidAt) : null;
    const wanted = lines ? new Set(lines.map((l) => l.id)) : null;
    const punch = punchlineIndex(entry);
    const related = entry.related.map((r) => name(r.id)).join('; ');
    entry.lines.forEach((line, index) => {
      if (wanted && !wanted.has(line.id)) return;
      rows.push(
        [
          when ? isoDate(entry.saidAt as number) : '',
          when && entry.hasTime ? `${pad(when.getHours())}:${pad(when.getMinutes())}` : '',
          when ? DAYS[when.getDay()] : '',
          entry.type,
          entry.type === 'quote' ? name(line.personId) : name(entry.ownerId),
          entry.type === 'joke' ? line.character || '(narration)' : '',
          entry.type === 'fact' ? '' : line.kind === 'direct' ? 'exact' : 'paraphrase',
          line.text,
          line.note ?? '',
          punch >= 0 && index >= punch ? 'yes' : '',
          entry.context,
          related,
          entry.explicit ? 'yes' : 'no',
          entry.starred ? 'yes' : 'no',
          entry.id,
          String(index + 1),
          isoDate(entry.createdAt),
        ]
          .map(cell)
          .join(','),
      );
    });
  }
  return `﻿${rows.join('\r\n')}\r\n`;
}

export function exportFileName(kind: 'quotes' | 'search' | 'backup', ext: 'csv' | 'json'): string {
  return `people-jars-${kind}-${isoDate(Date.now())}.${ext}`;
}
