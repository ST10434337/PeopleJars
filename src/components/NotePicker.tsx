import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { formatWhen } from '@/lib/dates';
import { useListName, useNoteResolve } from '@/lib/me';
import { EMPTY_FILTERS, randomSample, search } from '@/lib/query';
import { useData } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { Entry, EntryType } from '@/lib/types';

import { NoteBody } from './EntryCard';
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
 * Tick notes from your jar: search, filter by person and type, select everything
 * shown or a random handful of it. Only notes you can see right now are offered,
 * so explicit notes need the passcode first. Used by Share (and later the Party).
 */
export function NotePicker({
  selected,
  onChange,
  initialPersonIds = [],
  bottomInset = 0,
  filter,
  notice,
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
}) {
  const { entries: allVisible, peopleById } = useData();
  const entries = useMemo(() => (filter ? allVisible.filter(filter) : allVisible), [allVisible, filter]);
  const resolve = useNoteResolve();
  const listName = useListName();
  const [text, setText] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [personIds, setPersonIds] = useState<string[]>(initialPersonIds);
  const [picking, setPicking] = useState(false);

  const shown = useMemo(
    () =>
      search(entries, peopleById, { ...EMPTY_FILTERS, text, personIds, types: type === 'all' ? [] : [type] }).map(
        (m) => m.entry,
      ),
    [entries, peopleById, text, personIds, type],
  );

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };
  const selectShown = () => onChange(new Set([...selected, ...shown.map((e) => e.id)]));
  const pickRandom = (n: number) => onChange(new Set(randomSample(shown.map((e) => e.id), n)));
  const allShownSelected = shown.length > 0 && shown.every((e) => selected.has(e.id));

  const header = (
    <View style={styles.header}>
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
      <Segmented options={TYPES} value={type} onChange={setType} />
      <View style={styles.wrap}>
        {personIds.map((id) => (
          <Chip
            key={id}
            label={`${peopleById[id] ? listName(peopleById[id]) : 'Unknown'}  ×`}
            color={peopleById[id]?.color}
            selected
            onPress={() => setPersonIds(personIds.filter((x) => x !== id))}
          />
        ))}
        <Chip label={personIds.length ? 'Another person' : 'Only from…'} icon="person-add-outline" onPress={() => setPicking(true)} />
      </View>
      <View style={styles.wrap}>
        <Chip
          label={allShownSelected ? 'All shown are ticked' : `Tick all ${shown.length}`}
          icon="checkmark-done-outline"
          onPress={shown.length && !allShownSelected ? selectShown : undefined}
        />
        {RANDOM_SIZES.filter((n) => n < shown.length).map((n) => (
          <Chip key={n} label={`Random ${n}`} icon="shuffle-outline" onPress={() => pickRandom(n)} />
        ))}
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
                  {formatWhen(item.saidAt, item.hasTime)}
                  {item.explicit ? '  ·  [E]' : ''}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
      <PersonPicker
        visible={picking}
        title="Only notes from…"
        allowCreate={false}
        onClose={() => setPicking(false)}
        onPick={(p) => {
          setPicking(false);
          if (!personIds.includes(p.id)) setPersonIds([...personIds, p.id]);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg },
  header: { gap: space.md, paddingTop: 2, paddingBottom: space.md },
  searchBox: {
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
