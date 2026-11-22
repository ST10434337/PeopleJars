import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Row, ui } from '@/components/SettingsKit';
import { Avatar, Button, Card, MeTag } from '@/components/ui';
import { getTransport } from '@/lib/nearby';
import { useData, useMe } from '@/lib/store';
import { colors, space } from '@/lib/theme';
import { useSecrets } from '@/lib/useSecrets';

/** Profile: you, your people, swapping notes with friends (coming soon) and settings. */
export default function ProfileScreen() {
  const { people, peopleById } = useData();
  const { meId } = useMe();
  const me = meId ? peopleById[meId] : undefined;
  const canShare = !!getTransport();
  const secrets = useSecrets();

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <Card style={ui.card}>
        {me ? (
          <View style={styles.me}>
            <Pressable
              style={({ pressed }) => [styles.meOpen, pressed && { opacity: 0.6 }]}
              onPress={() => router.push(`/person/${me.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${me.name}, you. Open your profile`}>
              <Avatar name={me.name} color={me.color} size={56} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {me.name}
                </Text>
                <MeTag style={{ alignSelf: 'flex-start' }} />
              </View>
            </Pressable>
            <Button label="Change" variant="ghost" small onPress={() => router.push('/settings/me')} />
          </View>
        ) : (
          <Row
            icon="person-circle-outline"
            label="Who are you?"
            hint="Pick which person in your jar is you"
            onPress={() => router.push('/settings/me')}
            last
          />
        )}
      </Card>

      <Card style={[ui.card, ui.section]}>
        <Row
          icon="people-outline"
          label="People"
          hint={people.length === 1 ? '1 person' : `${people.length} people`}
          onPress={() => router.push('/people')}
          last
        />
      </Card>

      {/* Only there once a secret has been found, so nothing hints that it exists. */}
      {secrets.count > 0 ? (
        <Card style={[ui.card, ui.section]}>
          <Row
            icon="key-outline"
            label="Secret cabinet"
            hint={`${secrets.count} of ${secrets.total} found`}
            onPress={() => router.push('/secrets')}
            last
          />
        </Card>
      ) : null}

      <Card style={[ui.card, ui.section]}>
        <Row
          icon="paper-plane-outline"
          label="Share with a friend"
          hint={canShare ? 'Send notes to a phone nearby' : 'Coming soon'}
          disabled={!canShare}
          onPress={() => router.push('/share/send')}
        />
        <Row
          icon="arrow-down-circle-outline"
          label="Get from a friend"
          hint={canShare ? 'Let a friend’s phone send you notes' : 'Coming soon'}
          disabled={!canShare}
          onPress={() => router.push('/share/receive')}
          last
        />
      </Card>

      <Card style={[ui.card, ui.section]}>
        <Row
          icon="settings-outline"
          label="Settings"
          hint="Passcode, jars, backup and import"
          onPress={() => router.push('/settings')}
          last
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  meOpen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontSize: 20, fontWeight: '800', color: colors.ink },
});
