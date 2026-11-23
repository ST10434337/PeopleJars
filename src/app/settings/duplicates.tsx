import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NoteBody } from '@/components/EntryCard';
import { PasscodeModal } from '@/components/PasscodeModal';
import { BottomBar } from '@/components/ShareKit';
import { Button, Chip, EmptyState } from '@/components/ui';
import { confirm, notify } from '@/lib/confirm';
import { DuplicateGroup, DuplicateMode, DuplicatePlan, findDuplicates } from '@/lib/duplicates';
import { useNoteResolve } from '@/lib/me';
import { goBack } from '@/lib/nav';
import { formatSaid } from '@/lib/said';
import { useActions, useData, useLock, useSettings } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { Entry } from '@/lib/types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Ticked by default: every copy but the one to keep, unless different people said them. */
function defaultTicks(groups: DuplicateGroup[]): Set<string> {
  const ticks = new Set<string>();
  for (const g of groups) if (!g.differentPeople) g.notes.slice(1).forEach((e) => ticks.add(e.id));
  return ticks;
}

/**
 * Settings → Find duplicates: notes that look the same, grouped, with the copies
 * to delete ticked. The note kept in each group picks up anything only the
 * deleted ones had. "Not duplicates" hides a group from later checks.
 */
export default function DuplicatesScreen() {
  const { entries, hiddenCount } = useData();
  const { hasPasscode, unlocked } = useLock();
  const settings = useSettings();
  const { removeDuplicates, updateSettings } = useActions();
  const resolve = useNoteResolve();
  const insets = useSafeAreaInsets();

  const [mode, setMode] = useState<DuplicateMode>('same');
  /** Groups found by "Nearly the same", which takes a moment, so it's worked out on request. null = checking. */
  const [near, setNear] = useState<DuplicateGroup[] | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const same = useMemo(() => findDuplicates(entries, 'same'), [entries]);
  const found = mode === 'same' ? same : near;
  const groups = useMemo(
    () => (found ?? []).filter((g) => !settings.dupIgnored.includes(g.key)),
    [found, settings.dupIgnored],
  );
  const ignoredCount = (found ?? []).length - groups.length;

  // Ticks start as the suggestion for whatever is showing, and follow the person's taps after that.
  const shownKey = groups.map((g) => g.key).join(',');
  const [ticks, setTicks] = useState<{ for: string; ids: Set<string> }>({ for: '', ids: new Set() });
  const ticked = ticks.for === shownKey ? ticks.ids : defaultTicks(groups);
  const setTicked = (ids: Set<string>) => setTicks({ for: shownKey, ids });

  const checkNear = (list: Entry[]) => {
    setNear(null);
    // Let "Checking…" show before the work starts.
    setTimeout(() => setNear(findDuplicates(list, 'near')), 30);
  };
  const pickMode = (m: DuplicateMode) => {
    setMode(m);
    if (m === 'near') checkNear(entries);
  };

  const toggle = (id: string) => {
    const next = new Set(ticked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTicked(next);
  };

  const notDuplicates = (g: DuplicateGroup) => updateSettings({ dupIgnored: [...settings.dupIgnored, g.key] });

  const count = groups.reduce((n, g) => n + g.notes.filter((e) => ticked.has(e.id)).length, 0);
  const wholeGroups = groups.filter((g) => g.notes.every((e) => ticked.has(e.id))).length;

  const remove = () => {
    const plans: DuplicatePlan[] = groups
      .map((g) => {
        const keep = g.notes.find((e) => !ticked.has(e.id));
        return { keep: keep?.id ?? null, remove: g.notes.filter((e) => ticked.has(e.id)).map((e) => e.id) };
      })
      .filter((p) => p.remove.length > 0);
    confirm(
      `Delete ${plural(count, 'note', 'notes')}?`,
      [
        'They can’t be brought back.',
        'A star, context, related people or a more exact date that only a deleted copy had move to the note you keep.',
        wholeGroups ? `${plural(wholeGroups, 'group has', 'groups have')} every copy ticked, so nothing of ${wholeGroups === 1 ? 'it' : 'them'} is kept.` : '',
      ]
        .filter(Boolean)
        .join(' '),
      'Delete',
      () => {
        const deleted = removeDuplicates(plans);
        notify(`${plural(deleted, 'note', 'notes')} deleted`);
        if (mode === 'near') {
          const gone = new Set(plans.flatMap((p) => p.remove));
          checkNear(entries.filter((e) => !gone.has(e.id)));
        }
      },
    );
  };

  const header = (
    <View style={styles.header}>
      <Text style={styles.lead}>
        Notes that look the same. Ticked ones get deleted; the one marked Keep stays, and picks up anything only the others had.
      </Text>
      <View style={styles.wrap}>
        <Chip label="Same words" selected={mode === 'same'} onPress={() => pickMode('same')} />
        <Chip label="Nearly the same" selected={mode === 'near'} onPress={() => pickMode('near')} />
      </View>
      {hasPasscode && !unlocked && hiddenCount > 0 ? (
        <View style={styles.lockRow}>
          <Ionicons name="lock-closed-outline" size={16} color={colors.explicit} />
          <Text style={[styles.small, { flex: 1 }]}>{plural(hiddenCount, 'locked note isn’t', 'locked notes aren’t')} checked.</Text>
          <Chip label="Unlock" icon="lock-open-outline" onPress={() => setUnlocking(true)} />
        </View>
      ) : null}
      {found ? (
        <Text style={styles.small}>
          {groups.length
            ? `${plural(groups.length, 'group', 'groups')} · ${plural(groups.reduce((n, g) => n + g.notes.length, 0), 'note', 'notes')} look the same.`
            : ''}
          {ignoredCount ? ` ${plural(ignoredCount, 'group is', 'groups are')} hidden as not duplicates.` : ''}
        </Text>
      ) : null}
      {settings.dupIgnored.length ? (
        <Pressable onPress={() => updateSettings({ dupIgnored: [] })} accessibilityRole="button" hitSlop={6}>
          <Text style={styles.link}>Show groups marked “Not duplicates” again</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={groups}
        keyExtractor={(g) => g.key}
        contentContainerStyle={{ padding: space.lg, paddingTop: 2, paddingBottom: 110 + insets.bottom }}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        ListEmptyComponent={
          found === null ? (
            <View style={styles.checking}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.small}>Checking…</Text>
            </View>
          ) : (
            <EmptyState
              icon="checkmark-done-outline"
              title="No duplicates found"
              body={mode === 'same' ? 'Every note is one of a kind. Try Nearly the same to catch typos.' : 'Every note is one of a kind.'}
            />
          )
        }
        renderItem={({ item: g }) => (
          <View style={styles.group}>
            <View style={styles.groupHead}>
              <Text style={styles.small}>
                <Text style={styles.strong}>{plural(g.notes.length, 'note', 'notes')}</Text> · {mode === 'same' ? 'same words' : 'nearly the same'}
              </Text>
              <Pressable onPress={() => notDuplicates(g)} accessibilityRole="button" hitSlop={6}>
                <Text style={styles.link}>Not duplicates</Text>
              </Pressable>
            </View>
            {g.differentPeople ? (
              <Text style={styles.warn}>Different people are in these. Maybe not a duplicate, so none are ticked.</Text>
            ) : null}
            {g.notes.map((e) => {
              const on = ticked.has(e.id);
              // "Keep" only means something once a copy in the group is ticked for deleting.
              const someTicked = g.notes.some((x) => ticked.has(x.id));
              const keep = !on && someTicked && g.notes.find((x) => !ticked.has(x.id))?.id === e.id;
              return (
                <Pressable
                  key={e.id}
                  onPress={() => toggle(e.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityHint={on ? 'Will be deleted' : 'Will be kept'}
                  style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { opacity: 0.75 }]}>
                  <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.explicit : colors.faint} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <NoteBody note={e} resolve={resolve} />
                    <Text style={styles.meta}>{details(e)}</Text>
                  </View>
                  {keep ? <Text style={styles.keep}>Keep</Text> : null}
                </Pressable>
              );
            })}
          </View>
        )}
      />
      <BottomBar bottom={insets.bottom}>
        <Button label="Cancel" variant="ghost" onPress={goBack} />
        <Button
          label={count ? `Delete ${plural(count, 'note', 'notes')}` : 'Nothing ticked'}
          icon="trash-outline"
          variant="danger"
          disabled={!count}
          onPress={remove}
          style={{ flex: 1 }}
        />
      </BottomBar>
      <PasscodeModal visible={unlocking} mode="unlock" onClose={() => setUnlocking(false)} />
    </View>
  );
}

/** What tells copies apart: when, where it came from, a star, context. */
function details(e: Entry): string {
  return [
    e.said ? formatSaid(e.said) : 'No date',
    e.source === 'shared' ? `from ${e.sharedBy ?? 'a friend'}` : e.source === 'import' ? 'imported' : '',
    e.starred ? '★' : '',
    e.context.trim() ? 'has context' : '',
    e.related.length ? 'related people' : '',
    e.explicit ? '[E]' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

const styles = StyleSheet.create({
  header: { gap: space.md, paddingBottom: space.md },
  lead: { fontSize: 14, color: colors.sub, lineHeight: 20 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  small: { fontSize: 13, color: colors.sub },
  strong: { fontWeight: '800', color: colors.ink },
  link: { fontSize: 13, fontWeight: '700', color: colors.accent },
  checking: { alignItems: 'center', gap: space.sm, paddingVertical: 40 },
  group: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: space.sm,
  },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  warn: { fontSize: 12.5, color: '#7A4F00', backgroundColor: '#FFF1CC', borderRadius: radius.sm, padding: 8 },
  row: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  rowOn: { borderColor: colors.explicit, backgroundColor: colors.explicitSoft },
  meta: { fontSize: 12.5, color: colors.sub },
  keep: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.good,
    backgroundColor: '#E3F4EC',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
  },
});
