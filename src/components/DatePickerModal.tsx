import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { daysInMonth, formatHM, MONTHS_LONG, parseTime, sameDay, startOfDay, WEEKDAYS_2, withTime } from '@/lib/dates';
import { colors, radius, space } from '@/lib/theme';

import { FutureTag } from './FutureTag';
import { Button } from './ui';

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

/** Calendar picker with an optional time. Pure JS so it behaves the same everywhere. */
export function DatePickerModal({
  visible,
  value,
  hasTime,
  allowTime = true,
  onClose,
  onConfirm,
  title = 'When was it said?',
}: {
  visible: boolean;
  value: number;
  hasTime?: boolean;
  allowTime?: boolean;
  onClose: () => void;
  onConfirm: (ms: number, hasTime: boolean) => void;
  title?: string;
}) {
  const [day, setDay] = useState(startOfDay(value));
  const [viewYear, setViewYear] = useState(new Date(value).getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date(value).getMonth());
  const [useTime, setUseTime] = useState(!!hasTime);
  const [timeText, setTimeText] = useState('');

  useEffect(() => {
    if (!visible) return;
    const d = new Date(value);
    setDay(startOfDay(value));
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setUseTime(!!hasTime);
    setTimeText(hasTime ? formatHM(d.getHours(), d.getMinutes()) : '');
  }, [visible, value, hasTime]);

  const parsed = parseTime(timeText);
  const timeError = useTime && timeText.trim().length > 0 && !parsed;
  const timeMissing = useTime && !parsed;

  const step = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const weeks = useMemo(() => monthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const today = Date.now();

  const confirm = () => {
    if (allowTime && useTime) {
      if (!parsed) return;
      onConfirm(withTime(day, parsed[0], parsed[1]), true);
    } else {
      onConfirm(day, false);
    }
  };

  const goToday = () => {
    const d = new Date();
    setDay(startOfDay(d.getTime()));
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close date picker" />
        <View style={styles.sheet}>
          <Text style={styles.title}>{title}</Text>
          <FutureTag
            ms={allowTime && useTime && parsed ? withTime(day, parsed[0], parsed[1]) : day}
            hasTime={allowTime && useTime && !!parsed}
            style={{ marginBottom: space.md }}
          />

          {/* Time first, so the keyboard never covers what is being typed. */}
          {allowTime ? (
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
                    autoFocus={!hasTime}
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

          <View style={styles.navRow}>
            <Pressable onPress={() => step(-12)} hitSlop={8} accessibilityLabel="Previous year" style={styles.navBtn}>
              <Ionicons name="play-back" size={16} color={colors.sub} />
            </Pressable>
            <Pressable onPress={() => step(-1)} hitSlop={8} accessibilityLabel="Previous month" style={styles.navBtn}>
              <Ionicons name="chevron-back" size={20} color={colors.ink} />
            </Pressable>
            <Text style={styles.monthLabel}>
              {MONTHS_LONG[viewMonth]} {viewYear}
            </Text>
            <Pressable onPress={() => step(1)} hitSlop={8} accessibilityLabel="Next month" style={styles.navBtn}>
              <Ionicons name="chevron-forward" size={20} color={colors.ink} />
            </Pressable>
            <Pressable onPress={() => step(12)} hitSlop={8} accessibilityLabel="Next year" style={styles.navBtn}>
              <Ionicons name="play-forward" size={16} color={colors.sub} />
            </Pressable>
          </View>

          {/* Each week is its own row of 7, so days can never wrap into the wrong column. */}
          <View style={styles.week}>
            {WEEKDAYS_2.map((d) => (
              <View key={d} style={styles.cell}>
                <Text style={styles.weekLabel}>{d}</Text>
              </View>
            ))}
          </View>
          {weeks.map((week, w) => (
            <View key={w} style={styles.week}>
              {week.map((d, i) => {
                if (d == null) return <View key={i} style={[styles.cell, styles.dayCell]} />;
                const ms = new Date(viewYear, viewMonth, d).getTime();
                const selected = sameDay(ms, day);
                const isToday = sameDay(ms, today);
                return (
                  <Pressable
                    key={i}
                    style={[styles.cell, styles.dayCell]}
                    onPress={() => setDay(ms)}
                    accessibilityRole="button"
                    accessibilityLabel={`${d} ${MONTHS_LONG[viewMonth]} ${viewYear}`}
                    accessibilityState={{ selected }}>
                    <View style={[styles.dayDot, selected && styles.dayDotOn, !selected && isToday && styles.dayDotToday]}>
                      <Text style={[styles.dayText, selected && { color: '#FFFFFF' }]}>{d}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}

          <View style={styles.actions}>
            <Button label="Today" variant="ghost" small onPress={goToday} />
            <View style={{ flex: 1 }} />
            <Button label="Cancel" variant="ghost" small onPress={onClose} />
            <Button label="Done" small onPress={confirm} disabled={allowTime && timeMissing} />
          </View>
        </View>
      </View>
    </Modal>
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
  monthLabel: { fontSize: 16, fontWeight: '700', color: colors.ink, flex: 1, textAlign: 'center' },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dayCell: { height: 42 },
  weekLabel: { fontSize: 12, fontWeight: '700', color: colors.faint, paddingBottom: 4 },
  dayDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dayDotOn: { backgroundColor: colors.accent },
  dayDotToday: { borderWidth: 1.5, borderColor: colors.accent },
  dayText: { fontSize: 15, color: colors.ink, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space.lg },
});
