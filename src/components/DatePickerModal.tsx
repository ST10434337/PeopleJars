import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { daysInMonth, formatHM, MONTHS, MONTHS_LONG, parseTime, WEEKDAYS_2 } from '@/lib/dates';
import { formatSaid, makeSaid, parseSaid, Said } from '@/lib/said';
import { colors, radius, space } from '@/lib/theme';

import { FutureTag } from './FutureTag';
import { Button, Segmented } from './ui';

/** The month as rows of 7 days, Sunday first. null = blank cell before the 1st or after the last day. */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const lead = new Date(year, month, 1).getDay(); // 0 = Sunday
  const total = daysInMonth(year, month);
  const cells: (number | null)[] = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= total; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** How much of the date is being picked. */
type Mode = 'day' | 'month' | 'year';

const MODES: { value: Mode; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

/** What has been picked so far. Switching modes never fills in a part that wasn't picked. */
interface Pick {
  year: number;
  month: number | null;
  day: number | null;
}

/** The first year on the page of 12 that holds `year`. */
const pageOf = (year: number) => year - (year % 12);

/**
 * Picks when something was said. With `allowPartial`, a Day · Month · Year switch
 * lets you keep only what you know: just 2024, or March 2024. Day mode can add a
 * time. Pure JS so it behaves the same everywhere.
 */
export function DatePickerModal({
  visible,
  value,
  allowTime = true,
  allowPartial = false,
  onClose,
  onConfirm,
  title = 'When was it said?',
}: {
  visible: boolean;
  /** Any precision ('2024', '2024-03', '2024-03-14', '2024-03-14T13:50'). Opens in the matching mode. */
  value: Said;
  allowTime?: boolean;
  /** Offer Month and Year as well as Day. */
  allowPartial?: boolean;
  onClose: () => void;
  /** The picked date, keeping only the parts that were picked. */
  onConfirm: (said: Said) => void;
  title?: string;
}) {
  const [mode, setMode] = useState<Mode>('day');
  const [pick, setPick] = useState<Pick>({ year: 2000, month: null, day: null });
  const [viewYear, setViewYear] = useState(2000);
  const [viewMonth, setViewMonth] = useState(0);
  const [yearPage, setYearPage] = useState(pageOf(2000));
  const [useTime, setUseTime] = useState(false);
  const [timeText, setTimeText] = useState('');
  const [hadTime, setHadTime] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const today = new Date();
    const p = parseSaid(value) ?? { year: today.getFullYear(), month: today.getMonth(), day: today.getDate(), hour: null, minute: null };
    const startMode: Mode = p.month == null ? 'year' : p.day == null ? 'month' : 'day';
    setMode(allowPartial ? startMode : 'day');
    setPick({ year: p.year, month: p.month, day: p.day });
    setViewYear(p.year);
    setViewMonth(p.month ?? today.getMonth());
    setYearPage(pageOf(p.year));
    setUseTime(p.hour != null);
    setHadTime(p.hour != null);
    setTimeText(p.hour != null ? formatHM(p.hour, p.minute ?? 0) : '');
  }, [visible, value, allowPartial]);

  const parsed = parseTime(timeText);
  const withTime = allowTime && mode === 'day' && useTime;
  const timeError = withTime && timeText.trim().length > 0 && !parsed;

  /** The date Done would save, or null while a part this mode needs is missing. */
  const result = useMemo((): Said | null => {
    if (mode === 'year') return makeSaid('year', pick.year);
    if (pick.month == null) return null;
    if (mode === 'month') return makeSaid('month', pick.year, pick.month);
    if (pick.day == null) return null;
    if (!withTime) return makeSaid('day', pick.year, pick.month, pick.day);
    return parsed ? makeSaid('time', pick.year, pick.month, pick.day, parsed[0], parsed[1]) : null;
  }, [mode, pick, withTime, parsed]);

  const missing =
    mode !== 'year' && pick.month == null
      ? 'Pick a month.'
      : mode === 'day' && pick.day == null
        ? 'Pick a day.'
        : withTime && !parsed
          ? 'Type the time, or switch it off.'
          : null;

  const changeMode = (next: Mode) => {
    setMode(next);
    // Each view opens on what has been picked.
    if (next === 'year') setYearPage(pageOf(pick.year));
    else {
      setViewYear(pick.year);
      if (pick.month != null) setViewMonth(pick.month);
    }
  };

  const stepMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const pickDay = (day: number) => setPick({ year: viewYear, month: viewMonth, day });
  const pickMonth = (month: number) =>
    setPick((p) => ({ year: viewYear, month, day: p.year === viewYear && p.month === month ? p.day : null }));
  const pickYear = (year: number) =>
    setPick((p) => ({
      year,
      month: p.month,
      // 29 February doesn't exist in every year.
      day: p.day != null && p.month != null && p.day > daysInMonth(year, p.month) ? null : p.day,
    }));

  /** Today, this month or this year, depending on the mode. In Day mode with a time on, the time now too. */
  const goNow = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    if (mode === 'year') {
      setPick((p) => ({ ...p, year }));
      setYearPage(pageOf(year));
      return;
    }
    setPick(mode === 'month' ? (p) => ({ year, month, day: p.year === year && p.month === month ? p.day : null }) : { year, month, day: now.getDate() });
    setViewYear(year);
    setViewMonth(month);
    if (withTime) setTimeText(formatHM(now.getHours(), now.getMinutes()));
  };

  const confirm = () => {
    if (result) onConfirm(result);
  };

  const weeks = useMemo(() => monthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const today = new Date();
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth();
  const todayDate = today.getDate();
  const nowLabel = mode === 'year' ? 'This year' : mode === 'month' ? 'This month' : 'Today';

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close date picker" />
        <View style={styles.sheet}>
          <Text style={styles.title}>{title}</Text>
          {allowPartial ? <Segmented options={MODES} value={mode} onChange={changeMode} style={{ marginBottom: space.md }} /> : null}

          {/* Time first, so the keyboard never covers what is being typed. */}
          {allowTime && mode === 'day' ? (
            <View style={styles.timeBlock}>
              <View style={styles.timeRow}>
                <Switch
                  value={useTime}
                  onValueChange={setUseTime}
                  trackColor={{ true: colors.accent, false: '#D8CFC0' }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel="Include a time"
                />
                <Text style={styles.timeLabel}>Include time</Text>
                {useTime ? (
                  <TextInput
                    value={timeText}
                    onChangeText={setTimeText}
                    onBlur={() => parsed && setTimeText(formatHM(parsed[0], parsed[1]))}
                    placeholder="1350"
                    placeholderTextColor={colors.faint}
                    keyboardType="numbers-and-punctuation"
                    maxLength={8}
                    style={[styles.timeInput, timeError && { borderColor: colors.explicit }]}
                    selectTextOnFocus
                    autoFocus={!hadTime}
                    returnKeyType="done"
                    accessibilityLabel="Time, for example 1350"
                  />
                ) : null}
              </View>
              {useTime ? (
                <Text style={[styles.timeHint, timeError && { color: colors.explicit }]}>
                  {timeError
                    ? 'Not a time. Try 1350, 13:50 or 1:50pm.'
                    : parsed
                      ? `Time: ${formatHM(parsed[0], parsed[1])}`
                      : 'Type it like 1350 or 13:50.'}
                </Text>
              ) : null}
            </View>
          ) : null}

          {mode === 'day' ? (
            <>
              <View style={styles.navRow}>
                <NavButton icon="play-back" label="Previous year" onPress={() => stepMonth(-12)} small />
                <NavButton icon="chevron-back" label="Previous month" onPress={() => stepMonth(-1)} />
                <Text style={styles.navLabel}>
                  {MONTHS_LONG[viewMonth]} {viewYear}
                </Text>
                <NavButton icon="chevron-forward" label="Next month" onPress={() => stepMonth(1)} />
                <NavButton icon="play-forward" label="Next year" onPress={() => stepMonth(12)} small />
              </View>

              {/* Each week is its own row of 7, so days can never wrap into the wrong column. */}
              <View style={styles.row}>
                {WEEKDAYS_2.map((d) => (
                  <View key={d} style={styles.cell}>
                    <Text style={styles.weekLabel}>{d}</Text>
                  </View>
                ))}
              </View>
              {weeks.map((week, w) => (
                <View key={w} style={styles.row}>
                  {week.map((d, i) => {
                    if (d == null) return <View key={i} style={[styles.cell, styles.dayCell]} />;
                    const selected = pick.year === viewYear && pick.month === viewMonth && pick.day === d;
                    const isToday = viewYear === todayYear && viewMonth === todayMonth && d === todayDate;
                    return (
                      <Pressable
                        key={i}
                        style={[styles.cell, styles.dayCell]}
                        onPress={() => pickDay(d)}
                        accessibilityRole="button"
                        accessibilityLabel={`${d} ${MONTHS_LONG[viewMonth]} ${viewYear}`}
                        accessibilityState={{ selected }}>
                        <View style={[styles.dayDot, selected && styles.on, !selected && isToday && styles.now]}>
                          <Text style={[styles.cellText, selected && styles.onText]}>{d}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </>
          ) : mode === 'month' ? (
            <>
              <View style={styles.navRow}>
                <NavButton icon="chevron-back" label="Previous year" onPress={() => setViewYear((y) => y - 1)} />
                <Text style={styles.navLabel}>{viewYear}</Text>
                <NavButton icon="chevron-forward" label="Next year" onPress={() => setViewYear((y) => y + 1)} />
              </View>
              <Grid
                items={MONTHS.map((label, m) => ({
                  key: label,
                  label,
                  a11y: `${MONTHS_LONG[m]} ${viewYear}`,
                  selected: pick.year === viewYear && pick.month === m,
                  isNow: viewYear === todayYear && m === todayMonth,
                  onPress: () => pickMonth(m),
                }))}
              />
            </>
          ) : (
            <>
              <View style={styles.navRow}>
                <NavButton icon="chevron-back" label="Earlier years" onPress={() => setYearPage((y) => Math.max(1000, y - 12))} />
                <Text style={styles.navLabel}>
                  {yearPage} – {yearPage + 11}
                </Text>
                <NavButton icon="chevron-forward" label="Later years" onPress={() => setYearPage((y) => Math.min(9984, y + 12))} />
              </View>
              <Grid
                items={Array.from({ length: 12 }, (_, i) => yearPage + i).map((y) => ({
                  key: String(y),
                  label: String(y),
                  a11y: String(y),
                  selected: pick.year === y,
                  isNow: y === todayYear,
                  onPress: () => pickYear(y),
                }))}
              />
            </>
          )}

          <Text style={[styles.result, !result && styles.resultMissing]} accessibilityLiveRegion="polite">
            {result ? `Saves as ${formatSaid(result)}` : missing}
          </Text>
          {result ? <FutureTag said={result} style={{ marginTop: space.sm }} /> : null}

          <View style={styles.actions}>
            <Button label={nowLabel} variant="ghost" small onPress={goNow} />
            <View style={{ flex: 1 }} />
            <Button label="Cancel" variant="ghost" small onPress={onClose} />
            <Button label="Done" small onPress={confirm} disabled={!result} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function NavButton({
  icon,
  label,
  onPress,
  small,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  small?: boolean;
}) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={styles.navBtn}>
      <Ionicons name={icon} size={small ? 16 : 20} color={small ? colors.sub : colors.ink} />
    </Pressable>
  );
}

/** Twelve choices in rows of three: the months of a year, or a page of years. */
function Grid({
  items,
}: {
  items: { key: string; label: string; a11y: string; selected: boolean; isNow: boolean; onPress: () => void }[];
}) {
  const rows: (typeof items)[] = [];
  for (let i = 0; i < items.length; i += 3) rows.push(items.slice(i, i + 3));
  return (
    <View style={styles.grid}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((it) => (
            <Pressable
              key={it.key}
              style={styles.cell}
              onPress={it.onPress}
              accessibilityRole="button"
              accessibilityLabel={it.a11y}
              accessibilityState={{ selected: it.selected }}>
              <View style={[styles.gridItem, it.selected && styles.on, !it.selected && it.isNow && styles.now]}>
                <Text style={[styles.cellText, it.selected && styles.onText]}>{it.label}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(43,34,51,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
  },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: space.lg,
    width: '100%',
    maxWidth: 380,
  },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink, marginBottom: space.md },
  timeBlock: {
    paddingBottom: space.md,
    marginBottom: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  timeLabel: { fontSize: 15, color: colors.ink, fontWeight: '600', flex: 1 },
  timeInput: {
    width: 96,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 8,
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
    backgroundColor: colors.bg,
  },
  timeHint: { fontSize: 13, color: colors.sub, marginTop: 6, textAlign: 'right' },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  navBtn: { padding: 6 },
  navLabel: { fontSize: 16, fontWeight: '700', color: colors.ink, flex: 1, textAlign: 'center' },
  row: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dayCell: { height: 42 },
  weekLabel: { fontSize: 12, fontWeight: '700', color: colors.faint, paddingBottom: 4 },
  dayDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  grid: { gap: 6 },
  gridItem: {
    width: '88%',
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { backgroundColor: colors.accent },
  now: { borderWidth: 1.5, borderColor: colors.accent },
  cellText: { fontSize: 15, color: colors.ink, fontWeight: '600' },
  onText: { color: '#FFFFFF' },
  result: { fontSize: 14, fontWeight: '700', color: colors.ink, marginTop: space.md, textAlign: 'center' },
  resultMissing: { color: colors.sub, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space.lg },
});
