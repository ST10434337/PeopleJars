import type Ionicons from '@expo/vector-icons/Ionicons';
import type React from 'react';

/** Which shelf of the secret cabinet a secret sits on. */
export type SecretShelf = 'egg' | 'badge';

export interface Secret {
  /** Never rename or reuse one: saved marks are made from it. */
  id: string;
  shelf: SecretShelf;
  name: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  /** How it was found. Only shown once it has been. */
  how: string;
}

/** Every secret in this version. Add new ones at the end. */
export const SECRETS: Secret[] = [
  {
    id: 'hello',
    shelf: 'egg',
    name: 'Hello?',
    icon: 'chatbubble-ellipses-outline',
    how: 'Tapped a jar 7 times in a row, and something inside answered.',
  },
  {
    id: 'knock',
    shelf: 'egg',
    name: 'Who’s There?',
    icon: 'hand-left-outline',
    how: 'Put a knock-knock joke in the jar.',
  },
];

export const SHELF_TITLE: Record<SecretShelf, string> = { egg: 'Easter eggs', badge: 'Badges' };

// ---------------------------------------------------------------------------
// Marks: how found secrets are saved
// ---------------------------------------------------------------------------

/*
 * A found secret is saved (in settings, and in backups) as a "mark": a scrambled
 * token, a dot, and when it was found in base 36, e.g. "1x3kq0f9b2wz.mhy2k4cl".
 * The token is made from the secret's id and that time, so:
 *  - a backup never names a secret, found or not;
 *  - an edited or made-up mark matches no secret and is ignored, so you can't
 *    tick secrets off by editing a backup;
 *  - marks from a newer app (secrets this version doesn't know) are kept but not shown.
 * This hides secrets; it doesn't protect them. Someone reading the app's code
 * could still work out how to make a mark.
 */

const PEPPER = 'people-jars|cabinet|v1';

/** cyrb53: a quick 53-bit string hash, as base 36. */
function scramble(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function makeMark(id: string, at: number): string {
  const when = Math.floor(at).toString(36);
  return `${scramble(`${PEPPER}|${id}|${when}`)}.${when}`;
}

const MARK_RE = /^[0-9a-z]{1,16}\.[0-9a-z]{1,12}$/;

/** Shaped like a mark. Says nothing about whether it matches a secret. */
export function isMark(v: unknown): v is string {
  return typeof v === 'string' && MARK_RE.test(v);
}

/** The secret a mark proves was found, and when, or null if it matches none this version knows. */
function readMark(mark: string): { id: string; at: number } | null {
  if (!isMark(mark)) return null;
  const at = parseInt(mark.slice(mark.indexOf('.') + 1), 36);
  for (const s of SECRETS) if (makeMark(s.id, at) === mark) return { id: s.id, at };
  return null;
}

/** Which secrets have been found, and when (ms). Marks that match nothing count for nothing. */
export function readMarks(marks: string[]): Record<string, number> {
  const found: Record<string, number> = {};
  for (const m of marks) {
    const r = readMark(m);
    if (r && !(r.id in found)) found[r.id] = r.at;
  }
  return found;
}

/**
 * Adds marks from a backup to the ones here. A secret already found here keeps
 * this phone's date. Marks this version can't read are kept for a newer one.
 */
export function mergeMarks(have: string[], incoming: unknown[]): string[] {
  const known = new Set(Object.keys(readMarks(have)));
  const out = [...have];
  for (const m of incoming) {
    if (!isMark(m) || out.includes(m)) continue;
    const r = readMark(m);
    if (r) {
      if (known.has(r.id)) continue;
      known.add(r.id);
    }
    out.push(m);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Telling the app a secret was just found (for the "Secret found" pop-up)
// ---------------------------------------------------------------------------

export interface SecretFoundEvent {
  secret: Secret;
  /** The first secret ever found on this phone: the cabinet has just appeared on Profile. */
  first: boolean;
}

const listeners = new Set<(e: SecretFoundEvent) => void>();

export function onSecretFound(listener: (e: SecretFoundEvent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function announceSecret(e: SecretFoundEvent): void {
  listeners.forEach((l) => l(e));
}
