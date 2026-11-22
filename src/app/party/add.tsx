import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NotePicker } from '@/components/NotePicker';
import { ChoiceSheet, Choice } from '@/components/party/PartyKit';
import { BottomBar } from '@/components/ShareKit';
import { Avatar, Button, EmptyState } from '@/components/ui';
import { notify } from '@/lib/confirm';
import { directPeople } from '@/lib/model';
import { useParty, usePartyView } from '@/lib/party/session';
import type { PersonTarget } from '@/lib/party/types';
import { isAskable } from '@/lib/party/words';
import { peopleInNotes } from '@/lib/share';
import { useData, useMe, useSettings } from '@/lib/store';
import { colors, space } from '@/lib/theme';
import type { Entry } from '@/lib/types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Add notes to the party: tick notes, then say who each person in them is in
 * this game: a player, or someone who isn't here. Matches fill themselves in
 * where they can (you, friends' phones you've shared with, same names).
 */
export default function AddNotesScreen() {
  const { entries, peopleById } = useData();
  const { meId } = useMe();
  const { phoneId, friends, jarHidden } = useSettings();
  const party = useParty();
  const view = usePartyView(phoneId);
  const insets = useSafeAreaInsets();

  const allowExplicit = view?.settings.allowExplicit ?? false;
  const eligible = useCallback(
    (e: Entry) =>
      isAskable(e) && (allowExplicit || !e.explicit) && !directPeople(e).some((id) => jarHidden.includes(id)),
    [allowExplicit, jarHidden],
  );
  const leftOut = useMemo(() => entries.filter((e) => !eligible(e)).length, [entries, eligible]);

  const [selected, setSelected] = useState<Set<string>>(() => {
    const before = party?.lastPicks(phoneId) ?? [];
    return new Set(entries.filter((e) => before.includes(e.id) && eligible(e)).map((e) => e.id));
  });
  const [step, setStep] = useState<'pick' | 'match'>('pick');
  const [overrides, setOverrides] = useState<Record<string, PersonTarget>>({});
  const [choosing, setChoosing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const chosen = useMemo(() => entries.filter((e) => selected.has(e.id) && eligible(e)), [entries, selected, eligible]);
  const localPeople = useMemo(
    () =>
      peopleInNotes(chosen)
        .map((id) => peopleById[id])
        .filter(Boolean)
        .sort((a, b) => (a.id === meId ? -1 : b.id === meId ? 1 : a.name.localeCompare(b.name))),
    [chosen, peopleById, meId],
  );

  if (!party || !view) {
    return (
      <EmptyState icon="sparkles-outline" title="No party right now" body="Host one from the Party tab.">
        <Button label="Party tab" onPress={() => router.replace('/party')} />
      </EmptyState>
    );
  }
  if (view.phase === 'ended') {
    return <EmptyState icon="sparkles-outline" title="The game is over" body="Notes can be added again after Play again." />;
  }

  const players = view.people.filter((p) => p.isPlayer);
  const notHere = view.people.filter((p) => !p.isPlayer);

  /** Best guess for who one of your people is in this game. */
  const suggest = (personId: string, name: string): PersonTarget => {
    if (personId === meId) return { kind: 'player', id: phoneId };
    const friend = friends.find((f) => f.personId === personId && players.some((p) => p.id === f.phoneId));
    if (friend) return { kind: 'player', id: friend.phoneId };
    const sameName = players.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (sameName) return { kind: 'player', id: sameName.id };
    return { kind: 'newNotHere', name };
  };
  const targetFor = (personId: string, name: string) => overrides[personId] ?? suggest(personId, name);
  const describe = (t: PersonTarget, localName: string) => {
    if (t.kind === 'newNotHere') return { label: localName, sub: 'not here', color: colors.faint };
    const o = view.people.find((p) => p.id === t.id);
    return { label: o?.name ?? 'Someone', sub: t.kind === 'player' ? (t.id === phoneId ? 'you' : 'playing') : 'not here', color: o?.color };
  };

  const add = async () => {
    setSaving(true);
    try {
      const mapping: Record<string, PersonTarget> = {};
      const names: Record<string, string> = {};
      for (const p of localPeople) {
        mapping[p.id] = targetFor(p.id, p.name);
        names[p.id] = p.name;
      }
      const res = await party.contribute(phoneId, { notes: chosen, mapping, names });
      if (res.skipped) notify(`Added ${plural(res.added, 'note', 'notes')}`, `${plural(res.skipped, 'note was', 'notes were')} left out.`);
      router.back();
    } catch (e) {
      notify('Couldn’t add the notes', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  // ------------------------------------------------------------------ pick
  if (step === 'pick') {
    return (
      <View style={{ flex: 1 }}>
        <NotePicker
          selected={selected}
          onChange={setSelected}
          filter={eligible}
          explicitAllowed={allowExplicit}
          bottomInset={90}
          notice={
            leftOut
              ? `${plural(leftOut, 'note is', 'notes are')} left out: nobody to guess, people hidden from the jars${allowExplicit ? '' : ', or explicit'}.`
              : undefined
          }
        />
        <BottomBar bottom={insets.bottom}>
          <Text style={styles.barText}>{plural(chosen.length, 'note', 'notes')} ticked</Text>
          <Button label="Next" icon="arrow-forward" disabled={chosen.length === 0} onPress={() => setStep('match')} />
        </BottomBar>
      </View>
    );
  }

  // ------------------------------------------------------------------ match people
  const current = choosing ? localPeople.find((p) => p.id === choosing) : undefined;
  const choices: Choice[] = current
    ? [
        ...players.map((p) => ({ key: `player|${p.id}`, label: p.name, sub: p.id === phoneId ? 'you' : 'playing', color: p.color })),
        ...notHere.map((p) => ({ key: `notHere|${p.id}`, label: p.name, sub: 'not here, already in the game', color: p.color })),
        { key: 'new', label: current.name, sub: 'not here (adds them)', color: current.color },
      ]
    : [];
  const currentTarget = current ? targetFor(current.id, current.name) : undefined;
  const selectedKey = !currentTarget ? undefined : currentTarget.kind === 'newNotHere' ? 'new' : `${currentTarget.kind}|${currentTarget.id}`;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={localPeople}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: space.lg, paddingTop: 2, paddingBottom: 110 + insets.bottom }}
        ListHeaderComponent={
          <View style={{ gap: 4, marginBottom: space.md }}>
            <Text style={styles.title}>Who’s who in this game?</Text>
            <Text style={styles.lead}>
              Everyone guesses from the game’s names. Tap anyone who’s matched wrong. People not at the party stay as you know them.
            </Text>
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        renderItem={({ item }) => {
          const d = describe(targetFor(item.id, item.name), item.name);
          return (
            <Pressable
              onPress={() => setChoosing(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`${item.name} is ${d.label}, ${d.sub}. Change`}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
              <View style={styles.side}>
                <Avatar name={item.name} color={item.color} size={34} />
                <Text style={styles.rowName} numberOfLines={1}>
                  {item.name}
                </Text>
              </View>
              <Ionicons name="arrow-forward" size={16} color={colors.faint} />
              <View style={[styles.side, { justifyContent: 'flex-end' }]}>
                <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {d.label}
                </Text>
                  <Text style={styles.rowSub}>{d.sub}</Text>
                </View>
                {d.color ? <Avatar name={d.label} color={d.color} size={34} /> : null}
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.faint} />
            </Pressable>
          );
        }}
      />
      <BottomBar bottom={insets.bottom}>
        <Button label="Back" variant="ghost" onPress={() => setStep('pick')} />
        <Button
          label={saving ? 'Adding…' : `Add ${plural(chosen.length, 'note', 'notes')}`}
          icon="checkmark"
          disabled={saving}
          onPress={add}
          style={{ flex: 1 }}
        />
      </BottomBar>
      <ChoiceSheet
        visible={!!current}
        title={current ? `Who is ${current.name} in this game?` : ''}
        choices={choices}
        selected={selectedKey}
        onClose={() => setChoosing(null)}
        onPick={(key) => {
          if (current) {
            const [kind, id] = key.split('|');
            const t: PersonTarget =
              key === 'new' ? { kind: 'newNotHere', name: current.name } : kind === 'player' ? { kind: 'player', id } : { kind: 'notHere', id };
            setOverrides({ ...overrides, [current.id]: t });
          }
          setChoosing(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  barText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  title: { fontSize: 19, fontWeight: '800', color: colors.ink },
  lead: { fontSize: 13.5, color: colors.sub, lineHeight: 19 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: space.md,
  },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rowName: { fontSize: 15, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  rowSub: { fontSize: 12, color: colors.sub },
});
