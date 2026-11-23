import * as Crypto from 'expo-crypto';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { compareSaid, saidFromMs } from './said';
import { loadAll, saveEntries, savePeople, saveSettings } from './db';
import { UNLOCK_AT } from './jars';
import { isLockable, mapPeople, normalizeEntry } from './model';
import type { DuplicatePlan } from './duplicates';
import { isMark, makeMark, mergeMarks, readMarks } from './secrets';
import { personColors } from './theme';
import { DEFAULT_SETTINGS, Entry, EntryDraft, EntryType, Person, QuoteLine, Settings } from './types';

// ---------------------------------------------------------------------------
// Persistence lives in db.ts (SQLite on the phone, local storage on the web).
// Saves are diffed here so only notes and people that changed are written.
// ---------------------------------------------------------------------------

/** What changed between two lists of things with ids (compared by reference). */
function diffById<T extends { id: string }>(prev: T[], next: T[]): { upserts: T[]; deletes: string[] } {
  const before = new Map(prev.map((x) => [x.id, x]));
  const upserts: T[] = [];
  for (const x of next) {
    if (before.get(x.id) !== x) upserts.push(x);
    before.delete(x.id);
  }
  return { upserts, deletes: [...before.keys()] };
}

/** Stored settings merged over the defaults, including settings saved by older versions. */
function readSettings(raw: string | null): Settings {
  let saved: Partial<Settings> & { explicitInNormalJar?: boolean; lockFacts?: boolean } = {};
  try {
    saved = raw ? JSON.parse(raw) : {};
  } catch {
    saved = {};
  }
  // 1.2 called "explicit in all jars" explicitInNormalJar; 1.3 dropped lockFacts.
  const { explicitInNormalJar, lockFacts: _dropped, ...rest } = saved;
  const s: Settings = {
    ...DEFAULT_SETTINGS,
    ...rest,
    lids: { ...DEFAULT_SETTINGS.lids, ...(rest.lids ?? {}) },
    jarScale: { ...DEFAULT_SETTINGS.jarScale, ...(rest.jarScale ?? {}) },
  };
  if (rest.explicitInAllJars === undefined && typeof explicitInNormalJar === 'boolean') s.explicitInAllJars = explicitInNormalJar;
  if (!Array.isArray(s.jarHidden)) s.jarHidden = [];
  if (!Array.isArray(s.jarOnly)) s.jarOnly = [];
  s.marks = Array.isArray(s.marks) ? s.marks.filter(isMark) : [];
  if (!Array.isArray(s.dupIgnored)) s.dupIgnored = [];
  if (typeof s.phoneId !== 'string') s.phoneId = '';
  s.friends = Array.isArray(s.friends)
    ? s.friends.filter((f) => f && typeof f.phoneId === 'string' && typeof f.personId === 'string')
    : [];
  return s;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

export function newLine(personId: string | null = null): QuoteLine {
  return { id: uid(), personId, text: '', kind: 'direct' };
}

export function newDraft(type: EntryType = 'quote'): EntryDraft {
  return {
    type,
    ownerId: null,
    lines: [newLine()],
    context: '',
    punchline: 'last',
    wording: 'direct',
    related: [],
    dateMode: 'now',
    said: saidFromMs(Date.now(), false),
    explicit: false,
    starred: false,
  };
}

export function entryToDraft(e: Entry): EntryDraft {
  const last = e.lines[e.lines.length - 1];
  let punchline = 'last';
  if (e.type === 'joke') {
    if (!e.punchlineId) punchline = 'none';
    else if (e.punchlineId !== last?.id) punchline = e.punchlineId;
  }
  return {
    type: e.type,
    ownerId: e.ownerId,
    lines: e.lines.map((l) => ({ ...l })),
    context: e.context,
    punchline,
    wording: e.type === 'joke' ? (e.lines[0]?.kind ?? 'direct') : 'direct',
    related: e.related.map((r) => r.id),
    dateMode: e.said == null ? 'none' : 'date',
    said: e.said ?? saidFromMs(Date.now(), false),
    explicit: e.explicit,
    starred: e.starred,
  };
}

function cleanLine(l: QuoteLine): QuoteLine {
  const line: QuoteLine = { id: l.id, personId: l.personId, text: l.text.trim(), kind: l.kind };
  const note = l.note?.trim();
  if (note) line.note = note;
  return line;
}

/** The parts of an Entry that come from the form. */
export function draftFields(d: EntryDraft, now: number) {
  const said = d.dateMode === 'now' ? saidFromMs(now, true) : d.dateMode === 'date' ? d.said : null;

  const filled = d.lines.filter((l) => l.text.trim().length > 0);
  let lines: QuoteLine[];
  let ownerId: string | null = null;
  let punchlineId: string | null = null;
  let context = d.context.trim();

  if (d.type === 'quote') {
    lines = filled.map(cleanLine);
  } else if (d.type === 'joke') {
    ownerId = d.ownerId;
    lines = filled.map((l) => ({ ...cleanLine(l), personId: null, kind: d.wording, character: (l.character ?? '').trim() }));
    if (d.punchline !== 'none' && lines.length > 0) {
      const chosen = lines.find((l) => l.id === d.punchline);
      // A one-line joke has nothing to hide behind, unless that line was picked on purpose.
      if (chosen) punchlineId = chosen.id;
      else if (lines.length > 1) punchlineId = lines[lines.length - 1].id;
    }
  } else {
    ownerId = d.ownerId;
    const text = filled.map((l) => l.text.trim()).join('\n');
    lines = text ? [{ id: filled[0].id, personId: null, text, kind: 'direct' }] : [];
    context = '';
  }

  const related = [...new Set(d.related)].map((id) => ({ kind: 'person' as const, id }));
  return { type: d.type, ownerId, lines, context, punchlineId, related, said, explicit: d.explicit, starred: d.starred };
}

export function draftToEntry(d: EntryDraft, source: Entry['source'] = 'manual'): Entry {
  const now = Date.now();
  return { id: uid(), createdAt: now, source, ...draftFields(d, now) };
}

async function hashPin(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

/**
 * Newest first; notes with no date go last, newest-added first. A note with only
 * a year or a month comes after the exact dates inside it ('2024' after 5 Jan 2024).
 */
export function byNewest(a: Entry, b: Entry): number {
  if (a.said == null && b.said == null) return b.createdAt - a.createdAt;
  if (a.said == null) return 1;
  if (b.said == null) return -1;
  return compareSaid(b.said, a.said) || b.createdAt - a.createdAt;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

/**
 * The store is split into four contexts so a change only re-renders the screens
 * that use it: changing a setting does not touch Search, Stats or People, and
 * adding a note does not touch Settings. Prefer the narrow hooks below;
 * `useStore()` (everything) is for places that really need it all.
 */

export interface DataValue {
  loaded: boolean;
  people: Person[];
  peopleById: Record<string, Person>;
  /** Every entry, including locked ones. Prefer `entries` in UI. */
  allEntries: Entry[];
  /** Entries the user may currently see (locked ones removed while locked). */
  entries: Entry[];
  hiddenCount: number;
}

export interface LockValue {
  hasPasscode: boolean;
  unlocked: boolean;
}

export interface MeValue {
  /** The person who is you, or null when not set (or they no longer exist). */
  meId: string | null;
  /** Notes say "Me" and lists tag you. Your own profile says Me either way. */
  showMeAsMe: boolean;
}

export interface ActionsValue {
  addPerson: (name: string) => Person;
  renamePerson: (id: string, name: string) => boolean;
  setPersonColor: (id: string, color: string) => void;
  deletePerson: (id: string) => void;
  mergePeople: (fromId: string, intoId: string) => void;

  addEntry: (draft: EntryDraft) => Entry;
  addEntries: (entries: Entry[], newPeople?: Person[]) => void;
  updateEntry: (id: string, draft: EntryDraft) => void;
  deleteEntry: (id: string) => void;
  /**
   * Deletes duplicates. The note kept in each group picks up a star, context,
   * line notes, related people and a more exact date that only the deleted copies had.
   * Returns how many were deleted.
   */
  removeDuplicates: (plans: DuplicatePlan[]) => number;
  toggleStar: (id: string) => void;

  setPasscode: (pin: string) => Promise<void>;
  checkPasscode: (pin: string) => Promise<boolean>;
  removePasscode: () => void;
  unlock: (pin: string) => Promise<boolean>;
  lock: () => void;

  updateSettings: (patch: Partial<Settings>) => void;
  /** Remember (or update) which of your people a friend's phone belongs to. */
  rememberFriend: (phoneId: string, name: string, personId: string) => void;
  forgetFriend: (phoneId: string) => void;
  exportBackup: () => string;
  restoreBackup: (json: string) => { people: number; entries: number };
  eraseAll: () => void;
  /**
   * Saves that a secret was found. Returns null if it already had been;
   * otherwise whether it's the first secret ever found here.
   */
  findSecret: (id: string) => { first: boolean } | null;
}

type StoreValue = DataValue & LockValue & ActionsValue & { settings: Settings };

const DataContext = createContext<DataValue | null>(null);
const SettingsContext = createContext<Settings | null>(null);
const LockContext = createContext<LockValue | null>(null);
const MeContext = createContext<MeValue | null>(null);
const ActionsContext = createContext<ActionsValue | null>(null);

function need<T>(v: T | null): T {
  if (v == null) throw new Error('People Jars store used outside <StoreProvider>');
  return v;
}

/** Notes and people. Re-renders when they change (or the lock changes what is visible). */
export const useData = () => need(useContext(DataContext));
/** Settings only. */
export const useSettings = () => need(useContext(SettingsContext));
/** Whether a passcode is set and whether it has been entered. */
export const useLock = () => need(useContext(LockContext));
/** Which person is you. Only changes when that does, so note cards can use it cheaply. */
export const useMe = () => need(useContext(MeContext));
/** Every action. Never changes, so it never causes a re-render on its own. */
export const useActions = () => need(useContext(ActionsContext));

/** Everything at once. Re-renders on any change; use the narrow hooks where you can. */
export function useStore(): StoreValue {
  return { ...useData(), ...useLock(), ...useActions(), settings: useSettings() };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [people, setPeopleState] = useState<Person[]>([]);
  const [allEntries, setEntriesState] = useState<Entry[]>([]);
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [unlocked, setUnlocked] = useState(false);

  // Refs mirror state so mutations can read the latest value synchronously
  // (e.g. create a person and immediately use it in the same handler).
  const peopleRef = useRef<Person[]>([]);
  const entriesRef = useRef<Entry[]>([]);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());

  const enqueue = useCallback((job: () => Promise<unknown>) => {
    writeQueue.current = writeQueue.current.then(job).then(
      () => undefined,
      (err) => console.warn('People Jars: failed to save', err),
    );
  }, []);

  const setPeople = useCallback(
    (next: Person[]) => {
      const { upserts, deletes } = diffById(peopleRef.current, next);
      peopleRef.current = next;
      setPeopleState(next);
      enqueue(() => savePeople(next, upserts, deletes));
    },
    [enqueue],
  );

  const setEntries = useCallback(
    (next: Entry[]) => {
      const { upserts, deletes } = diffById(entriesRef.current, next);
      entriesRef.current = next;
      setEntriesState(next);
      enqueue(() => saveEntries(next, upserts, deletes));
    },
    [enqueue],
  );

  const setSettings = useCallback(
    (next: Settings) => {
      settingsRef.current = next;
      setSettingsState(next);
      const json = JSON.stringify(next);
      enqueue(() => saveSettings(json));
    },
    [enqueue],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await loadAll();
        if (cancelled) return;
        const e: Entry[] = [];
        for (const raw of stored.entries) {
          const entry = normalizeEntry(raw, uid);
          if (entry) e.push(entry);
        }
        peopleRef.current = stored.people;
        settingsRef.current = readSettings(stored.settingsRaw);
        entriesRef.current = e;
        setPeopleState(peopleRef.current);
        setSettingsState(settingsRef.current);
        setEntriesState(e);
        // First start (or an older version): give this phone its own id for meeting friends' phones.
        if (!settingsRef.current.phoneId) setSettings({ ...settingsRef.current, phoneId: Crypto.randomUUID() });
      } catch (err) {
        console.warn('People Jars: failed to load', err);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setSettings]);

  // Re-lock whenever the app leaves the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') setUnlocked(false);
    });
    return () => sub.remove();
  }, []);

  // ---- people -------------------------------------------------------------

  const addPerson = useCallback(
    (rawName: string): Person => {
      const name = rawName.trim().replace(/\s+/g, ' ');
      const existing = peopleRef.current.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (existing) return existing;
      const person: Person = {
        id: uid(),
        name,
        color: personColors[peopleRef.current.length % personColors.length],
        createdAt: Date.now(),
      };
      setPeople([...peopleRef.current, person]);
      return person;
    },
    [setPeople],
  );

  const renamePerson = useCallback(
    (id: string, rawName: string): boolean => {
      const name = rawName.trim().replace(/\s+/g, ' ');
      if (!name) return false;
      const clash = peopleRef.current.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase());
      if (clash) return false;
      setPeople(peopleRef.current.map((p) => (p.id === id ? { ...p, name } : p)));
      return true;
    },
    [setPeople],
  );

  const setPersonColor = useCallback(
    (id: string, color: string) => {
      setPeople(peopleRef.current.map((p) => (p.id === id ? { ...p, color } : p)));
    },
    [setPeople],
  );

  const reassign = useCallback(
    (fromId: string, toId: string | null) => {
      let touched = false;
      const next = entriesRef.current.map((e) => {
        if (e.ownerId !== fromId && !e.related.some((r) => r.id === fromId) && !e.lines.some((l) => l.personId === fromId)) {
          return e;
        }
        touched = true;
        return mapPeople(e, (id) => (id === fromId ? toId : id));
      });
      if (touched) setEntries(next);
    },
    [setEntries],
  );

  /**
   * Keeps settings that point at people in step when someone is merged, or deleted (toId null):
   * the jars' hidden and "show only" lists, Me, and remembered friends' phones.
   */
  const remapSettingsPerson = useCallback(
    (fromId: string, toId: string | null) => {
      const s = settingsRef.current;
      const hiddenHit = s.jarHidden.includes(fromId);
      const onlyHit = s.jarOnly.includes(fromId);
      const meHit = s.meId === fromId;
      const friendsHit = s.friends.some((f) => f.personId === fromId);
      if (!hiddenHit && !onlyHit && !meHit && !friendsHit) return;
      const next = { ...s };
      const swap = (list: string[]) => {
        const out = list.filter((x) => x !== fromId);
        if (toId && !out.includes(toId)) out.push(toId);
        return out;
      };
      if (hiddenHit) next.jarHidden = swap(s.jarHidden);
      if (onlyHit) next.jarOnly = swap(s.jarOnly);
      if (meHit) next.meId = toId;
      if (friendsHit) {
        next.friends = toId
          ? s.friends.map((f) => (f.personId === fromId ? { ...f, personId: toId } : f))
          : s.friends.filter((f) => f.personId !== fromId);
      }
      setSettings(next);
    },
    [setSettings],
  );

  const deletePerson = useCallback(
    (id: string) => {
      reassign(id, null);
      remapSettingsPerson(id, null);
      setPeople(peopleRef.current.filter((p) => p.id !== id));
    },
    [reassign, remapSettingsPerson, setPeople],
  );

  const mergePeople = useCallback(
    (fromId: string, intoId: string) => {
      if (fromId === intoId) return;
      reassign(fromId, intoId);
      remapSettingsPerson(fromId, intoId);
      setPeople(peopleRef.current.filter((p) => p.id !== fromId));
    },
    [reassign, remapSettingsPerson, setPeople],
  );

  // ---- entries ------------------------------------------------------------

  const addEntry = useCallback(
    (draft: EntryDraft): Entry => {
      const entry = draftToEntry(draft, 'manual');
      setEntries([...entriesRef.current, entry]);
      return entry;
    },
    [setEntries],
  );

  const addEntries = useCallback(
    (incoming: Entry[], newPeople: Person[] = []) => {
      if (newPeople.length) setPeople([...peopleRef.current, ...newPeople]);
      if (incoming.length) setEntries([...entriesRef.current, ...incoming]);
    },
    [setEntries, setPeople],
  );

  const updateEntry = useCallback(
    (id: string, draft: EntryDraft) => {
      setEntries(entriesRef.current.map((e) => (e.id === id ? { ...e, ...draftFields(draft, Date.now()) } : e)));
    },
    [setEntries],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      setEntries(entriesRef.current.filter((e) => e.id !== id));
    },
    [setEntries],
  );

  const removeDuplicates = useCallback(
    (plans: DuplicatePlan[]) => {
      const byId = new Map(entriesRef.current.map((e) => [e.id, e]));
      const gone = new Set<string>();
      const kept = new Map<string, Entry>();
      for (const plan of plans) {
        const removed = plan.remove.map((id) => byId.get(id)).filter((e): e is Entry => !!e);
        removed.forEach((e) => gone.add(e.id));
        const keep = plan.keep ? byId.get(plan.keep) : undefined;
        if (!keep || !removed.length) continue;
        // Nothing worth having is lost: whatever only the deleted copies had moves to the one kept.
        const related = [...keep.related];
        for (const e of removed) for (const r of e.related) if (!related.some((x) => x.id === r.id)) related.push(r);
        const lines = keep.lines.map((l, i) => {
          if (l.note?.trim()) return l;
          const note = removed.find((e) => e.lines.length === keep.lines.length && e.lines[i]?.note?.trim())?.lines[i].note;
          return note ? { ...l, note } : l;
        });
        const context =
          keep.context.trim() || keep.type === 'fact' ? keep.context : (removed.find((e) => e.context.trim())?.context ?? '');
        // A more exact date that fits the kept one ('2026' → '2026-10-03T19:40'), or any date if it had none.
        let said = keep.said;
        for (const e of removed) {
          if (e.said && (said == null || (e.said.startsWith(said) && e.said.length > said.length))) said = e.said;
        }
        kept.set(keep.id, { ...keep, starred: keep.starred || removed.some((e) => e.starred), context, related, lines, said });
      }
      if (!gone.size) return 0;
      setEntries(entriesRef.current.filter((e) => !gone.has(e.id)).map((e) => kept.get(e.id) ?? e));
      return gone.size;
    },
    [setEntries],
  );

  const toggleStar = useCallback(
    (id: string) => {
      setEntries(entriesRef.current.map((e) => (e.id === id ? { ...e, starred: !e.starred } : e)));
    },
    [setEntries],
  );

  // ---- passcode -----------------------------------------------------------

  const setPasscode = useCallback(
    async (pin: string) => {
      const salt = Crypto.randomUUID();
      const hash = await hashPin(pin, salt);
      setSettings({ ...settingsRef.current, passcodeHash: hash, passcodeSalt: salt });
      setUnlocked(true);
    },
    [setSettings],
  );

  const checkPasscode = useCallback(async (pin: string) => {
    const { passcodeHash, passcodeSalt } = settingsRef.current;
    if (!passcodeHash || !passcodeSalt) return true;
    return (await hashPin(pin, passcodeSalt)) === passcodeHash;
  }, []);

  const removePasscode = useCallback(() => {
    setSettings({ ...settingsRef.current, passcodeHash: null, passcodeSalt: null });
    setUnlocked(false);
  }, [setSettings]);

  const unlock = useCallback(
    async (pin: string) => {
      const ok = await checkPasscode(pin);
      if (ok) setUnlocked(true);
      return ok;
    },
    [checkPasscode],
  );

  const lock = useCallback(() => setUnlocked(false), []);

  // ---- settings / backup --------------------------------------------------

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => setSettings({ ...settingsRef.current, ...patch }),
    [setSettings],
  );

  const rememberFriend = useCallback(
    (phoneId: string, name: string, personId: string) => {
      if (!phoneId || phoneId === settingsRef.current.phoneId) return;
      const friend = { phoneId, name, personId, lastSeen: Date.now() };
      const others = settingsRef.current.friends.filter((f) => f.phoneId !== phoneId);
      setSettings({ ...settingsRef.current, friends: [...others, friend] });
    },
    [setSettings],
  );

  const forgetFriend = useCallback(
    (phoneId: string) => {
      const friends = settingsRef.current.friends.filter((f) => f.phoneId !== phoneId);
      setSettings({ ...settingsRef.current, friends });
    },
    [setSettings],
  );

  const exportBackup = useCallback(() => {
    return JSON.stringify({
      app: 'people-jars',
      version: 2,
      exportedAt: new Date().toISOString(),
      people: peopleRef.current,
      entries: entriesRef.current,
      meId: settingsRef.current.meId,
      // Found secrets, scrambled: see secrets.ts.
      marks: settingsRef.current.marks,
    });
  }, []);

  const restoreBackup = useCallback(
    (json: string) => {
      const data = JSON.parse(json) as { app?: string; people?: Person[]; entries?: unknown[]; meId?: unknown; marks?: unknown };
      if (data.app !== 'people-jars' || !Array.isArray(data.people) || !Array.isArray(data.entries)) {
        throw new Error('That does not look like a People Jars backup.');
      }
      // Merge: keep what is here, add anything from the backup that is missing.
      const idMap: Record<string, string> = {};
      const nextPeople = [...peopleRef.current];
      let addedPeople = 0;
      for (const p of data.people) {
        if (!p || typeof p.name !== 'string' || typeof p.id !== 'string') continue;
        const match = nextPeople.find((x) => x.id === p.id || x.name.toLowerCase() === p.name.toLowerCase());
        if (match) {
          idMap[p.id] = match.id;
        } else {
          nextPeople.push({
            id: p.id,
            name: p.name,
            color: p.color || personColors[nextPeople.length % personColors.length],
            createdAt: p.createdAt || Date.now(),
          });
          idMap[p.id] = p.id;
          addedPeople++;
        }
      }
      const have = new Set(entriesRef.current.map((e) => e.id));
      const nextEntries = [...entriesRef.current];
      let addedEntries = 0;
      for (const raw of data.entries) {
        const entry = normalizeEntry(raw, uid);
        if (!entry || have.has(entry.id)) continue;
        nextEntries.push(mapPeople(entry, (id) => idMap[id] ?? null));
        addedEntries++;
      }
      if (addedPeople) setPeople(nextPeople);
      if (addedEntries) setEntries(nextEntries);
      // Who Me is comes back too, but never replaces a Me already set here.
      const currentMe = settingsRef.current.meId;
      const backupMe = typeof data.meId === 'string' ? idMap[data.meId] : undefined;
      if (backupMe && !(currentMe && nextPeople.some((p) => p.id === currentMe))) {
        setSettings({ ...settingsRef.current, meId: backupMe });
      }
      // Secrets found before come back too (only ones that check out; see secrets.ts).
      if (Array.isArray(data.marks)) {
        const merged = mergeMarks(settingsRef.current.marks, data.marks);
        if (merged.length !== settingsRef.current.marks.length) setSettings({ ...settingsRef.current, marks: merged });
      }
      return { people: addedPeople, entries: addedEntries };
    },
    [setEntries, setPeople, setSettings],
  );

  const eraseAll = useCallback(() => {
    setPeople([]);
    setEntries([]);
    const s = settingsRef.current;
    if (s.jarHidden.length || s.jarOnly.length || s.meId || s.friends.length || s.marks.length) {
      setSettings({ ...s, jarHidden: [], jarOnly: [], meId: null, friends: [], marks: [] });
    }
  }, [setEntries, setPeople, setSettings]);

  const findSecret = useCallback(
    (id: string) => {
      const marks = settingsRef.current.marks;
      const found = readMarks(marks);
      if (id in found) return null;
      setSettings({ ...settingsRef.current, marks: [...marks, makeMark(id, Date.now())] });
      return { first: Object.keys(found).length === 0 };
    },
    [setSettings],
  );

  // ---- derived ------------------------------------------------------------

  const hasPasscode = !!settings.passcodeHash;
  const showLocked = !hasPasscode || unlocked;

  const entries = useMemo(
    () => (showLocked ? allEntries : allEntries.filter((e) => !isLockable(e))),
    [allEntries, showLocked],
  );

  // 300 notes unlocks jar sizes, once and for good.
  useEffect(() => {
    if (loaded && !settingsRef.current.jarSizesUnlocked && allEntries.length >= UNLOCK_AT) {
      setSettings({ ...settingsRef.current, jarSizesUnlocked: true });
    }
  }, [loaded, allEntries.length, setSettings]);
  const hiddenCount = allEntries.length - entries.length;

  const peopleById = useMemo(() => {
    const map: Record<string, Person> = {};
    for (const p of people) map[p.id] = p;
    return map;
  }, [people]);

  const data = useMemo<DataValue>(
    () => ({ loaded, people, peopleById, allEntries, entries, hiddenCount }),
    [loaded, people, peopleById, allEntries, entries, hiddenCount],
  );
  const lockValue = useMemo<LockValue>(() => ({ hasPasscode, unlocked }), [hasPasscode, unlocked]);
  const meId = settings.meId && peopleById[settings.meId] ? settings.meId : null;
  const meValue = useMemo<MeValue>(() => ({ meId, showMeAsMe: settings.showMeAsMe }), [meId, settings.showMeAsMe]);
  // Every action is a stable callback, so this object is made once.
  const actions = useMemo<ActionsValue>(
    () => ({
      addPerson,
      renamePerson,
      setPersonColor,
      deletePerson,
      mergePeople,
      addEntry,
      addEntries,
      updateEntry,
      deleteEntry,
      removeDuplicates,
      toggleStar,
      setPasscode,
      checkPasscode,
      removePasscode,
      unlock,
      lock,
      updateSettings,
      rememberFriend,
      forgetFriend,
      exportBackup,
      restoreBackup,
      eraseAll,
      findSecret,
    }),
    [
      addPerson,
      renamePerson,
      setPersonColor,
      deletePerson,
      mergePeople,
      addEntry,
      addEntries,
      updateEntry,
      deleteEntry,
      removeDuplicates,
      toggleStar,
      setPasscode,
      checkPasscode,
      removePasscode,
      unlock,
      lock,
      updateSettings,
      rememberFriend,
      forgetFriend,
      exportBackup,
      restoreBackup,
      eraseAll,
      findSecret,
    ],
  );

  return (
    <ActionsContext.Provider value={actions}>
      <LockContext.Provider value={lockValue}>
        <SettingsContext.Provider value={settings}>
          <MeContext.Provider value={meValue}>
            <DataContext.Provider value={data}>{children}</DataContext.Provider>
          </MeContext.Provider>
        </SettingsContext.Provider>
      </LockContext.Provider>
    </ActionsContext.Provider>
  );
}
