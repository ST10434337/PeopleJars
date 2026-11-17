import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { startOfDay } from './dates';
import { isLockable, mapPeople, normalizeEntry } from './model';
import { personColors } from './theme';
import { DEFAULT_SETTINGS, Entry, EntryDraft, EntryType, Person, QuoteLine, Settings } from './types';

// ---------------------------------------------------------------------------
// Persistence. Everything lives on the device in AsyncStorage. Entries are
// split into chunks so no single stored value gets large enough to hit
// Android's per-row read limit.
// ---------------------------------------------------------------------------

const K_PEOPLE = 'pj:people';
const K_SETTINGS = 'pj:settings';
const K_CHUNK_COUNT = 'pj:entries:count';
const chunkKey = (i: number) => `pj:entries:${i}`;
const CHUNK_SIZE = 200;

let lastChunks: string[] = [];

async function writeEntries(entries: Entry[]): Promise<void> {
  const chunks: string[] = [];
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    chunks.push(JSON.stringify(entries.slice(i, i + CHUNK_SIZE)));
  }
  const sets: [string, string][] = [];
  chunks.forEach((c, i) => {
    if (lastChunks[i] !== c) sets.push([chunkKey(i), c]);
  });
  if (chunks.length !== lastChunks.length) sets.push([K_CHUNK_COUNT, String(chunks.length)]);
  const removes: string[] = [];
  for (let i = chunks.length; i < lastChunks.length; i++) removes.push(chunkKey(i));
  if (sets.length) await AsyncStorage.multiSet(sets);
  if (removes.length) await AsyncStorage.multiRemove(removes);
  lastChunks = chunks;
}

async function readEntries(): Promise<Entry[]> {
  const count = Number((await AsyncStorage.getItem(K_CHUNK_COUNT)) ?? '0') || 0;
  if (!count) {
    lastChunks = [];
    return [];
  }
  const pairs = await AsyncStorage.multiGet(Array.from({ length: count }, (_, i) => chunkKey(i)));
  const out: Entry[] = [];
  const chunks: string[] = [];
  for (const [, value] of pairs) {
    if (!value) continue;
    chunks.push(value);
    for (const raw of JSON.parse(value) as unknown[]) {
      const entry = normalizeEntry(raw, uid);
      if (entry) out.push(entry);
    }
  }
  // Only trust the cache when every chunk was present; otherwise rewrite all.
  // (Notes upgraded from an older shape are written back on the next save.)
  lastChunks = chunks.length === count ? chunks : [];
  return out;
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
    date: Date.now(),
    hasTime: false,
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
    dateMode: e.saidAt == null ? 'none' : 'date',
    date: e.saidAt ?? Date.now(),
    hasTime: e.hasTime,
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
  let saidAt: number | null = null;
  let hasTime = false;
  if (d.dateMode === 'now') {
    saidAt = now;
    hasTime = true;
  } else if (d.dateMode === 'date') {
    saidAt = d.hasTime ? d.date : startOfDay(d.date);
    hasTime = d.hasTime;
  }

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
  return { type: d.type, ownerId, lines, context, punchlineId, related, saidAt, hasTime, explicit: d.explicit, starred: d.starred };
}

export function draftToEntry(d: EntryDraft, source: Entry['source'] = 'manual'): Entry {
  const now = Date.now();
  return { id: uid(), createdAt: now, source, ...draftFields(d, now) };
}

async function hashPin(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

/** Newest first; notes with no date go last, newest-added first. */
export function byNewest(a: Entry, b: Entry): number {
  if (a.saidAt == null && b.saidAt == null) return b.createdAt - a.createdAt;
  if (a.saidAt == null) return 1;
  if (b.saidAt == null) return -1;
  return b.saidAt - a.saidAt || b.createdAt - a.createdAt;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

interface StoreValue {
  loaded: boolean;
  people: Person[];
  peopleById: Record<string, Person>;
  /** Every entry, including locked ones. Prefer `entries` in UI. */
  allEntries: Entry[];
  /** Entries the user may currently see (locked ones removed while locked). */
  entries: Entry[];
  hiddenCount: number;
  settings: Settings;
  hasPasscode: boolean;
  unlocked: boolean;

  addPerson: (name: string) => Person;
  renamePerson: (id: string, name: string) => boolean;
  setPersonColor: (id: string, color: string) => void;
  deletePerson: (id: string) => void;
  mergePeople: (fromId: string, intoId: string) => void;

  addEntry: (draft: EntryDraft) => Entry;
  addEntries: (entries: Entry[], newPeople?: Person[]) => void;
  updateEntry: (id: string, draft: EntryDraft) => void;
  deleteEntry: (id: string) => void;
  toggleStar: (id: string) => void;

  setPasscode: (pin: string) => Promise<void>;
  checkPasscode: (pin: string) => Promise<boolean>;
  removePasscode: () => void;
  unlock: (pin: string) => Promise<boolean>;
  lock: () => void;

  updateSettings: (patch: Partial<Settings>) => void;
  exportBackup: () => string;
  restoreBackup: (json: string) => { people: number; entries: number };
  eraseAll: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const v = useContext(StoreContext);
  if (!v) throw new Error('useStore must be used inside <StoreProvider>');
  return v;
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
      peopleRef.current = next;
      setPeopleState(next);
      enqueue(() => AsyncStorage.setItem(K_PEOPLE, JSON.stringify(next)));
    },
    [enqueue],
  );

  const setEntries = useCallback(
    (next: Entry[]) => {
      entriesRef.current = next;
      setEntriesState(next);
      enqueue(() => writeEntries(entriesRef.current));
    },
    [enqueue],
  );

  const setSettings = useCallback(
    (next: Settings) => {
      settingsRef.current = next;
      setSettingsState(next);
      enqueue(() => AsyncStorage.setItem(K_SETTINGS, JSON.stringify(next)));
    },
    [enqueue],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [p, s, e] = await Promise.all([
          AsyncStorage.getItem(K_PEOPLE),
          AsyncStorage.getItem(K_SETTINGS),
          readEntries(),
        ]);
        if (cancelled) return;
        peopleRef.current = p ? (JSON.parse(p) as Person[]) : [];
        const loadedSettings = { ...DEFAULT_SETTINGS, ...(s ? (JSON.parse(s) as Partial<Settings>) : {}) };
        if (!Array.isArray(loadedSettings.jarHidden)) loadedSettings.jarHidden = [];
        settingsRef.current = loadedSettings;
        entriesRef.current = e;
        setPeopleState(peopleRef.current);
        setSettingsState(settingsRef.current);
        setEntriesState(e);
      } catch (err) {
        console.warn('People Jars: failed to load', err);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

  /** Keeps the jar's hidden list in step when someone is deleted (toId null) or merged. */
  const remapHidden = useCallback(
    (fromId: string, toId: string | null) => {
      const hidden = settingsRef.current.jarHidden;
      if (!hidden.includes(fromId)) return;
      const next = hidden.filter((x) => x !== fromId);
      if (toId && !next.includes(toId)) next.push(toId);
      setSettings({ ...settingsRef.current, jarHidden: next });
    },
    [setSettings],
  );

  const deletePerson = useCallback(
    (id: string) => {
      reassign(id, null);
      remapHidden(id, null);
      setPeople(peopleRef.current.filter((p) => p.id !== id));
    },
    [reassign, remapHidden, setPeople],
  );

  const mergePeople = useCallback(
    (fromId: string, intoId: string) => {
      if (fromId === intoId) return;
      reassign(fromId, intoId);
      remapHidden(fromId, intoId);
      setPeople(peopleRef.current.filter((p) => p.id !== fromId));
    },
    [reassign, remapHidden, setPeople],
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

  const exportBackup = useCallback(() => {
    return JSON.stringify({
      app: 'people-jars',
      version: 2,
      exportedAt: new Date().toISOString(),
      people: peopleRef.current,
      entries: entriesRef.current,
    });
  }, []);

  const restoreBackup = useCallback(
    (json: string) => {
      const data = JSON.parse(json) as { app?: string; people?: Person[]; entries?: unknown[] };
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
      return { people: addedPeople, entries: addedEntries };
    },
    [setEntries, setPeople],
  );

  const eraseAll = useCallback(() => {
    setPeople([]);
    setEntries([]);
    if (settingsRef.current.jarHidden.length) setSettings({ ...settingsRef.current, jarHidden: [] });
  }, [setEntries, setPeople, setSettings]);

  // ---- derived ------------------------------------------------------------

  const hasPasscode = !!settings.passcodeHash;
  const showLocked = !hasPasscode || unlocked;

  const entries = useMemo(
    () => (showLocked ? allEntries : allEntries.filter((e) => !isLockable(e, settings))),
    [allEntries, showLocked, settings],
  );
  const hiddenCount = allEntries.length - entries.length;

  const peopleById = useMemo(() => {
    const map: Record<string, Person> = {};
    for (const p of people) map[p.id] = p;
    return map;
  }, [people]);

  const value: StoreValue = {
    loaded,
    people,
    peopleById,
    allEntries,
    entries,
    hiddenCount,
    settings,
    hasPasscode,
    unlocked,
    addPerson,
    renamePerson,
    setPersonColor,
    deletePerson,
    mergePeople,
    addEntry,
    addEntries,
    updateEntry,
    deleteEntry,
    toggleStar,
    setPasscode,
    checkPasscode,
    removePasscode,
    unlock,
    lock,
    updateSettings,
    exportBackup,
    restoreBackup,
    eraseAll,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
