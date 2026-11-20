import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { pinMe } from '@/lib/me';
import { useActions, useData, useMe } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { Person } from '@/lib/types';

import { Avatar, MeTag } from './ui';

/**
 * Bottom-sheet style picker: search existing people or create a new one.
 * `extraPeople` lets the import preview offer people that do not exist yet.
 */
export function PersonPicker({
  visible,
  onClose,
  onPick,
  selectedId,
  extraPeople,
  excludeId,
  title = 'Who said it?',
  allowCreate = true,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (person: Person) => void;
  selectedId?: string | null;
  extraPeople?: Person[];
  excludeId?: string;
  title?: string;
  allowCreate?: boolean;
}) {
  const { people, allEntries } = useData();
  const { meId, showMeAsMe } = useMe();
  const { addPerson } = useActions();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of allEntries) {
      const ids = e.type === 'quote' ? e.lines.map((l) => l.personId) : [e.ownerId];
      for (const id of ids) if (id) c[id] = (c[id] ?? 0) + 1;
    }
    return c;
  }, [allEntries]);

  const q = query.trim().toLowerCase();
  const list = useMemo(() => {
    const all = [...(extraPeople ?? []), ...people].filter((p) => p.id !== excludeId);
    const sorted = all
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .sort((a, b) => (counts[b.id] ?? 0) - (counts[a.id] ?? 0) || a.name.localeCompare(b.name));
    return pinMe(sorted, meId);
  }, [people, extraPeople, excludeId, q, counts, meId]);

  const exact = list.some((p) => p.name.toLowerCase() === q);
  const canCreate = allowCreate && q.length > 0 && !exact;

  const create = () => {
    const person = addPerson(query);
    onPick(person);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close person picker" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.sub} />
            </Pressable>
          </View>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={allowCreate ? 'Search or type a new name' : 'Search people'}
            placeholderTextColor={colors.faint}
            style={styles.input}
            autoFocus
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => {
              if (canCreate) create();
              else if (list.length === 1) onPick(list[0]);
            }}
          />
          {canCreate ? (
            <Pressable style={styles.createRow} onPress={create} accessibilityRole="button">
              <View style={styles.createIcon}>
                <Ionicons name="person-add" size={18} color={colors.accent} />
              </View>
              <Text style={styles.createText} numberOfLines={1}>
                Create “{query.trim()}”
              </Text>
            </Pressable>
          ) : null}
          <FlatList
            data={list}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {q ? 'No one by that name yet.' : 'No people yet. Type a name to add the first one.'}
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.bg }]}
                onPress={() => onPick(item)}
                accessibilityRole="button">
                <Avatar name={item.name} color={item.color} size={34} />
                <View style={styles.rowNameWrap}>
                  <Text style={[styles.rowName, { flexShrink: 1 }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {showMeAsMe && item.id === meId ? <MeTag /> : null}
                </View>
                <Text style={styles.rowCount}>
                  {item.id.startsWith('new:') ? 'new' : (counts[item.id] ?? 0) || ''}
                </Text>
                {item.id === selectedId ? <Ionicons name="checkmark" size={20} color={colors.accent} /> : null}
              </Pressable>
            )}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(43,34,51,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: space.lg,
    paddingHorizontal: space.lg,
    maxHeight: '80%',
    minHeight: 340,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.bg,
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  createIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createText: { fontSize: 16, fontWeight: '700', color: colors.accent, flex: 1 },
  list: { marginTop: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderRadius: radius.sm },
  rowNameWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowName: { fontSize: 16, color: colors.ink, fontWeight: '600' },
  rowCount: { fontSize: 13, color: colors.faint },
  emptyText: { color: colors.sub, textAlign: 'center', paddingVertical: 24, fontSize: 14 },
});
