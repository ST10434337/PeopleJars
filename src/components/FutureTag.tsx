import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { futureLabel } from '@/lib/dates';

/** A friendly heads-up when the picked date hasn't happened yet. Never blocks saving. */
export function FutureTag({ ms, hasTime, style }: { ms: number; hasTime: boolean; style?: StyleProp<ViewStyle> }) {
  const when = futureLabel(ms, hasTime);
  if (!when) return null;
  return (
    <View style={[styles.tag, style]} accessibilityRole="alert">
      <Ionicons name="rocket-outline" size={15} color="#8A5A00" />
      <Text style={styles.text}>{`Heads up: that's ${when}. Time traveller, or a typo?`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'stretch',
    backgroundColor: '#FFF1CC',
    borderColor: '#F0C75E',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  text: { flex: 1, fontSize: 13, fontWeight: '600', color: '#7A4F00' },
});
