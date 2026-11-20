export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** Indexed by Date.getDay(): 0 = Sunday. */
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAYS_2 = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
/** Display order, Sunday first, as Date.getDay() values. */
export const WEEK_ORDER = [0, 1, 2, 3, 4, 5, 6];

/**
 * Reads a typed time: "1350", "13:50", "950", "9:05", "9", "1:50pm", "9 am".
 * Returns [hours, minutes] or null.
 */
export function parseTime(input: string): [number, number] | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, '').replace(/\./g, '');
  const m = /^(\d{1,2})(?:[:h](\d{2}))?(am|pm|a|p)?$/.exec(s) ?? /^(\d{3,4})(am|pm|a|p)?$/.exec(s);
  if (!m) return null;
  let h: number;
  let min: number;
  let ampm: string | undefined;
  if (m.length === 4) {
    h = Number(m[1]);
    min = m[2] ? Number(m[2]) : 0;
    ampm = m[3];
  } else {
    const digits = m[1];
    h = Number(digits.slice(0, digits.length - 2));
    min = Number(digits.slice(-2));
    ampm = m[2];
  }
  if (ampm) {
    if (h < 1 || h > 12) return null;
    if (ampm.startsWith('p') && h < 12) h += 12;
    if (ampm.startsWith('a') && h === 12) h = 0;
  }
  if (h > 23 || min > 59) return null;
  return [h, min];
}

export function formatHM(h: number, m: number): string {
  return `${h < 10 ? `0${h}` : h}:${m < 10 ? `0${m}` : m}`;
}

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

export function formatDate(ms: number): string {
  const d = new Date(ms);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatWhen(saidAt: number | null, hasTime: boolean): string {
  if (saidAt == null) return 'Date unknown';
  return hasTime ? `${formatDate(saidAt)} · ${formatTime(saidAt)}` : formatDate(saidAt);
}

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function endOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function startOfMonth(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

export function startOfYear(ms: number): number {
  return new Date(new Date(ms).getFullYear(), 0, 1).getTime();
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

export function sameDay(a: number, b: number): boolean {
  return startOfDay(a) === startOfDay(b);
}

/** Keeps the day from `dayMs` and takes hours/minutes from the arguments. */
export function withTime(dayMs: number, hours: number, minutes: number): number {
  const d = new Date(dayMs);
  d.setHours(hours, minutes, 0, 0);
  return d.getTime();
}

/**
 * How far in the future a picked date is, e.g. "later today", "tomorrow", "in 3 days", "in 2 months".
 * null when it is not in the future. Day-only dates count from the start of today.
 */
export function futureLabel(ms: number, hasTime: boolean, now: number = Date.now()): string | null {
  if (hasTime ? ms <= now : startOfDay(ms) <= startOfDay(now)) return null;
  const days = Math.round((startOfDay(ms) - startOfDay(now)) / 86400000);
  if (days <= 0) return 'later today';
  if (days === 1) return 'tomorrow';
  if (days < 45) return `in ${days} days`;
  const months = Math.round(days / 30.4);
  if (months < 12) return `in ${months} months`;
  const years = Math.round(days / 365);
  return years === 1 ? 'about a year from now' : `about ${years} years from now`;
}

/** "a minute ago" / "12 minutes ago", for things that happened recently. */
export function minutesAgo(t: number): string {
  const m = Math.max(1, Math.round((Date.now() - t) / 60_000));
  return m === 1 ? 'a minute ago' : `${m} minutes ago`;
}
