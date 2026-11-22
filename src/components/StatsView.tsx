import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BarChart, RankBars } from '@/components/charts';
import { Card, EmptyState, SectionTitle, Segmented } from '@/components/ui';
import { formatDate, MONTHS, MONTHS_LONG, WEEK_ORDER, WEEKDAYS, WEEKDAYS_LONG } from '@/lib/dates';
import { useListName } from '@/lib/me';
import { credits } from '@/lib/model';
import {
  busiestDay,
  countByHour,
  countByMonth,
  countByPerson,
  countByWeekday,
  countSaid,
  inRange,
  tooVague,
  yearsOf,
} from '@/lib/query';
import { saidYear } from '@/lib/said';
import { useData } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';

type Scope = 'all' | 'year' | 'month';
/** Facts are things known about people, not things said, so they are never counted here. */
type What = 'both' | 'quote' | 'joke';

const UNIT: Record<What, [string, string]> = {
  both: ['thing said', 'things said'],
  quote: ['quote', 'quotes'],
  joke: ['joke', 'jokes'],
};

/** The Stats half of the Explore tab. */
export function StatsView() {
  const { entries, peopleById, hiddenCount } = useData();
  const listName = useListName();
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [scope, setScope] = useState<Scope>('all');
  const [what, setWhat] = useState<What>('both');

  const said = useMemo(
    () => entries.filter((e) => e.type !== 'fact' && (what === 'both' || e.type === what)),
    [entries, what],
  );
  const facts = entries.length - entries.filter((e) => e.type !== 'fact').length;

  const years = useMemo(() => yearsOf(said), [said]);
  const minYear = Math.min(years[0] ?? today.getFullYear(), today.getFullYear());
  const maxYear = Math.max(years[years.length - 1] ?? today.getFullYear(), today.getFullYear());

  const scoped = useMemo(() => {
    if (scope === 'all') return said;
    if (scope === 'year') return inRange(said, new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime() - 1);
    return inRange(said, new Date(year, month, 1).getTime(), new Date(year, month + 1, 1).getTime() - 1);
  }, [said, scope, year, month]);

  const scopeLabel = scope === 'all' ? 'all time' : scope === 'year' ? `${year}` : `${MONTHS_LONG[month]} ${year}`;
  const [one, many] = UNIT[what];
  const unit = (n: number) => (n === 1 ? one : many);

  const perMonth = useMemo(() => countByMonth(said, year), [said, year]);
  const ranks = useMemo(() => countByPerson(scoped.map((entry) => ({ entry }))), [scoped]);
  const weekdays = useMemo(() => countByWeekday(scoped), [scoped]);
  const hours = useMemo(() => countByHour(scoped), [scoped]);
  const busiest = useMemo(() => busiestDay(scoped), [scoped]);

  const total = countSaid(scoped);
  const direct = scoped.reduce((n, e) => n + credits(e).filter((c) => c.kind === 'direct').length, 0);
  const paraphrase = total - direct;
  const speakers = ranks.filter((r) => r.personId).length;
  const starred = scoped.filter((e) => e.starred).length;
  const undated = said.filter((e) => e.said == null).length;
  /** Dated this year but with no month, so not in the per-month chart. */
  const yearOnly = useMemo(() => said.filter((e) => e.said != null && e.said.length === 4 && saidYear(e.said) === year).length, [said, year]);
  /** Dated, but with no day, so not on a weekday. */
  const noDay = useMemo(() => tooVague(scoped, 'day'), [scoped]);
  const timed = hours.reduce((a, b) => a + b, 0);
  const topDay = weekdays.indexOf(Math.max(...weekdays));

  if (entries.filter((e) => e.type !== 'fact').length === 0) {
    return (
      <EmptyState
        icon="bar-chart-outline"
        title="No stats yet"
        body="Once there are quotes or jokes in the jar, the charts appear here."
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Segmented
        value={what}
        onChange={setWhat}
        options={[
          { value: 'both', label: 'Quotes + jokes' },
          { value: 'quote', label: 'Quotes' },
          { value: 'joke', label: 'Jokes' },
        ]}
      />
      <Segmented
        value={scope}
        onChange={setScope}
        options={[
          { value: 'all', label: 'All time' },
          { value: 'year', label: `${year}` },
          { value: 'month', label: `${MONTHS[month]} ${year}` },
        ]}
      />

      <View style={styles.tiles}>
        <Tile value={total} label={what === 'both' ? 'said' : many} />
        <Tile value={scoped.length} label="notes" />
        <Tile value={speakers} label={speakers === 1 ? 'person' : 'people'} />
        <Tile value={starred} label="favourites" />
      </View>

      <Card>
        <View style={styles.cardHead}>
          <SectionTitle style={{ marginBottom: 0 }}>{many} per month</SectionTitle>
          <View style={styles.stepper}>
            <Pressable
              onPress={() => setYear((y) => y - 1)}
              disabled={year <= minYear}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Previous year">
              <Ionicons name="chevron-back" size={20} color={year <= minYear ? colors.border : colors.ink} />
            </Pressable>
            <Text style={styles.year}>{year}</Text>
            <Pressable
              onPress={() => setYear((y) => y + 1)}
              disabled={year >= maxYear}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Next year">
              <Ionicons name="chevron-forward" size={20} color={year >= maxYear ? colors.border : colors.ink} />
            </Pressable>
          </View>
        </View>
        <BarChart
          data={perMonth.map((v, i) => ({ label: MONTHS[i][0], value: v, a11y: `${MONTHS_LONG[i]} ${year}: ${v} ${unit(v)}` }))}
          selectedIndex={scope === 'month' ? month : undefined}
          onPressBar={(i) => {
            setMonth(i);
            setScope('month');
          }}
        />
        <Text style={styles.caption}>Tap a month to see just that month below.</Text>
        {yearOnly > 0 ? (
          <Text style={styles.caption}>
            Not in this chart: {yearOnly} {yearOnly === 1 ? 'note' : 'notes'} from {year} with no month.
          </Text>
        ) : null}
      </Card>

      <Card>
        <SectionTitle>{what === 'joke' ? 'Who told the most' : 'Who said the most'} · {scopeLabel}</SectionTitle>
        {ranks.length === 0 ? (
          <Text style={styles.none}>Nothing in {scopeLabel}.</Text>
        ) : (
          <>
            <RankBars
              unit={many}
              rows={ranks.slice(0, 10).map((r) => {
                const p = r.personId ? peopleById[r.personId] : undefined;
                return {
                  key: r.personId ?? 'unknown',
                  label: p ? listName(p) : 'Unknown',
                  value: r.count,
                  secondary: r.paraphrase,
                  color: p?.color ?? colors.faint,
                  onPress: p ? () => router.push(`/person/${p.id}`) : undefined,
                };
              })}
            />
            <Text style={styles.caption}>
              Solid = exact words, faded = paraphrase.{what !== 'quote' ? ' A joke counts once, for whoever told it.' : ''} Tap a
              name for their profile.
            </Text>
          </>
        )}
      </Card>

      <Card>
        <SectionTitle>Day of the week · {scopeLabel}</SectionTitle>
        <BarChart
          data={WEEK_ORDER.map((d) => ({ label: WEEKDAYS[d], value: weekdays[d], a11y: `${WEEKDAYS_LONG[d]}: ${weekdays[d]} ${unit(weekdays[d])}` }))}
          color={colors.paraphrase}
        />
        {weekdays[topDay] > 0 ? (
          <Text style={styles.caption}>
            {WEEKDAYS_LONG[topDay]}s are the most quotable ({weekdays[topDay]}).
          </Text>
        ) : null}
        {noDay > 0 ? (
          <Text style={styles.caption}>
            Not in this chart: {noDay} {noDay === 1 ? 'note' : 'notes'} with only a month or a year.
          </Text>
        ) : null}
      </Card>

      <Card>
        <SectionTitle>Time of day · {scopeLabel}</SectionTitle>
        {timed === 0 ? (
          <Text style={styles.none}>Nothing with a time yet.</Text>
        ) : (
          <BarChart
            dense
            height={90}
            color={colors.good}
            data={hours.map((v, h) => ({ label: h % 6 === 0 ? `${h}h` : '', value: v, a11y: `${h}:00: ${v} ${unit(v)}` }))}
          />
        )}
      </Card>

      <Card>
        <SectionTitle>Exact vs paraphrase · {scopeLabel}</SectionTitle>
        {total === 0 ? (
          <Text style={styles.none}>Nothing in {scopeLabel}.</Text>
        ) : (
          <>
            <View style={styles.split} accessibilityLabel={`${direct} exact, ${paraphrase} paraphrased`}>
              {direct > 0 ? <View style={{ flex: direct, backgroundColor: colors.direct }} /> : null}
              {paraphrase > 0 ? <View style={{ flex: paraphrase, backgroundColor: colors.paraphrase }} /> : null}
            </View>
            <View style={styles.legend}>
              <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: colors.direct }]} />
                <Text style={styles.legendText}>
                  “Exact” {direct} ({Math.round((direct / total) * 100)}%)
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: colors.paraphrase }]} />
                <Text style={styles.legendText}>
                  ‘Paraphrase’ {paraphrase} ({Math.round((paraphrase / total) * 100)}%)
                </Text>
              </View>
            </View>
          </>
        )}
      </Card>

      <Card>
        <SectionTitle>Odds and ends</SectionTitle>
        {busiest ? (
          <Text style={styles.fact}>
            Busiest day ({scopeLabel}): <Text style={styles.factStrong}>{formatDate(busiest.day)}</Text> with {busiest.count}{' '}
            {unit(busiest.count)}.
          </Text>
        ) : null}
        {undated > 0 ? (
          <Text style={styles.fact}>
            {undated} {undated === 1 ? 'note has' : 'notes have'} no date and {undated === 1 ? 'is' : 'are'} left out of the
            time charts.
          </Text>
        ) : null}
        {facts > 0 ? (
          <Text style={styles.fact}>
            {facts} {facts === 1 ? 'fact is' : 'facts are'} not counted here; they are on each person's profile.
          </Text>
        ) : null}
        {hiddenCount > 0 ? (
          <Text style={styles.fact}>
            {hiddenCount} locked {hiddenCount === 1 ? 'note is' : 'notes are'} not counted here.
          </Text>
        ) : null}
        {!busiest && undated === 0 && hiddenCount === 0 && facts === 0 ? <Text style={styles.none}>Nothing to report.</Text> : null}
      </Card>
    </ScrollView>
  );
}

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.tile} accessibilityLabel={`${value} ${label}`}>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: 2, paddingBottom: 40, gap: space.md },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  tileValue: { fontSize: 24, fontWeight: '800', color: colors.ink },
  tileLabel: { fontSize: 12, color: colors.sub, fontWeight: '600', marginTop: 2 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  year: { fontSize: 15, fontWeight: '800', color: colors.ink, minWidth: 40, textAlign: 'center' },
  caption: { fontSize: 12.5, color: colors.sub, marginTop: space.md, lineHeight: 18 },
  none: { fontSize: 14, color: colors.sub },
  split: { flexDirection: 'row', height: 18, borderRadius: 9, overflow: 'hidden', gap: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, marginTop: space.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 13.5, color: colors.ink, fontWeight: '600' },
  fact: { fontSize: 14.5, color: colors.sub, lineHeight: 21, marginBottom: 6 },
  factStrong: { color: colors.ink, fontWeight: '800' },
});
