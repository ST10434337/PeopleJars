import { useMemo } from 'react';

import { useData, useMe } from './store';
import { Person } from './types';

/** What notes call you while "Show me as Me" is on. */
export const ME = 'Me';

/**
 * Looks people up for drawing a note. While "Show me as Me" is on, the Me person
 * comes back named "Me" (same id and colour, so tapping still opens their profile).
 * `fallback` finds people the store does not have yet, e.g. the import preview's new people.
 */
export function useNoteResolve(fallback?: (id: string) => Person | undefined) {
  const { peopleById } = useData();
  const { meId, showMeAsMe } = useMe();
  const meOnNotes = useMemo(() => {
    const me = meId && showMeAsMe ? peopleById[meId] : undefined;
    return me ? { ...me, name: ME } : undefined;
  }, [peopleById, meId, showMeAsMe]);
  return (id: string | null): Person | undefined => {
    if (!id) return undefined;
    if (meOnNotes && id === meOnNotes.id) return meOnNotes;
    return peopleById[id] ?? fallback?.(id);
  };
}

/** A person's name for chips and charts: "Luke (me)" while "Show me as Me" is on. */
export function useListName() {
  const { meId, showMeAsMe } = useMe();
  return (p: Person) => (showMeAsMe && p.id === meId ? `${p.name} (me)` : p.name);
}

/** Moves the Me person to the front of a list (in place) and returns it. */
export function pinMe<T extends { id: string }>(list: T[], meId: string | null): T[] {
  const i = meId ? list.findIndex((p) => p.id === meId) : -1;
  if (i > 0) list.unshift(...list.splice(i, 1));
  return list;
}
