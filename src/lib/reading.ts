import { POTION_COLORS } from './jars';
import { directPeople } from './model';
import { noteColors } from './theme';
import type { Entry, JarKind, Settings } from './types';

/** The parts of a note that can wait for Reveal. */
export type ReadingPart = 'who' | 'date' | 'context';

/**
 * What this note keeps hidden until Reveal: parts switched off in Settings →
 * Reading notes that the note actually has (no Reveal for a context it doesn't have).
 */
export function hiddenParts(e: Entry, s: Settings): ReadingPart[] {
  const out: ReadingPart[] = [];
  if (!s.readShowWho && directPeople(e).length > 0) out.push('who');
  if (!s.jarShowDate && e.said != null) out.push('date');
  if (!s.readShowContext && hasContext(e)) out.push('context');
  return out;
}

/** The note's context, notes on its lines, or related people: what "the context" covers when reading. */
export function hasContext(e: Entry): boolean {
  return !!e.context.trim() || e.related.length > 0 || e.lines.some((l) => !!l.note?.trim());
}

/** "a", "a and b", "a, b and c". */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const PART_LABEL: Record<ReadingPart, string> = { who: 'who said it', date: 'the date', context: 'the context' };

/** "Reveal the context", "Reveal who said it and the date"… */
export function revealLabel(hidden: ReadingPart[]): string {
  return `Reveal ${listJoin(hidden.map((p) => PART_LABEL[p]))}`;
}

/** A note's paper colour: always the same for the same note. Explicit notes use the potion's paper. */
export function paperColor(e: Pick<Entry, 'id' | 'explicit'>, s: Pick<Settings, 'potionColor'>): string {
  if (e.explicit) return POTION_COLORS[s.potionColor].paper;
  let h = 0;
  for (let i = 0; i < e.id.length; i++) h = (h * 31 + e.id.charCodeAt(i)) | 0;
  return noteColors[Math.abs(h) % noteColors.length];
}

// ---------------------------------------------------------------------------
// Which notes the viewer moves through
// ---------------------------------------------------------------------------

/**
 * A list (Explore's results, a person's notes): next and previous follow it.
 * A jar: next draws another random note from that jar; previous goes back
 * through the ones already seen.
 */
export type ViewerDeck = { kind: 'list'; ids: string[] } | { kind: 'jar'; jar: JarKind; seen: string[] };

let deck: ViewerDeck | null = null;

/** Set before opening the viewer. Kept outside the route because a list can hold thousands of ids. */
export function setViewerDeck(next: ViewerDeck): void {
  deck = next;
}

export function getViewerDeck(): ViewerDeck | null {
  return deck;
}
