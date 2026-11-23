import { daysInMonth, futureLabel, MONTHS, MONTHS_LONG, WEEKDAYS } from './dates';

/**
 * When a note was said, keeping only the parts that are known. It is ISO 8601
 * with reduced precision, in wall-clock time (what the clock said where it was said):
 *
 *   '2024'              the year
 *   '2024-03'           the month: March 2024
 *   '2024-03-14'        the day
 *   '2024-03-14T13:50'  the day and the time
 *
 * null means the date is unknown. Missing parts are never filled in, so a note
 * from "2024" is never on 1 January and never in January. The text sorts as it
 * is: '2024' < '2024-03' < '2024-03-14' < '2024-03-14T13:50' < '2024-04'.
 */
export type Said = string;

/** How much of the date is known. */
export type SaidPrecision = 'year' | 'month' | 'day' | 'time';

export interface SaidParts {
  year: number;
  /** 0–11, like Date. null = only the year is known. */
  month: number | null;
  day: number | null;
  hour: number | null;
  minute: number | null;
}

const SAID_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2}))?)?)?$/;
const LENGTH: Record<SaidPrecision, number> = { year: 4, month: 7, day: 10, time: 16 };

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

/** The parts of a date, or null if it isn't a valid one. */
export function parseSaid(s: unknown): SaidParts | null {
  if (typeof s !== 'string') return null;
  const m = SAID_RE.exec(s);
  if (!m) return null;
  const year = Number(m[1]);
  const month = m[2] != null ? Number(m[2]) - 1 : null;
  const day = m[3] != null ? Number(m[3]) : null;
  const hour = m[4] != null ? Number(m[4]) : null;
  const minute = m[5] != null ? Number(m[5]) : null;
  // Date reads years under 100 as 19xx, so they can't be checked or shown properly.
  if (year < 1000) return null;
  if (month != null && (month < 0 || month > 11)) return null;
  if (day != null && (day < 1 || day > daysInMonth(year, month as number))) return null;
  if (hour != null && hour > 23) return null;
  if (minute != null && minute > 59) return null;
  return { year, month, day, hour, minute };
}

export function isSaid(v: unknown): v is Said {
  return parseSaid(v) != null;
}

export function saidPrecision(s: Said): SaidPrecision {
  return s.length <= 4 ? 'year' : s.length <= 7 ? 'month' : s.length <= 10 ? 'day' : 'time';
}

/** Builds a date that keeps only the parts `precision` asks for. `month` is 0–11. */
export function makeSaid(precision: SaidPrecision, year: number, month = 0, day = 1, hour = 0, minute = 0): Said {
  const ymdhm = `${String(year).padStart(4, '0')}-${pad2(month + 1)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}`;
  return ymdhm.slice(0, LENGTH[precision]);
}

/** The local day (and time) of a moment. */
export function saidFromMs(ms: number, withTime: boolean): Said {
  const d = new Date(ms);
  return makeSaid(withTime ? 'time' : 'day', d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes());
}

/** Drops the parts finer than `precision`: '2024-03-14' becomes '2024-03' for 'month'. Never adds any. */
export function saidTruncate(s: Said, precision: SaidPrecision): Said {
  return s.slice(0, LENGTH[precision]);
}

/** A note's date as it was stored before 1.6: local epoch ms in `saidAt`, and `hasTime`. */
export function saidFromLegacy(saidAt: unknown, hasTime: unknown): Said | null {
  return typeof saidAt === 'number' && Number.isFinite(saidAt) ? saidFromMs(saidAt, !!hasTime) : null;
}

// These read a date that is already known to be valid (every stored note's is).

export function saidYear(s: Said): number {
  return Number(s.slice(0, 4));
}

/** 0–11, or null when only the year is known. */
export function saidMonth(s: Said): number | null {
  return s.length >= 7 ? Number(s.slice(5, 7)) - 1 : null;
}

/** 'YYYY-MM-DD', or null when the day isn't known. */
export function saidDay(s: Said): string | null {
  return s.length >= 10 ? s.slice(0, 10) : null;
}

/** Date.getDay() (0 = Sunday), or null when the day isn't known. */
export function saidWeekday(s: Said): number | null {
  if (s.length < 10) return null;
  return new Date(saidYear(s), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))).getDay();
}

/** 0–23, or null when the time isn't known. */
export function saidHour(s: Said): number | null {
  return s.length >= 16 ? Number(s.slice(11, 13)) : null;
}

/** The first moment of the period, in local time. Only for comparing with a range: never store it. */
export function saidStartMs(s: Said): number {
  const p = parseSaid(s);
  if (!p) return NaN;
  return new Date(p.year, p.month ?? 0, p.day ?? 1, p.hour ?? 0, p.minute ?? 0).getTime();
}

/** The last moment of the period, in local time. Only for comparing with a range: never store it. */
export function saidEndMs(s: Said): number {
  const p = parseSaid(s);
  if (!p) return NaN;
  if (p.month == null) return new Date(p.year + 1, 0, 1).getTime() - 1;
  if (p.day == null) return new Date(p.year, p.month + 1, 1).getTime() - 1;
  if (p.hour == null) return new Date(p.year, p.month, p.day + 1).getTime() - 1;
  return new Date(p.year, p.month, p.day, p.hour, (p.minute ?? 0) + 1).getTime() - 1;
}

/**
 * The whole period falls inside the range (local ms; null = open at that end).
 * '2024' is inside all of 2024, but not inside March 2024 or 1 January 2024.
 */
export function saidWithin(s: Said, from: number | null, to: number | null): boolean {
  if (from != null && saidStartMs(s) < from) return false;
  if (to != null && saidEndMs(s) > to) return false;
  return true;
}

/** Earlier first. A vaguer date comes before the exact ones inside it ('2024' before '2024-01-05'). */
export function compareSaid(a: Said, b: Said): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 'Thu, 14 Mar 2024 · 13:50', 'Thu, 14 Mar 2024', 'March 2024', '2024', or 'Date unknown'. */
export function formatSaid(s: Said | null | undefined, showTime = true): string {
  const p = parseSaid(s);
  if (!p) return 'Date unknown';
  if (p.month == null) return `${p.year}`;
  if (p.day == null) return `${MONTHS_LONG[p.month]} ${p.year}`;
  const date = `${WEEKDAYS[new Date(p.year, p.month, p.day).getDay()]}, ${p.day} ${MONTHS[p.month]} ${p.year}`;
  return showTime && p.hour != null ? `${date} · ${pad2(p.hour)}:${pad2(p.minute ?? 0)}` : date;
}

/**
 * How far in the future a date is, judged at its own precision: this month isn't
 * the future, next month is. null when it isn't in the future.
 */
export function saidFutureLabel(s: Said, now: number = Date.now()): string | null {
  const precision = saidPrecision(s);
  if (precision === 'day' || precision === 'time') return futureLabel(saidStartMs(s), precision === 'time', now);
  const today = saidFromMs(now, false);
  if (s <= saidTruncate(today, precision)) return null;
  if (precision === 'year') {
    const years = saidYear(s) - saidYear(today);
    return years === 1 ? 'next year' : `${years} years from now`;
  }
  const months = (saidYear(s) - saidYear(today)) * 12 + ((saidMonth(s) ?? 0) - (saidMonth(today) ?? 0));
  if (months === 1) return 'next month';
  if (months < 12) return `in ${months} months`;
  const years = Math.round(months / 12);
  return years === 1 ? 'about a year from now' : `about ${years} years from now`;
}

/** 'on Thu, 14 Mar 2024', 'in March 2024' or 'in 2024', for the middle of a sentence. */
export function saidPhrase(s: Said): string {
  return `${s.length >= 10 ? 'on' : 'in'} ${formatSaid(s, false)}`;
}

/** Short and plain, for a shared picture: '14 Mar 2024', 'March 2024' or '2024'. Never a weekday or time. */
export function formatSaidPlain(s: Said): string {
  const p = parseSaid(s);
  if (!p) return '';
  if (p.month == null) return `${p.year}`;
  if (p.day == null) return `${MONTHS_LONG[p.month]} ${p.year}`;
  return `${p.day} ${MONTHS[p.month]} ${p.year}`;
}
