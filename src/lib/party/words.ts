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

// ---------------------------------------------------------------------------
// Finish the Quote
// ---------------------------------------------------------------------------

/** A blank to fill in Finish the Quote, as it appears in a text: [[1]], [[2]]… */
export const blankMark = (n: number) => `[[${n}]]`;
export const BLANK_MARK = /\[\[(\d+)\]\]/g;

/**
 * Hides words as fill-in blanks: each run of hidden words (with the spaces and
 * punctuation inside it) becomes one blank, so its length gives nothing away.
 * Punctuation just before or after a run stays. Returns the text with [[n]] marks
 * and what each blank really said.
 */
function blankRuns(text: string, field: string, masks: Set<string>, first: number): { text: string; real: string[] } {
  let out = '';
  const real: string[] = [];
  let run: string | null = null;
  let pendingAfter = '';
  let between = '';
  const endRun = () => {
    if (run == null) return;
    real.push(run);
    out += pendingAfter + between;
    run = null;
    pendingAfter = '';
    between = '';
  };
  for (const t of tokenize(text)) {
    if (t.index == null) {
      if (run != null) between += t.raw;
      else out += t.raw;
      continue;
    }
    if (masks.has(`${field}:${t.index}`)) {
      if (run == null) {
        out += t.before + blankMark(first + real.length);
        run = t.core;
      } else {
        run += pendingAfter + between + t.before + t.core;
      }
      pendingAfter = t.after;
      between = '';
    } else {
      endRun();
      out += t.raw;
    }
  }
  endRun();
  return { text: out, real };
}

/**
 * What players see in Finish the Quote: everyone's name shows (it helps to finish
 * it in their voice) unless the reader hid it, and the context and line notes only
 * if the reader chose to show them. Returns the question and the real words.
 */
export function maskFinish(
  note: Entry,
  maskKeys: string[],
  showContext: boolean,
  nameOf: (sessionId: string) => string,
): { question: MaskedQuestion; real: string[] } {
  const masks = new Set(maskKeys);
  const real: string[] = [];
  const blank = (text: string, field: string) => {
    const r = blankRuns(text, field, masks, real.length + 1);
    real.push(...r.real);
    return r.text;
  };
  const context = showContext && note.context ? blank(note.context, 'c') : '';
  const lines = note.lines.map((l) => {
    const text = blank(l.text, `t:${l.id}`);
    const lineNote = showContext && l.note ? blank(l.note, `n:${l.id}`) : undefined;
    return {
      id: l.id,
      who: note.type === 'quote' && l.personId && !masks.has(`w:${l.id}`) ? nameOf(l.personId) : null,
      asked: false,
      character: note.type === 'joke' ? l.character : undefined,
      text,
      note: lineNote,
      kind: l.kind,
    };
  });
  return {
    // The punchline isn't kept back behind a tap here: it's usually what's blanked.
    question: {
      type: note.type,
      context,
      punchline: -1,
      explicit: note.explicit,
      lines,
      blanks: real.length,
      about: note.type !== 'quote' && note.ownerId ? nameOf(note.ownerId) : null,
    },
    real,
  };
}

/**
 * Where Finish the Quote starts the hiding: a joke's punchline, otherwise the end of
 * the last line (the last 40% of its words, at least one, and never the whole line
 * unless it's one word). The reader can change it.
 */
export function finishDefaultMasks(note: Entry): string[] {
  const keysOf = (lineId: string, text: string) =>
    tokenize(text)
      .filter((t) => t.index != null)
      .map((t) => `t:${lineId}:${t.index}`);
  const punch = punchlineIndex(note);
  if (note.type === 'joke' && punch >= 0) return note.lines.slice(punch).flatMap((l) => keysOf(l.id, l.text));
  const last = [...note.lines].reverse().find((l) => l.text.trim());
  if (!last) return [];
  const keys = keysOf(last.id, last.text);
  if (keys.length <= 1) return keys;
  const hide = Math.min(keys.length - 1, Math.max(1, Math.ceil(keys.length * 0.4)));
  return keys.slice(keys.length - hide);
}

/** Every blank filled in: the real words, or a player's answer. */
export function fillBlanks(text: string, fills: string[]): string {
  return text.replace(BLANK_MARK, (_m, n: string) => fills[Number(n) - 1] ?? '…');
}
