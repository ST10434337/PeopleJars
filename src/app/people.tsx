import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Avatar, Button, EmptyState, MeTag } from '@/components/ui';
import { notify } from '@/lib/confirm';
import { pinMe } from '@/lib/me';
import { compareSaid, formatSaid } from '@/lib/said';
import { useActions, useData, useMe } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';

type Sort = 'most' | 'name' | 'recent';

export default function PeopleScreen() {
  const { people, entries } = useData();
  const { meId, showMeAsMe } = useMe();
  const { addPerson } = useActions();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('most');

  const stats = useMemo(() => {
    const map: Record<string, { count: number; last: string | null }> = {};
    for (const e of entries) {
      // A quote line, a joke they told or a fact about them each count once.
      const ids = e.type === 'quote' ? e.lines.map((l) => l.personId) : [e.ownerId];
      for (const id of ids) {
        if (!id) continue;
        const s = (map[id] ??= { count: 0, last: null });
        s.count++;
        if (e.said != null && (s.last == null || compareSaid(e.said, s.last) > 0)) s.last = e.said;
      }
    }
    return map;
  }, [entries]);

  const q = query.trim().toLowerCase();
  const list = useMemo(() => {
    const rows = people.filter((p) => !q || p.name.toLowerCase().includes(q));
    rows.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name);
      if (sort === 'recent') return compareSaid(stats[b.id]?.last ?? '', stats[a.id]?.last ?? '') || a.name.localeCompare(b.name);
      return (stats[b.id]?.count ?? 0) - (stats[a.id]?.count ?? 0) || a.name.localeCompare(b.name);
    });
    return pinMe(rows, meId);
  }, [people, q, sort, stats, meId]);

  const exact = people.some((p) => p.name.toLowerCase() === q);
  const nextSort: Record<Sort, Sort> = { most: 'name', name: 'recent', recent: 'most' };
  const sortLabel: Record<Sort, string> = { most: 'Most quotes', name: 'A to Z', recent: 'Most recent' };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.top}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.sub} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Find or add a person"
            placeholderTextColor={colors.faint}
            style={styles.searchInput}
            autoCapitalize="words"
            autoCorrect={false}
            accessibilityLabel="Find or add a person"
          />
        </View>
        {q && !exact ? (
          <Button
            label="Add"
            icon="person-add"
            small
            onPress={() => {
              const p = addPerson(query);
              setQuery('');
              notify(`${p.name} added`);
            }}
          />
        ) : null}
      </View>

      <FlatList
        data={list}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          people.length > 1 ? (
            <Pressable
              style={styles.sort}
              onPress={() => setSort(nextSort[sort])}
              accessibilityRole="button"
              accessibilityLabel={`Sorted by ${sortLabel[sort]}. Tap to change`}>
              <Ionicons name="swap-vertical" size={16} color={colors.accent} />
              <Text style={styles.sortText}>{sortLabel[sort]}</Text>
            </Pressable>
          ) : undefined
        }
        ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListEmptyComponent={
          people.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title="No people yet"
              body="People are created as you log quotes. You can also type a name above to add one."
            />
          ) : (
            <EmptyState icon="people-outline" title="No one by that name" body="Tap Add to create them." />
          )
        }
        renderItem={({ item }) => {
          const s = stats[item.id];
          const tagMe = showMeAsMe && item.id === meId;
          return (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}
              onPress={() => router.push(`/person/${item.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}${tagMe ? ', you' : ''}, ${s?.count ?? 0} notes`}>
              <Avatar name={item.name} color={item.color} size={44} />
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { flexShrink: 1 }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {tagMe ? <MeTag /> : null}
                </View>
                <Text style={styles.meta} numberOfLines={1}>
                  {s?.last != null ? `Last noted ${formatSaid(s.last, false)}` : s?.count ? 'Nothing dated yet' : 'Nothing in the jar yet'}
                </Text>
              </View>
              <Text style={styles.count}>{s?.count ?? 0}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md, paddingTop: 2 },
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
  list: { paddingHorizontal: space.lg, paddingBottom: 40 },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: space.md, alignSelf: 'flex-start' },
  sortText: { fontSize: 14, fontWeight: '700', color: colors.accent },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 16, fontWeight: '800', color: colors.ink },
  meta: { fontSize: 13, color: colors.sub, marginTop: 2 },
  count: { fontSize: 18, fontWeight: '800', color: colors.ink },
});
