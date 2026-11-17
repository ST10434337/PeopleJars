import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/lib/theme';

export interface Bar {
  label: string;
  value: number;
  /** Spoken description, e.g. "March: 12 quotes". */
  a11y?: string;
}

/** Simple vertical bar chart drawn with plain views. */
export function BarChart({
  data,
  height = 130,
  color = colors.accent,
  dense,
  selectedIndex,
  onPressBar,
}: {
  data: Bar[];
  height?: number;
  color?: string;
  /** Many thin bars: hide the numbers above each bar. */
  dense?: boolean;
  selectedIndex?: number;
  onPressBar?: (index: number) => void;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View>
      <View style={[styles.chart, { height: height + 18, gap: dense ? 2 : 6 }]}>
        {data.map((d, i) => {
          const h = d.value === 0 ? 2 : Math.max(4, Math.round((d.value / max) * height));
          const dim = selectedIndex != null && selectedIndex !== i;
          return (
            <Pressable
              key={i}
              style={styles.col}
              disabled={!onPressBar}
              onPress={() => onPressBar?.(i)}
              accessibilityRole={onPressBar ? 'button' : 'text'}
              accessibilityLabel={d.a11y ?? `${d.label}: ${d.value}`}>
              {!dense ? <Text style={styles.value}>{d.value > 0 ? d.value : ''}</Text> : null}
              <View
                style={{
                  height: h,
                  alignSelf: 'stretch',
                  borderTopLeftRadius: dense ? 2 : 5,
                  borderTopRightRadius: dense ? 2 : 5,
                  backgroundColor: d.value === 0 ? colors.border : color,
                  opacity: dim ? 0.35 : 1,
                }}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.labels, { gap: dense ? 2 : 6 }]}>
        {data.map((d, i) => (
          <Text key={i} style={[styles.label, selectedIndex === i && { color: colors.ink, fontWeight: '800' }]} numberOfLines={1}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

export interface Rank {
  key: string;
  label: string;
  value: number;
  color: string;
  /** Optional second segment (drawn lighter), e.g. paraphrases within the total. */
  secondary?: number;
  onPress?: () => void;
}

/** Horizontal ranked bars: name, bar, number. */
export function RankBars({ rows, unit = 'quotes' }: { rows: Rank[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <View style={{ gap: 10 }}>
      {rows.map((r, i) => (
        <Pressable
          key={r.key}
          disabled={!r.onPress}
          onPress={r.onPress}
          accessibilityRole={r.onPress ? 'button' : 'text'}
          accessibilityLabel={`${i + 1}. ${r.label}: ${r.value} ${unit}`}
          style={({ pressed }) => [styles.rankRow, pressed && { opacity: 0.7 }]}>
          <Text style={styles.rankLabel} numberOfLines={1}>
            {r.label}
          </Text>
          <View style={styles.track}>
            <View style={{ flexDirection: 'row', width: `${Math.max(3, (r.value / max) * 100)}%`, height: '100%' }}>
              <View style={{ flex: Math.max(0.0001, r.value - (r.secondary ?? 0)), backgroundColor: r.color }} />
              {r.secondary ? <View style={{ flex: r.secondary, backgroundColor: r.color, opacity: 0.45 }} /> : null}
            </View>
          </View>
          <Text style={styles.rankValue}>{r.value}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', alignItems: 'flex-end' },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  value: { fontSize: 11, fontWeight: '700', color: colors.sub, marginBottom: 2 },
  labels: { flexDirection: 'row', marginTop: 6 },
  label: { flex: 1, textAlign: 'center', fontSize: 11, color: colors.sub, fontWeight: '600' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankLabel: { width: 92, fontSize: 14, fontWeight: '700', color: colors.ink },
  track: { flex: 1, height: 14, borderRadius: 7, backgroundColor: '#F1E9DA', overflow: 'hidden' },
  rankValue: { width: 34, textAlign: 'right', fontSize: 14, fontWeight: '800', color: colors.ink },
});
