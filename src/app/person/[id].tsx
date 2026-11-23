import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BarChart } from '@/components/charts';
import { EntryCard } from '@/components/EntryCard';
import { PersonPicker } from '@/components/PersonPicker';
import { Avatar, Button, Card, Chip, EmptyState, MeTag, SectionTitle } from '@/components/ui';
import { confirm, notify } from '@/lib/confirm';
import { WEEK_ORDER, WEEKDAYS, WEEKDAYS_LONG } from '@/lib/dates';
import { involvement } from '@/lib/model';
import { goBack } from '@/lib/nav';
import { getTransport } from '@/lib/nearby';
import { countByWeekday } from '@/lib/query';
import { saidPhrase, saidWeekday } from '@/lib/said';
import { byNewest, useActions, useData, useMe } from '@/lib/store';
import { colors, personColors, radius, space } from '@/lib/theme';
import { Entry } from '@/lib/types';

type Show = 'all' | 'quote' | 'joke' | 'fact' | 'related';

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { peopleById, entries } = useData();
  const { meId } = useMe();
  const { renamePerson, setPersonColor, deletePerson, mergePeople } = useActions();
  const person = id ? peopleById[id] : undefined;
  // Your own profile always says Me, whatever "Show me as Me" is set to.
  const isMe = !!person && person.id === meId;

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [merging, setMerging] = useState(false);
  const [show, setShow] = useState<Show>('all');
  /** Weekday (0 = Sunday) picked on the chart, or null for every day. */
  const [day, setDay] = useState<number | null>(null);

  /** Every visible note this person is in, with how they are in it. */
  const mine = useMemo(() => {
    if (!id) return [] as { entry: Entry; how: 'direct' | 'related' }[];
    return entries
      .map((entry) => ({ entry, how: involvement(entry, id) }))
      .filter((x): x is { entry: Entry; how: 'direct' | 'related' } => x.how !== null)
      .sort((a, b) => byNewest(a.entry, b.entry));
  }, [entries, id]);

  const direct = mine.filter((m) => m.how === 'direct').map((m) => m.entry);
  const quoteLines = direct.reduce((n, e) => n + (e.type === 'quote' ? e.lines.filter((l) => l.personId === id).length : 0), 0);
  const jokes = direct.filter((e) => e.type === 'joke').length;
  const facts = direct.filter((e) => e.type === 'fact').length;
  const related = mine.length - direct.length;

  // Things they said or told (not facts about them, not related notes).
  const saidByThem = useMemo(
    () =>
      direct
        .filter((e) => e.type !== 'fact')
        .map((e) => (e.type === 'quote' ? { ...e, lines: e.lines.filter((l) => l.personId === id) } : e)),
    [direct, id],
  );
  const weekdays = useMemo(() => countByWeekday(saidByThem), [saidByThem]);
  const topDay = weekdays.indexOf(Math.max(...weekdays));
  // Newest first, so the oldest is at the end.
  const dated = saidByThem.filter((e) => e.said != null);
  const first = dated.length ? dated[dated.length - 1].said : null;
  const last = dated.length ? dated[0].said : null;

  const shown = useMemo(() => {
    let list: Entry[];
    if (show === 'all') list = mine.map((m) => m.entry);
    else if (show === 'related') list = mine.filter((m) => m.how === 'related').map((m) => m.entry);
    else list = mine.filter((m) => m.how === 'direct' && m.entry.type === show).map((m) => m.entry);
    if (day != null) list = list.filter((e) => e.said != null && saidWeekday(e.said) === day);
    return list;
  }, [mine, show, day]);
  /** This person's notes in order, so the note viewer can move through them. */
  const deck = useMemo(() => shown.map((e) => e.id), [shown]);

  if (!person) {
    return <EmptyState icon="person-outline" title="That person is not here" body="They may have been deleted or merged." />;
  }

  const saveName = () => {
    if (name.trim() === person.name) {
      setEditing(false);
      return;
    }
    if (renamePerson(person.id, name)) setEditing(false);
    else notify('Could not rename', 'That name is empty or already used by someone else. Use Merge to combine two people.');
  };

  const filters: { value: Show; label: string; n: number }[] = [
    { value: 'all', label: 'All', n: mine.length },
    { value: 'quote', label: 'Quotes', n: direct.filter((e) => e.type === 'quote').length },
    { value: 'joke', label: 'Jokes', n: jokes },
    { value: 'fact', label: 'Facts', n: facts },
    { value: 'related', label: 'Related', n: related },
  ];

  const header = (
    <View style={{ gap: space.md, marginBottom: space.md }}>
      <View style={styles.hero}>
        <Avatar name={person.name} color={person.color} size={72} />
        {editing ? (
          <View style={styles.renameRow}>
            <TextInput
              value={name}
              onChangeText={setName}
              style={styles.renameInput}
              autoFocus
              autoCapitalize="words"
              autoCorrect={false}
              onSubmitEditing={saveName}
              returnKeyType="done"
              accessibilityLabel="Name"
            />
            <Button label="Save" small onPress={saveName} />
          </View>
        ) : (
          <Pressable
            style={styles.nameRow}
            onPress={() => {
              setName(person.name);
              setEditing(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${person.name}${isMe ? ', you' : ''}. Rename`}>
            <Text style={styles.name}>{person.name}</Text>
            <Ionicons name="pencil" size={16} color={colors.sub} />
          </Pressable>
        )}
        {isMe && !editing ? <MeTag /> : null}
        {editing ? (
          <View style={styles.swatches}>
            {personColors.map((c) => (
              <Pressable
                key={c}
                onPress={() => setPersonColor(person.id, c)}
                accessibilityRole="button"
                accessibilityLabel={`Use colour ${c}`}
                accessibilityState={{ selected: person.color === c }}
                style={[styles.swatch, { backgroundColor: c }, person.color === c && styles.swatchOn]}
              />
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.tiles}>
        <Tile value={quoteLines} label="quotes" />
        <Tile value={jokes} label="jokes" />
        <Tile value={facts} label="facts" />
        <Tile value={related} label="related" />
      </View>

      {dated.length > 0 ? (
        <Card>
          <SectionTitle>When {person.name} gets quoted</SectionTitle>
          <BarChart
            height={80}
            color={person.color}
            data={WEEK_ORDER.map((d) => ({
              label: WEEKDAYS[d],
              value: weekdays[d],
              a11y: `${WEEKDAYS_LONG[d]}: ${weekdays[d]}. ${day === d ? 'Showing only these. Tap to show every day' : 'Tap to show only these'}`,
            }))}
            selectedIndex={day == null ? undefined : WEEK_ORDER.indexOf(day)}
            onPressBar={(i) => {
              const d = WEEK_ORDER[i];
              setDay((cur) => (cur === d ? null : d));
            }}
          />
          <Text style={styles.caption}>
            Mostly on {WEEKDAYS_LONG[topDay]}s.{' '}
            {first != null && last != null
              ? first === last
                ? `Quoted ${saidPhrase(first)}.`
                : `First quoted ${saidPhrase(first)}, most recently ${saidPhrase(last)}.`
              : ''}
          </Text>
          <Text style={styles.tapHint}>Tap a day to see only what was said then.</Text>
        </Card>
      ) : null}

      <View style={styles.actions}>
        {getTransport() && direct.length ? (
          <Button
            label="Send their notes"
            icon="paper-plane-outline"
            variant="ghost"
            small
            onPress={() => router.push({ pathname: '/share/send', params: { person: person.id } })}
          />
        ) : null}
        <Button label="Merge into…" icon="git-merge-outline" variant="ghost" small onPress={() => setMerging(true)} />
        <Button
          label="Delete"
          icon="trash-outline"
          variant="ghost"
          small
          onPress={() =>
            confirm(
              `Delete ${person.name}?`,
              direct.length
                ? `Their ${direct.length} ${direct.length === 1 ? 'note stays' : 'notes stay'} in the jar, marked as Unknown.`
                : 'Nothing in the jar is theirs.',
              'Delete',
              () => {
                deletePerson(person.id);
                goBack();
              },
            )
          }
        />
      </View>

      {mine.length > 0 ? (
        <View style={styles.wrap}>
          {filters
            .filter((f) => f.value === 'all' || f.n > 0)
            .map((f) => (
              <Chip key={f.value} label={`${f.label} (${f.n})`} selected={show === f.value} onPress={() => setShow(f.value)} />
            ))}
        </View>
      ) : null}

      {day != null ? (
        <View style={styles.dayBar}>
          <Text style={styles.dayText}>
            {WEEKDAYS_LONG[day]}s only · {shown.length} {shown.length === 1 ? 'note' : 'notes'}
          </Text>
          <Chip label="Every day  ×" selected color={person.color} onPress={() => setDay(null)} />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: isMe ? 'Me' : person.name }} />
      <FlatList
        data={shown}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        renderItem={({ item }) => <EntryCard entry={item} deck={deck} />}
        ListEmptyComponent={
          <EmptyState
            icon="chatbubble-ellipses-outline"
            title={mine.length ? (day != null ? `Nothing on a ${WEEKDAYS_LONG[day]}` : 'None of that kind') : 'Nothing yet'}
            body={mine.length ? undefined : `Nothing about ${person.name} is in the jar yet.`}
          />
        }
      />
      <PersonPicker
        visible={merging}
        title={`Merge ${person.name} into…`}
        allowCreate={false}
        excludeId={person.id}
        onClose={() => setMerging(false)}
        onPick={(target) => {
          setMerging(false);
          confirm(
            `Merge into ${target.name}?`,
            `Everything about ${person.name} moves to ${target.name}, and ${person.name} is removed. This cannot be undone.`,
            'Merge',
            () => {
              mergePeople(person.id, target.id);
              router.replace(`/person/${target.id}`);
            },
          );
        }}
      />
    </View>
  );
}

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.tile} accessibilityLabel={`${value} ${label}`}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, paddingTop: space.sm, paddingBottom: 40 },
  hero: { alignItems: 'center', gap: space.md },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 26, fontWeight: '800', color: colors.ink },
  renameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'stretch' },
  renameInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  swatch: { width: 30, height: 30, borderRadius: 15 },
  swatchOn: { borderWidth: 3, borderColor: colors.ink },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  tileValue: { fontSize: 22, fontWeight: '800', color: colors.ink },
  tileLabel: { fontSize: 12, color: colors.sub, fontWeight: '600', marginTop: 2 },
  caption: { fontSize: 12.5, color: colors.sub, marginTop: space.md, lineHeight: 18 },
  tapHint: { fontSize: 12, color: colors.faint, marginTop: 4 },
  dayBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dayText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
