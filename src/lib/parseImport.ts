import { saidFromMs } from './said';
import type { QuoteKind } from './types';

/**
 * Turns pasted text into notes. Understands:
 *  - WhatsApp multi-message copy:   [16/11, 21:10] You: Dave: "exact words"
 *    (no year = this year; also [21:10, 16/11/2025] and 12-hour times)
 *  - WhatsApp chat export:          16/11/2025, 21:10 - You: ...
 *  - Plain notepad text, split on blank lines (or one note per line), with
 *    optional date lines that apply to the notes below them.
 *
 * Inside a note:  Name: "exact words"   Name: 'paraphrase'   "words" - Name
 * Any other line is context. [E] anywhere marks the note explicit.
 */

export interface ParsedLine {
  speaker: string | null;
  text: string;
  kind: QuoteKind;
}

export interface ParsedEntry {
  lines: ParsedLine[];
  context: string;
  /** When it was said (see said.ts): a day, or a day and time. null = no date. */
  said: string | null;
  explicit: boolean;
  raw: string;
}

export interface ParseOptions {
  /** Read 03/04 as 3 April (true) or March 4 (false). */
  dayFirst: boolean;
  /** For text without WhatsApp timestamps: one note per blank-line block, or per line. */
  splitBy: 'blank' | 'line';
  /** Use the WhatsApp sender as the speaker for lines that name nobody. */
  senderIsSpeaker: boolean;
  /** Existing people, so "Dave: no quotes here" is still recognised as Dave speaking. */
  knownNames: string[];
  now?: Date;
}

interface Stamp {
  ms: number;
  hasTime: boolean;
}

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const TIME_RE = /^(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?(am|pm)?$/i;
const DATE_RE = /^(\d{1,4})[\/.\-](\d{1,2})(?:[\/.\-](\d{1,4}))?$/;
const INVISIBLE = /[‎‏‪-‮﻿]/g;

function validDate(y: number, mo: number, d: number): boolean {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, mo - 1, d);
  return dt.getMonth() === mo - 1 && dt.getDate() === d;
}

function fullYear(y: number): number {
  return y < 100 ? 2000 + y : y;
}

function parseNumericDate(token: string, dayFirst: boolean, now: Date): [number, number, number] | null {
  const m = DATE_RE.exec(token);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = m[3] != null ? Number(m[3]) : null;
  let y: number;
  let mo: number;
  let d: number;
  if (m[1].length === 4) {
    if (c == null) return null;
    y = a;
    mo = b;
    d = c;
  } else {
    y = c == null ? now.getFullYear() : fullYear(c);
    d = dayFirst ? a : b;
    mo = dayFirst ? b : a;
    // 25/03 can only be read one way, whatever the setting says.
    if (!validDate(y, mo, d) && validDate(y, d, mo)) [d, mo] = [mo, d];
  }
  return validDate(y, mo, d) ? [y, mo, d] : null;
}

/** "16/11, 21:10", "21:10, 16/11/2025", "11/16/25, 9:10 PM", "12 March 2024", "2024-03-12" ... */
export function parseStamp(input: string, dayFirst: boolean, now: Date): Stamp | null {
  const s = input
    .replace(INVISIBLE, '')
    .replace(/[  ]/g, ' ')
    .replace(/\b([ap])\.?\s?m\b\.?/gi, '$1m')
    .replace(/(\d)\s+(am|pm)\b/gi, '$1$2')
    .trim();
  if (!s || s.length > 40) return null;

  let date: [number, number, number] | null = null;
  let time: [number, number] | null = null;

  // Written-out dates: "12 March 2024", "March 12, 2024", "12 Mar".
  const words = /^(?:(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?|([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?),?(?:\s+(\d{4}))?(?:,?\s+(.+))?$/i.exec(s);
  let rest = s;
  if (words) {
    const monthName = (words[2] ?? words[3]).slice(0, 3).toLowerCase();
    const mo = MONTH_NAMES.indexOf(monthName) + 1;
    const d = Number(words[1] ?? words[4]);
    const y = words[5] ? Number(words[5]) : now.getFullYear();
    if (mo > 0 && validDate(y, mo, d)) {
      date = [y, mo, d];
      rest = words[6] ?? '';
    }
  }

  for (const token of rest.split(/[,\s]+/).filter(Boolean)) {
    const t = TIME_RE.exec(token);
    if (t && !time) {
      let h = Number(t[1]);
      const min = Number(t[2]);
      const ampm = t[3]?.toLowerCase();
      if (ampm === 'pm' && h < 12) h += 12;
      if (ampm === 'am' && h === 12) h = 0;
      if (h > 23 || min > 59) return null;
      time = [h, min];
      continue;
    }
    const d = !date ? parseNumericDate(token, dayFirst, now) : null;
    if (d) {
      date = d;
      continue;
    }
    return null;
  }

  if (!date && !time) return null;
  const [y, mo, d] = date ?? [now.getFullYear(), now.getMonth() + 1, now.getDate()];
  const ms = new Date(y, mo - 1, d, time ? time[0] : 0, time ? time[1] : 0, 0, 0).getTime();
  return { ms, hasTime: !!time };
}

// ---------------------------------------------------------------------------
// Quote text
// ---------------------------------------------------------------------------

const DOUBLE_OPEN = '"“„«';
const DOUBLE_CLOSE = '"”»“';
const SINGLE_OPEN = "'‘‚`";
const SINGLE_CLOSE = "'’`";

interface Quoted {
  text: string;
  kind: QuoteKind;
  trailing: string;
  open: boolean;
}

function lastClose(s: string, closers: string, single: boolean): number {
  for (let i = s.length - 1; i > 0; i--) {
    if (!closers.includes(s[i])) continue;
    // An apostrophe inside a word (don't) does not close a paraphrase.
    if (single && i + 1 < s.length && /[\p{L}\p{N}]/u.test(s[i + 1])) continue;
    return i;
  }
  return -1;
}

function readQuoted(s: string): Quoted | null {
  const first = s[0];
  const isDouble = DOUBLE_OPEN.includes(first);
  const isSingle = SINGLE_OPEN.includes(first);
  if (!isDouble && !isSingle) return null;
  const kind: QuoteKind = isDouble ? 'direct' : 'paraphrase';
  const idx = lastClose(s, isDouble ? DOUBLE_CLOSE : SINGLE_CLOSE, isSingle);
  if (idx === -1) return { text: s.slice(1).trim(), kind, trailing: '', open: true };
  return { text: s.slice(1, idx).trim(), kind, trailing: s.slice(idx + 1).trim(), open: false };
}

function startsWithQuote(s: string): boolean {
  return s.length > 0 && (DOUBLE_OPEN + SINGLE_OPEN).includes(s[0]);
}

function cleanName(raw: string): { name: string; aside: string } | null {
  let name = raw.replace(/[*_~]/g, '').trim();
  let aside = '';
  const paren = /^(.+?)\s*\((.+)\)$/.exec(name);
  if (paren) {
    name = paren[1].trim();
    aside = `(${paren[2]})`;
  }
  name = name.replace(/[.,;!?]+$/, '').trim();
  if (!name || name.length > 32 || !/\p{L}/u.test(name)) return null;
  if (name.split(/\s+/).length > 4) return null;
  return { name, aside };
}

function looksLikeName(name: string, known: Set<string>): boolean {
  if (known.has(name.toLowerCase())) return true;
  const words = name.split(/\s+/);
  return words.length <= 2 && words.every((w) => /^\p{Lu}/u.test(w));
}

interface BodyResult {
  lines: ParsedLine[];
  context: string;
  explicit: boolean;
}

function parseBody(body: string, sender: string | null, opts: ParseOptions, known: Set<string>): BodyResult {
  const explicit = /\[\s*E\s*\]/i.test(body);
  const text = body.replace(/[ \t]*\[\s*E\s*\][ \t]*/gi, ' ').replace(/<This message was edited>/gi, '');
  const fallbackSpeaker = opts.senderIsSpeaker ? sender : null;

  const lines: ParsedLine[] = [];
  const context: string[] = [];
  let openIndex = -1;

  const push = (speaker: string | null, q: Quoted) => {
    lines.push({ speaker, text: q.text, kind: q.kind });
    openIndex = q.open ? lines.length - 1 : -1;
    if (q.trailing) context.push(q.trailing);
  };

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    // "exact words" - Dave
    const after = /^(.+?)\s*[-–—~]+\s*([^"“”]{1,40})$/.exec(line);
    if (after && startsWithQuote(after[1])) {
      const q = readQuoted(after[1]);
      const who = cleanName(after[2]);
      if (q && !q.open && !q.trailing && who) {
        push(who.name, q);
        if (who.aside) context.push(who.aside);
        continue;
      }
    }

    // Dave: "exact words"   /   Dave - 'paraphrase'   /   Dave: no quote marks
    const before =
      /^([^\s:"“'‘\d\[(][^:"“”]{0,38}?)\s*:\s*(.+)$/.exec(line) ??
      /^([^\s:"“'‘\d\[(][^:"“”\-–—]{0,38}?)\s*[-–—]\s*(["“'‘„«].+)$/.exec(line);
    if (before) {
      const who = cleanName(before[1]);
      const restOfLine = before[2].trim();
      const q = readQuoted(restOfLine);
      if (who && (q || looksLikeName(who.name, known))) {
        push(who.name, q ?? { text: restOfLine, kind: 'direct', trailing: '', open: false });
        if (who.aside) context.push(who.aside);
        continue;
      }
    }

    // "exact words" with nobody named
    if (startsWithQuote(line)) {
      const q = readQuoted(line);
      if (q && q.text) {
        push(fallbackSpeaker, q);
        continue;
      }
    }

    // A quote that carried on over a line break.
    if (openIndex >= 0) {
      const target = lines[openIndex];
      const single = target.kind === 'paraphrase';
      // Pad by one so a closing mark in first position is still found.
      const end = lastClose(` ${line}`, single ? SINGLE_CLOSE : DOUBLE_CLOSE, single) - 1;
      if (end >= 0) {
        target.text = `${target.text}\n${line.slice(0, end).trim()}`.trim();
        const trailing = line.slice(end + 1).trim();
        if (trailing) context.push(trailing);
        openIndex = -1;
      } else {
        target.text += `\n${line}`;
      }
      continue;
    }

    context.push(line.replace(/^\((.*)\)$/, '$1').replace(/^\*(.*)\*$/, '$1'));
  }

  if (lines.length === 0 && context.length > 0) {
    // Nothing looked like a quote: keep the text as one unassigned paraphrase so nothing is lost.
    // (If the sender is the speaker, it is their own message, so those are their exact words.)
    const kind: QuoteKind = fallbackSpeaker ? 'direct' : 'paraphrase';
    return { lines: [{ speaker: fallbackSpeaker, text: context.join('\n'), kind }], context: '', explicit };
  }
  return { lines: lines.filter((l) => l.text.length > 0), context: context.join('\n'), explicit };
}

// ---------------------------------------------------------------------------
// Splitting the paste into notes
// ---------------------------------------------------------------------------

const BRACKET_HEADER = /^\s*\[([^\]\n]{3,40})\]\s*(.*)$/;
const DASH_HEADER =
  /^\s*(\d{1,4}[\/.\-]\d{1,2}(?:[\/.\-]\d{1,4})?,?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s*[ap]\.?\s?m\.?)?)\s+[-–]\s+(.*)$/i;
const SENDER = /^([^:\n]{1,40}?):\s?([\s\S]*)$/;

interface RawMessage {
  stamp: Stamp | null;
  sender: string | null;
  body: string;
  raw: string;
}

function matchHeader(line: string, dayFirst: boolean, now: Date): { stamp: Stamp; rest: string } | null {
  const m = BRACKET_HEADER.exec(line) ?? DASH_HEADER.exec(line);
  if (!m) return null;
  const stamp = parseStamp(m[1], dayFirst, now);
  return stamp ? { stamp, rest: m[2] } : null;
}

export function parseImport(input: string, opts: ParseOptions): ParsedEntry[] {
  const now = opts.now ?? new Date();
  const known = new Set(opts.knownNames.map((n) => n.toLowerCase()));
  const rows = input.replace(/\r\n?/g, '\n').replace(INVISIBLE, '').split('\n');

  const messages: RawMessage[] = [];
  let current: RawMessage | null = null;
  let loose: string[] = [];
  let stickyStamp: Stamp | null = null;

  const flushLoose = () => {
    if (loose.length === 0) return;
    const blocks: string[][] = [];
    if (opts.splitBy === 'line') {
      for (const l of loose) if (l.trim()) blocks.push([l]);
    } else {
      let block: string[] = [];
      for (const l of loose) {
        if (l.trim()) block.push(l);
        else if (block.length) {
          blocks.push(block);
          block = [];
        }
      }
      if (block.length) blocks.push(block);
    }
    for (const block of blocks) {
      // A line that is only a date dates this note and the ones after it.
      const dateLine = parseStamp(block[0], opts.dayFirst, now);
      const bodyLines = dateLine ? block.slice(1) : block;
      if (dateLine) stickyStamp = dateLine;
      if (bodyLines.length === 0) continue;
      messages.push({ stamp: stickyStamp, sender: null, body: bodyLines.join('\n'), raw: block.join('\n') });
    }
    loose = [];
  };

  for (const row of rows) {
    const header = matchHeader(row, opts.dayFirst, now);
    if (header) {
      flushLoose();
      const s = SENDER.exec(header.rest);
      current = {
        stamp: header.stamp,
        sender: s ? s[1].trim() : null,
        body: s ? s[2] : header.rest,
        raw: row,
      };
      messages.push(current);
    } else if (current) {
      current.body += `\n${row}`;
      current.raw += `\n${row}`;
    } else {
      loose.push(row);
    }
  }
  flushLoose();

  const out: ParsedEntry[] = [];
  for (const msg of messages) {
    const body = msg.body.trim();
    if (!body || /^<[^>]*omitted>$/i.test(body)) continue;
    const parsed = parseBody(body, msg.sender, opts, known);
    if (parsed.lines.length === 0) continue;
    out.push({
      lines: parsed.lines,
      context: parsed.context,
      said: msg.stamp ? saidFromMs(msg.stamp.ms, msg.stamp.hasTime) : null,
      explicit: parsed.explicit,
      raw: msg.raw.trim(),
    });
  }
  return out;
}
