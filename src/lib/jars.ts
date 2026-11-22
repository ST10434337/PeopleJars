import { hiddenFromJar, onlyInJar } from './model';
import type { Entry, JarKind, PotionColor, Settings } from './types';

/** How many notes make each jar look full at the normal size. */
export const JAR_BASE: Record<JarKind, number> = { normal: 200, explicit: 100, jokes: 100, facts: 75 };
/** Size steps offered once bigger jars are unlocked. */
export const JAR_SCALES = [1, 1.5, 2, 3, 5, 10, 20, 50];
/** No jar is ever sized beyond this. */
export const JAR_MAX = 10000;
/** Notes (of every kind) needed to unlock jar sizes. */
export const UNLOCK_AT = 300;

export const JAR_TITLE: Record<JarKind, string> = {
  normal: 'The jar',
  jokes: 'Jokes jar',
  facts: 'Facts jar',
  explicit: 'Explicit jar',
};

/** Liquid colour, its lighter surface, and the paper colour for notes drawn from it. */
export const POTION_COLORS: Record<PotionColor, { liquid: string; surface: string; paper: string; label: string }> = {
  purple: { liquid: '#7634A0', surface: '#B078DE', paper: '#E0B8F2', label: 'Purple' },
  green: { liquid: '#4E9A2E', surface: '#9BE06B', paper: '#CDEDB4', label: 'Green' },
  blue: { liquid: '#2A6FB8', surface: '#7DB6F0', paper: '#BFDCF7', label: 'Blue' },
  red: { liquid: '#C0332B', surface: '#F2766B', paper: '#F7BDB7', label: 'Red' },
  gold: { liquid: '#C9921A', surface: '#F2CF5B', paper: '#F8E39A', label: 'Gold' },
};

/** How many notes fill this jar, with the user's size applied. */
export function jarCapacity(kind: JarKind, settings: Settings): number {
  const scale = settings.jarSizesUnlocked ? settings.jarScale[kind] || 1 : 1;
  return Math.min(JAR_MAX, Math.round(JAR_BASE[kind] * Math.max(1, scale)));
}

/** 0..1, how full the jar looks. */
export function fillOf(count: number, capacity: number): number {
  return capacity > 0 ? Math.min(1, count / capacity) : 0;
}

/** The jars on the Jar tab, in swipe order. The explicit one only while [E] notes are visible. */
export function jarKinds(settings: Settings, explicitOpen: boolean): JarKind[] {
  const out: JarKind[] = ['normal'];
  if (settings.jokesJar) out.push('jokes');
  if (settings.factsJar) out.push('facts');
  if (explicitOpen) out.push('explicit');
  return out;
}

/** Whether a note belongs in a jar, ignoring hidden people. `entries` are already the visible ones. */
export function belongsIn(kind: JarKind, e: Entry, settings: Settings): boolean {
  const typeOk =
    e.type === 'quote' || (e.type === 'joke' && settings.jarShowJokes) || (e.type === 'fact' && settings.jarShowFacts);
  switch (kind) {
    case 'normal':
      return typeOk && (!e.explicit || settings.explicitInAllJars);
    case 'jokes':
      return e.type === 'joke' && (!e.explicit || settings.explicitInAllJars);
    case 'facts':
      return e.type === 'fact' && (!e.explicit || settings.explicitInAllJars);
    case 'explicit':
      return e.explicit && typeOk;
  }
}

export interface JarPool {
  /** What can come out of the jar. */
  notes: Entry[];
  /** How many would be in it if nobody were hidden or left out by "show only" (explains an empty jar). */
  withHidden: number;
}

export function jarPool(kind: JarKind, entries: Entry[], settings: Settings): JarPool {
  const all = entries.filter((e) => belongsIn(kind, e, settings));
  return {
    notes: all.filter((e) => !hiddenFromJar(e, settings.jarHidden) && onlyInJar(e, settings.jarOnly)),
    withHidden: all.length,
  };
}

/** Joke counts (for a 100-note jar) at which the mood face changes. The first few stay fixed so they come quickly. */
export const MOOD_STEPS = [0, 1, 3, 5, 7, 9, 12, 16, 20, 26, 33, 41, 50, 62, 78, 100];
export const MOODS = [
  'frown',
  'sad',
  'confused',
  'meh',
  'flat',
  'smirk',
  'smile',
  'upside',
  'grin',
  'bigeyes',
  'happy',
  'squint',
  'teeth',
  'tongue',
  'tears',
  'rofl',
] as const;
export type Mood = (typeof MOODS)[number];

/** Which face the jokes jar wears, scaled to its size. */
export function moodFor(count: number, capacity: number): Mood {
  let stage = 0;
  MOOD_STEPS.forEach((t, i) => {
    const at = t <= 9 ? t : Math.round((t * capacity) / 100);
    if (count >= at) stage = i;
  });
  return MOODS[stage];
}
