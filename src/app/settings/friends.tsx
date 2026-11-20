import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ui } from '@/components/SettingsKit';
import { Avatar, Button, Card } from '@/components/ui';
import { formatDate } from '@/lib/dates';
import { useActions, useData, useSettings } from '@/lib/store';
import { colors, space } from '@/lib/theme';

/**
 * Friends' phones this phone has met while sharing, and which of your people
 * each one is. That is how matching is automatic next time. Forgetting one only
 * means you'll be asked again.
 */
export default function FriendsSettings() {
  const { friends } = useSettings();
  const { peopleById } = useData();
  const { forgetFriend } = useActions();
  const list = [...friends].sort((a, b) => b.lastSeen - a.lastSeen);

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <Card style={ui.card}>
        <Text style={[ui.body, list.length ? ui.rowBorder : null]}>
          When you share with a friend, this phone remembers which of your people their phone belongs to, so next time
          it matches them for you. Nothing else about them is kept.
        </Text>
        {list.length === 0 ? <Text style={[ui.body, { paddingTop: 0 }]}>No friends’ phones yet.</Text> : null}
        {list.map((f, i) => {
          const person = peopleById[f.personId];
          return (
            <View key={f.phoneId} style={[styles.row, i < list.length - 1 && ui.rowBorder]}>
              <Avatar name={person?.name ?? f.name} color={person?.color ?? colors.faint} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {f.name}
                  {person && person.name !== f.name ? <Text style={styles.sub}>  is your {person.name}</Text> : null}
                </Text>
                <Text style={styles.sub}>Last seen {formatDate(f.lastSeen)}</Text>
              </View>
              <Button label="Forget" variant="ghost" small onPress={() => forgetFriend(f.phoneId)} />
            </View>
          );
        })}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  name: { fontSize: 16, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13, fontWeight: '500', color: colors.sub },
});
