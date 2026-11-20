import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, space } from '@/lib/theme';
import { Person } from '@/lib/types';

import { Avatar, MeTag } from './ui';

/**
 * One "this person → that person" row: someone from another phone on the left,
 * who they become on this phone on the right. Tap to change. Used when receiving
 * shared notes (and later, matching people for a party).
 */
export function PersonMatchRow({
  fromName,
  fromColor,
  hint,
  to,
  isNew,
  isMe,
  onPress,
  last,
}: {
  fromName: string;
  fromColor: string;
  /** Under the left name, e.g. "sent these" or "you". */
  hint?: string;
  to: Person | undefined;
  /** `to` does not exist yet and will be added. */
  isNew?: boolean;
  isMe?: boolean;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${fromName} becomes ${to ? (isMe ? 'you' : to.name) : 'nobody'}${isNew ? ', a new person' : ''}. Change`}
      style={({ pressed }) => [styles.row, !last && styles.border, pressed && { opacity: 0.6 }]}>
      <View style={styles.side}>
        <Avatar name={fromName} color={fromColor} size={30} />
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.name} numberOfLines={1}>
            {fromName}
          </Text>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      </View>
      <Ionicons name="arrow-forward" size={16} color={colors.faint} />
      <View style={[styles.side, { justifyContent: 'flex-end' }]}>
        {to ? (
          <>
            <View style={{ flexShrink: 1, alignItems: 'flex-end' }}>
              <View style={styles.toName}>
                <Text style={styles.name} numberOfLines={1}>
                  {to.name}
                </Text>
                {isMe ? <MeTag /> : null}
              </View>
              {isNew ? <Text style={styles.hint}>new person</Text> : null}
            </View>
            <Avatar name={to.name} color={to.color} size={30} />
          </>
        ) : (
          <Text style={styles.hint}>Choose…</Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10 },
  border: { borderBottomWidth: 1, borderBottomColor: colors.border },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  toName: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 15, fontWeight: '700', color: colors.ink },
  hint: { fontSize: 12, color: colors.sub },
});
