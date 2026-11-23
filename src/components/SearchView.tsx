import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { RankBars } from '@/components/charts';
import { DatePickerModal } from '@/components/DatePickerModal';
import { EntryCard } from '@/components/EntryCard';
import { PasscodeModal } from '@/components/PasscodeModal';
import { PersonPicker } from '@/components/PersonPicker';
import { Chip, EmptyState, SectionTitle, Segmented } from '@/components/ui';
import { endOfDay, formatDate, startOfDay, startOfMonth, startOfYear, WEEK_ORDER, WEEKDAYS } from '@/lib/dates';
import { useListName } from '@/lib/me';
import { activeFilterCount, countByPerson, EMPTY_FILTERS, Filters, search } from '@/lib/query';
import { saidEndMs, saidFromMs, saidStartMs } from '@/lib/said';
import { useData } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { EntryType } from '@/lib/types';

type Preset = 'any' | 'month' | 'year' | '30d' | 'custom';

const TYPE_CHIPS: { value: EntryType; label: string }[] = [
  { value: 'quote', label: 'Quotes' },
  { value: 'joke', label: 'Jokes' },
  { value: 'fact', label: 'Facts' },
];

/** The Search half of the Explore tab: free text plus filters, with who said what. */
export function SearchView() {
  const { entries, peopleById, hiddenCount } = useData();
  const listName = useListName();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [preset, setPreset] = useState<Preset>('any');
  const [open, setOpen] = useState(false);
  const [pickingPerson, setPickingPerson] = useState(false);
  const [pickingDate, setPickingDate] = useState<'from' | 'to' | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const patch = (p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p }));

  const matches = useMemo(() => search(entries, peopleById, filters), [entries, peopleById, filters]);
  /** The results in order, so the note viewer can move through them. */
  const deck = useMemo(() => matches.map((m) => m.entry.id), [matches]);
  const counts = useMemo(() => {
    let quotes = 0;
    let jokes = 0;
    let facts = 0;
    for (const m of matches) {
      if (m.entry.type === 'quote') quotes += m.lines.length;
      else if (m.entry.type === 'joke') jokes++;
      else facts++;
    }
    return { quotes, jokes, facts };
  }, [matches]);
  const breakdown = useMemo(() => countByPerson(matches).slice(0, 6), [matches]);
  const active = activeFilterCount(filters);
  const hasExplicit = entries.some((e) => e.explicit);

  const countLine = [
    counts.quotes ? `${counts.quotes} ${counts.quotes === 1 ? 'quote' : 'quotes'}` : '',
    counts.jokes ? `${counts.jokes} ${counts.jokes === 1 ? 'joke' : 'jokes'}` : '',
    counts.facts ? `${counts.facts} ${counts.facts === 1 ? 'fact' : 'facts'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const applyPreset = (p: Preset) => {
    setPreset(p);
    const now = Date.now();
    if (p === 'any') patch({ from: null, to: null });
    else if (p === 'month') patch({ from: startOfMonth(now), to: null });
    else if (p === 'year') patch({ from: startOfYear(now), to: null });
    else if (p === '30d') patch({ from: startOfDay(now - 29 * 86400000), to: null });
    else patch({ from: filters.from ?? startOfMonth(now), to: filters.to ?? endOfDay(now) });
  };

  const togglePerson = (id: string) =>
    patch({
      personIds: filters.personIds.includes(id) ? filters.personIds.filter((x) => x !== id) : [...filters.personIds, id],
    });

  const toggleType = (t: EntryType) =>
    patch({ types: filters.types.includes(t) ? filters.types.filter((x) => x !== t) : [...filters.types, t] });

  const toggleDay = (d: number) =>
    patch({ weekdays: filters.weekdays.includes(d) ? filters.weekdays.filter((x) => x !== d) : [...filters.weekdays, d] });

  const header = (
    <View style={{ gap: space.md, marginBottom: space.md }}>
      {open ? (
        <View style={styles.panel}>
          <SectionTitle>What</SectionTitle>
          <View style={styles.wrap}>
            {TYPE_CHIPS.map((t) => (
              <Chip key={t.value} label={t.label} selected={filters.types.includes(t.value)} onPress={() => toggleType(t.value)} />
            ))}
          </View>

          <SectionTitle style={styles.gap}>Who</SectionTitle>
          <View style={styles.wrap}>
            {filters.personIds.map((id) => (
              <Chip
                key={id}
                label={`${peopleById[id] ? listName(peopleById[id]) : 'Unknown'}  ×`}
                selected
                color={peopleById[id]?.color}
                onPress={() => togglePerson(id)}
              />
            ))}
            <Chip
              label={filters.personIds.length ? 'Add person' : 'Anyone · choose people'}
              icon="person-add-outline"
              onPress={() => setPickingPerson(true)}
            />
          </View>

          <SectionTitle style={styles.gap}>Day of the week</SectionTitle>
          <View style={styles.wrap}>
            {WEEK_ORDER.map((d) => (
              <Chip key={d} label={WEEKDAYS[d]} selected={filters.weekdays.includes(d)} onPress={() => toggleDay(d)} />
            ))}
          </View>

          <SectionTitle style={styles.gap}>When</SectionTitle>
          <View style={styles.wrap}>
            <Chip label="Any time" selected={preset === 'any'} onPress={() => applyPreset('any')} />
            <Chip label="This month" selected={preset === 'month'} onPress={() => applyPreset('month')} />
            <Chip label="Last 30 days" selected={preset === '30d'} onPress={() => applyPreset('30d')} />
            <Chip label="This year" selected={preset === 'year'} onPress={() => applyPreset('year')} />
            <Chip label="Custom" selected={preset === 'custom'} onPress={() => applyPreset('custom')} />
          </View>
          {preset === 'custom' ? (
            <View style={[styles.wrap, { marginTop: space.sm }]}>
              <Chip
                icon="calendar-outline"
                label={`From ${filters.from != null ? formatDate(filters.from) : '…'}`}
                onPress={() => setPickingDate('from')}
              />
              <Chip
                icon="calendar-outline"
                label={`To ${filters.to != null ? formatDate(filters.to) : '…'}`}
                onPress={() => setPickingDate('to')}
              />
            </View>
          ) : null}

          <SectionTitle style={styles.gap}>Wording</SectionTitle>
          <Segmented
            value={filters.kind}
            onChange={(kind) => patch({ kind })}
            options={[
              { value: 'any', label: 'Both' },
              { value: 'direct', label: '“Exact”', color: colors.direct },
              { value: 'paraphrase', label: '‘Paraphrase’', color: colors.paraphrase },
            ]}
          />

          <View style={[styles.wrap, styles.gap]}>
            <Chip
              label="Favourites only"
              icon="star"
              color={colors.star}
              selected={filters.starredOnly}
              onPress={() => patch({ starredOnly: !filters.starredOnly })}
            />
            {hasExplicit ? (
              <Chip
                label="[E] only"
                color={colors.explicit}
                selected={filters.explicitOnly}
                onPress={() => patch({ explicitOnly: !filters.explicitOnly })}
              />
            ) : null}
            {active > 0 ? (
              <Chip
                label="Clear filters"
                icon="close"
                onPress={() => {
                  setFilters({ ...EMPTY_FILTERS, text: filters.text, sort: filters.sort });
                  setPreset('any');
                }}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      <View style={styles.summaryRow}>
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
          <Text style={styles.summary}>
            {matches.length} {matches.length === 1 ? 'note' : 'notes'}
          </Text>
          {countLine ? <Text style={styles.summarySub}>{countLine}</Text> : null}
        </View>
        <Pressable
          style={styles.sort}
          onPress={() => patch({ sort: filters.sort === 'newest' ? 'oldest' : 'newest' })}
          accessibilityRole="button"
          accessibilityLabel={`Sorted ${filters.sort} first. Tap to switch`}>
          <Ionicons name="swap-vertical" size={16} color={colors.accent} />
          <Text style={styles.sortText}>{filters.sort === 'newest' ? 'Newest' : 'Oldest'}</Text>
        </Pressable>
      </View>

      {breakdown.length > 1 ? (
        <View style={styles.panel}>
          <SectionTitle>Who said them</SectionTitle>
          <RankBars
            rows={breakdown.map((b) => {
              const p = b.personId ? peopleById[b.personId] : undefined;
              return {
                key: b.personId ?? 'unknown',
                label: p ? listName(p) : 'Unknown',
                value: b.count,
                color: p?.color ?? colors.faint,
                onPress: p ? () => togglePerson(p.id) : undefined,
              };
            })}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.sub} />
          <TextInput
            value={filters.text}
            onChangeText={(text) => patch({ text })}
            placeholder="Search words, context or names"
            placeholderTextColor={colors.faint}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search notes"
          />
          {filters.text ? (
            <Pressable onPress={() => patch({ text: '' })} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={colors.faint} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          style={[styles.filterBtn, (open || active > 0) && { backgroundColor: colors.accent, borderColor: colors.accent }]}
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`Filters${active ? `, ${active} active` : ''}`}>
          <Ionicons name="options" size={20} color={open || active > 0 ? '#FFFFFF' : colors.ink} />
          {active > 0 ? <Text style={styles.filterCount}>{active}</Text> : null}
        </Pressable>
      </View>

      <FlatList
        data={matches}
        keyExtractor={(m) => m.entry.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        renderItem={({ item }) => <EntryCard entry={item.entry} deck={deck} />}
        ListEmptyComponent={
          entries.length === 0 ? (
            <EmptyState icon="search-outline" title="Nothing to search yet" body="Log something or import some quotes, and they will show up here." />
          ) : (
            <EmptyState icon="search-outline" title="Nothing matches" body="Try fewer filters or a different word." />
          )
        }
        ListFooterComponent={
          hiddenCount > 0 ? (
            <Pressable style={styles.hidden} onPress={() => setUnlocking(true)} accessibilityRole="button">
              <Ionicons name="lock-closed" size={14} color={colors.sub} />
              <Text style={styles.hiddenText}>
                {hiddenCount} locked {hiddenCount === 1 ? 'note is' : 'notes are'} hidden. Tap to unlock.
              </Text>
            </Pressable>
          ) : undefined
        }
      />

      <PersonPicker
        visible={pickingPerson}
        title="Filter by person"
        allowCreate={false}
        onClose={() => setPickingPerson(false)}
        onPick={(p) => {
          if (!filters.personIds.includes(p.id)) togglePerson(p.id);
          setPickingPerson(false);
        }}
      />
      <DatePickerModal
        visible={pickingDate !== null}
        title={pickingDate === 'from' ? 'From' : 'To'}
        allowTime={false}
        value={saidFromMs((pickingDate === 'from' ? filters.from : filters.to) ?? Date.now(), false)}
        onClose={() => setPickingDate(null)}
        onConfirm={(said) => {
          if (pickingDate === 'from') patch({ from: saidStartMs(said) });
          else patch({ to: saidEndMs(said) });
          setPickingDate(null);
        }}
      />
      <PasscodeModal visible={unlocking} mode="unlock" onClose={() => setUnlocking(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md, paddingTop: 2 },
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
  list: { paddingHorizontal: space.lg, paddingBottom: 40 },
  panel: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gap: { marginTop: space.lg },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  summary: { fontSize: 20, fontWeight: '800', color: colors.ink },
  summarySub: { fontSize: 14, fontWeight: '600', color: colors.sub, marginTop: 1 },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 6 },
  sortText: { fontSize: 14, fontWeight: '700', color: colors.accent },
  hidden: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 20 },
  hiddenText: { fontSize: 13, color: colors.sub },
});
