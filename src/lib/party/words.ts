/**
 * Hiding words. A note is split into words; each word has a key, and the reader
 * taps words to add or remove their keys. Hidden words become "_____" (always
 * the same length, so length gives nothing away); punctuation around them stays.
 *
 * Keys: "c:<i>" context, "t:<line>:<i>" a line's words, "n:<line>:<i>" a line's
 * note, "w:<line>" who said a quote line (its name label).
 */
import { punchlineIndex } from '../model';
import type { Entry } from '../types';
import type { MaskedQuestion } from './types';

export const BLANK = '_____';

/** Letters and digits in most scripts. General punctuation, symbols and emoji are not words. */
const WORD = 'A-Za-z0-9\\u00C0-\\u1FFF\\u2C00-\\uD7FF\\uF900-\\uFFEF';
const LEAD = new RegExp(`^[^${WORD}]*`);
const TRAIL = new RegExp(`[^${WORD}]*$`);

export interface Token {
  /** Exactly as written (spaces included), so joining all tokens gives the text back. */
  raw: string;
  before: string;
  core: string;
  after: string;
  /** Position among the words, or null for spaces and bare punctuation. */
  index: number | null;
}

export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let n = 0;
  for (const raw of text.split(/(\s+)/)) {
    if (!raw) continue;
    if (/^\s+$/.test(raw)) {
      out.push({ raw, before: '', core: '', after: raw, index: null });
      continue;
    }
    const before = LEAD.exec(raw)?.[0] ?? '';
    const rest = raw.slice(before.length);
    const after = TRAIL.exec(rest)?.[0] ?? '';
    const core = rest.slice(0, rest.length - after.length);
    out.push({ raw, before, core, after, index: core ? n++ : null });
  }
  return out;
}

export function maskText(text: string, field: string, masks: Set<string>): string {
  return tokenize(text)
    .map((t) => (t.index != null && masks.has(`${field}:${t.index}`) ? t.before + BLANK + t.after : t.raw))
    .join('');
}

/** The note's maskable texts, each with its key prefix. */
export function fieldsOf(note: Entry): { field: string; text: string; lineId?: string; part: 'context' | 'text' | 'note' }[] {
  const out: { field: string; text: string; lineId?: string; part: 'context' | 'text' | 'note' }[] = [];
  if (note.context) out.push({ field: 'c', text: note.context, part: 'context' });
  for (const l of note.lines) {
    out.push({ field: `t:${l.id}`, text: l.text, lineId: l.id, part: 'text' });
    if (l.note) out.push({ field: `n:${l.id}`, text: l.note, lineId: l.id, part: 'note' });
  }
  return out;
}

const plain = (w: string) => w.toLowerCase().replace(/['’]s$/, '');

/** Words to hide to start with: anything matching a name of someone in the game ("Sam, you're…"). */
export function autoMasks(note: Entry, names: string[]): string[] {
  const wanted = new Set(
    names
      .flatMap((n) => n.split(/\s+/))
      .map((w) => plain(w.replace(LEAD, '').replace(TRAIL, '')))
      .filter((w) => w.length >= 2),
  );
  const keys: string[] = [];
  for (const f of fieldsOf(note)) {
    for (const t of tokenize(f.text)) {
      if (t.index != null && wanted.has(plain(t.core))) keys.push(`${f.field}:${t.index}`);
    }
  }
  return keys;
}

/** Quote line that is asked about by default: the first one with a person. */
export function defaultAskLine(note: Entry): string | null {
  if (note.type !== 'quote') return null;
  return note.lines.find((l) => l.personId)?.id ?? null;
}

/** The right answer for a note: the person on the asked line, or who told / is the subject. */
export function answerOf(note: Entry, askLineId: string | null): string | null {
  if (note.type === 'quote') return note.lines.find((l) => l.id === askLineId)?.personId ?? null;
  return note.ownerId;
}

/** Can this note be a question at all? Someone has to be the answer. */
export function isAskable(note: Entry): boolean {
  return note.type === 'quote' ? note.lines.some((l) => l.personId) : !!note.ownerId;
}

/**
 * What guessers see. Lines said by the answer are always unnamed (not just the
 * asked one: someone saying two lines would give it away). No date, no related
 * people, no contributor.
 */
export function maskQuestion(
  note: Entry,
  askLineId: string | null,
  answer: string,
  maskKeys: string[],
  nameOf: (sessionId: string) => string,
): MaskedQuestion {
  const masks = new Set(maskKeys);
  return {
    type: note.type,
    context: maskText(note.context, 'c', masks),
    punchline: punchlineIndex(note),
    explicit: note.explicit,
    lines: note.lines.map((l) => {
      const hiddenWho = !l.personId || l.personId === answer || l.id === askLineId || masks.has(`w:${l.id}`);
      return {
        id: l.id,
        who: note.type === 'quote' && !hiddenWho ? nameOf(l.personId as string) : null,
        asked: l.id === askLineId,
        character: note.type === 'joke' ? l.character : undefined,
        text: maskText(l.text, `t:${l.id}`, masks),
        note: l.note ? maskText(l.note, `n:${l.id}`, masks) : undefined,
        kind: l.kind,
      };
    }),
  };
}

export const QUESTION_TITLE: Record<Entry['type'], string> = {
  quote: 'Who said this?',
  joke: 'Who told this joke?',
  fact: 'Who is this about?',
};
