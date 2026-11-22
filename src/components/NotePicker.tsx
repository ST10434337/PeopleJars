import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useListName, useNoteResolve } from '@/lib/me';
import { directPeople } from '@/lib/model';
import { EMPTY_FILTERS, randomSample, search } from '@/lib/query';
import { formatSaid } from '@/lib/said';
import { useData, useLock } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { Entry, EntryType } from '@/lib/types';

import { NoteBody } from './EntryCard';
import { PasscodeModal } from './PasscodeModal';
import { PersonPicker } from './PersonPicker';
import { Chip, Segmented } from './ui';

type TypeFilter = 'all' | EntryType;
const TYPES: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'quote', label: 'Quotes' },
  { value: 'joke', label: 'Jokes' },
  { value: 'fact', label: 'Facts' },
];
const RANDOM_SIZES = [10, 25, 50];

/**
 * Tick notes from your jar: search, then narrow it down under Filters (type,
 * people, leaving people out, favourites, explicit) and tick everything shown or
 * a random handful of it. Only notes you can see right now are offered, so
 * explicit notes need the passcode first; the picker says so and offers Unlock.
 * Used by Share and the Party.
 */
export function NotePicker({
  selected,
  onChange,
  initialPersonIds = [],
  bottomInset = 0,
  filter,
  notice,
  explicitAllowed = true,
}: {
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  initialPersonIds?: string[];
  /** Space to leave under the list for a bar the screen draws on top. */
  bottomInset?: number;
  /** Only offer notes this returns true for. */
  filter?: (e: Entry) => boolean;
  /** A line under the filters, e.g. why some notes are left out. */
  notice?: string;
  /** Whether explicit notes can be picked here; if so, and the jar is locked, offer to unlock. */
  explicitAllowed?: boolean;
}) {
  const { entries: allVisible, peopleById, hiddenCount } = useData();
  const { hasPasscode, unlocked } = useLock();
  const entries = useMemo(() => (filter ? allVisible.filter(filter) : allVisible), [allVisible, filter]);
  const resolve = useNoteResolve();
  const listName = useListName();
  const [text, setText] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [personIds, setPersonIds] = useState<string[]>(initialPersonIds);
  const [leftOutIds, setLeftOutIds] = useState<string[]>([]);
  const [starredOnly, setStarredOnly] = useState(false);
  const [explicitOnly, setExplicitOnly] = useState(false);
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  /** Which list the person picker adds to. Kept after it closes, so its title doesn't change while it slides away. */
  const [pickFor, setPickFor] = useState<'only' | 'leaveOut'>('only');
  const [unlocking, setUnlocking] = useState(false);

  const hasExplicit = useMemo(() => entries.some((e) => e.explicit), [entries]);
  const showLockHint = explicitAllowed && hasPasscode && !unlocked && hiddenCount > 0;

  const shown = useMemo(() => {
    const leftOut = new Set(leftOutIds);
    return search(entries, peopleById, {
      ...EMPTY_FILTERS,
      text,
      personIds,
      types: type === 'all' ? [] : [type],
      starredOnly,
      explicitOnly: explicitOnly && hasExplicit,
    })
      .map((m) => m.entry)
      .filter((e) => !leftOut.size || !directPeople(e).some((id) => leftOut.has(id)));
  }, [entries, peopleById, text, personIds, type, leftOutIds, starredOnly, explicitOnly, hasExplicit]);

  const active =
    (type !== 'all' ? 1 : 0) +
    (personIds.length ? 1 : 0) +
    (leftOutIds.length ? 1 : 0) +
    (starredOnly ? 1 : 0) +
    (explicitOnly && hasExplicit ? 1 : 0);
  const clearFilters = () => {
    setType('all');
    setPersonIds([]);
    setLeftOutIds([]);
    setStarredOnly(false);
    setExplicitOnly(false);
  };
  const nameOf = (id: string) => (peopleById[id] ? listName(peopleById[id]) : 'Unknown');
  /** What the filters are set to, shown while the panel is closed. */
  const summary = [
    type !== 'all' ? TYPES.find((t) => t.value === type)?.label : '',
    personIds.length ? `Only ${personIds.map(nameOf).join(', ')}` : '',
    leftOutIds.length ? `Not ${leftOutIds.map(nameOf).join(', ')}` : '',
    starredOnly ? 'Favourites' : '',
    explicitOnly && hasExplicit ? 'Explicit only' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };
  const selectShown = () => onChange(new Set([...selected, ...shown.map((e) => e.id)]));
  const pickRandom = (n: number) => onChange(new Set(randomSample(shown.map((e) => e.id), n)));
  const allShownSelected = shown.length > 0 && shown.every((e) => selected.has(e.id));

  const personChips = (ids: string[], set: (next: string[]) => void, add: string, which: 'only' | 'leaveOut') => (
    <View style={styles.wrap}>
      {ids.map((id) => (
        <Chip key={id} label={`${nameOf(id)}  ×`} color={peopleById[id]?.color} selected onPress={() => set(ids.filter((x) => x !== id))} />
      ))}
      <Chip
        label={add}
        icon="person-add-outline"
        onPress={() => {
          setPickFor(which);
          setPicking(true);
        }}
      />
    </View>
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.sub} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Search your notes"
            placeholderTextColor={colors.faint}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Search your notes"
          />
        </View>
        <Pressable
          style={[styles.filterBtn, (open || active > 0) && { backgroundColor: colors.accent, borderColor: colors.accent }]}
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`Filters${active ? `, ${active} on` : ''}`}>
          <Ionicons name="options" size={20} color={open || active > 0 ? '#FFFFFF' : colors.ink} />
          {active > 0 ? <Text style={styles.filterCount}>{active}</Text> : null}
        </Pressable>
      </View>

      {open ? (
        <View style={styles.panel}>
          <Text style={styles.label}>TYPE</Text>
          <Segmented options={TYPES} value={type} onChange={setType} />
          <Text style={styles.label}>ONLY FROM</Text>
          {personChips(personIds, setPersonIds, personIds.length ? 'Another person' : 'Pick people', 'only')}
          <Text style={styles.label}>LEAVE OUT</Text>
          {personChips(leftOutIds, setLeftOutIds, leftOutIds.length ? 'Someone else' : 'Pick people', 'leaveOut')}
          <Text style={styles.label}>SHOW</Text>
          <View style={styles.wrap}>
            <Chip label="Favourites" icon="star-outline" selected={starredOnly} color={colors.star} onPress={() => setStarredOnly((v) => !v)} />
            {hasExplicit ? (
              <Chip
                label="Explicit only"
                icon="skull-outline"
                selected={explicitOnly}
                color={colors.explicit}
                onPress={() => setExplicitOnly((v) => !v)}
              />
            ) : null}
          </View>
          <Text style={styles.label}>PICK AT RANDOM FROM WHAT’S SHOWN</Text>
          <View style={styles.wrap}>
            {RANDOM_SIZES.map((n) => (
              <Chip key={n} label={`Random ${n}`} icon="shuffle-outline" onPress={n < shown.length ? () => pickRandom(n) : undefined} />
            ))}
          </View>
          {active > 0 ? <Chip label="Clear filters" icon="close-outline" onPress={clearFilters} style={{ alignSelf: 'flex-start' }} /> : null}
        </View>
      ) : summary ? (
        <View style={[styles.wrap, { alignItems: 'center' }]}>
          <Text style={[styles.count, { flexShrink: 1 }]}>Filtered: {summary}</Text>
          <Chip label="Clear" icon="close-outline" onPress={clearFilters} />
        </View>
      ) : null}

      {showLockHint ? (
        <View style={styles.lockRow}>
          <Ionicons name="lock-closed-outline" size={16} color={colors.explicit} />
          <Text style={[styles.count, { flex: 1 }]}>
            {hiddenCount === 1 ? '1 locked note isn’t shown.' : `${hiddenCount} locked notes aren’t shown.`} Unlock to add explicit
            notes.
          </Text>
          <Chip label="Unlock" icon="lock-open-outline" onPress={() => setUnlocking(true)} />
        </View>
      ) : null}

      <View style={styles.wrap}>
        <Chip
          label={allShownSelected ? 'All shown are ticked' : `Tick all ${shown.length}`}
          icon="checkmark-done-outline"
          onPress={shown.length && !allShownSelected ? selectShown : undefined}
        />
        {selected.size ? <Chip label="Untick all" icon="close-outline" onPress={() => onChange(new Set())} /> : null}
      </View>
      {notice ? <Text style={styles.count}>{notice}</Text> : null}
      <Text style={styles.count}>
        {shown.length === 1 ? '1 note shown' : `${shown.length} notes shown`} · {selected.size} ticked
      </Text>
    </View>
  );

  return (
    <>
      <FlatList
        data={shown}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        contentContainerStyle={[styles.list, { paddingBottom: bottomInset + space.lg }]}
        ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListEmptyComponent={
          <Text style={styles.empty}>{entries.length ? 'Nothing matches. Try fewer filters.' : 'Your jar is empty.'}</Text>
        }
        renderItem={({ item }) => {
          const on = selected.has(item.id);
          return (
            <Pressable
              onPress={() => toggle(item.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { opacity: 0.75 }]}>
              <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.accent : colors.faint} />
              <View style={{ flex: 1, gap: 4 }}>
                <NoteBody note={item} resolve={resolve} revealed={false} />
                <Text style={styles.when}>
                  {formatSaid(item.said)}
                  {item.explicit ? '  ·  [E]' : ''}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
      <PersonPicker
        visible={picking}
        title={pickFor === 'leaveOut' ? 'Leave out notes from…' : 'Only notes from…'}
        allowCreate={false}
        onClose={() => setPicking(false)}
        onPick={(p) => {
          if (pickFor === 'leaveOut') {
            if (!leftOutIds.includes(p.id)) setLeftOutIds([...leftOutIds, p.id]);
          } else if (!personIds.includes(p.id)) setPersonIds([...personIds, p.id]);
          setPicking(false);
        }}
      />
      <PasscodeModal visible={unlocking} mode="unlock" onClose={() => setUnlocking(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg },
  header: { gap: space.md, paddingTop: 2, paddingBottom: space.md },
  searchRow: { flexDirection: 'row', gap: space.sm },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: 11 },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minWidth: 46,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  filterCount: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  panel: {
    gap: space.sm,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  label: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8, color: colors.sub, marginTop: 4 },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  count: { fontSize: 13, color: colors.sub },
  row: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  rowOn: { borderColor: colors.accent, backgroundColor: '#FFF9F4' },
  when: { fontSize: 12.5, color: colors.sub },
  empty: { color: colors.sub, textAlign: 'center', paddingVertical: 32, fontSize: 14 },
});
