import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PersonPicker } from '@/components/PersonPicker';
import { Row, SwitchRow, ui } from '@/components/SettingsKit';
import { Avatar, Card, MeTag } from '@/components/ui';
import { useActions, useData, useMe } from '@/lib/store';
import { colors, space } from '@/lib/theme';

/** Settings → This is me: which person is you, and whether notes call you "Me". */
export default function MeSettings() {
  const { peopleById } = useData();
  const { meId, showMeAsMe } = useMe();
  const { updateSettings } = useActions();
  const [picking, setPicking] = useState(false);
  const me = meId ? peopleById[meId] : undefined;

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <Card style={ui.card}>
        {me ? (
          <View style={[styles.me, ui.rowBorder]}>
            <Avatar name={me.name} color={me.color} size={48} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.name} numberOfLines={1}>
                {me.name}
              </Text>
              <MeTag style={{ alignSelf: 'flex-start' }} />
            </View>
          </View>
        ) : (
          <Text style={[ui.body, ui.rowBorder]}>
            Pick which person in your jar is you, or type your name to add yourself. Things you said can then show “Me”.
          </Text>
        )}
        <Row
          icon="person-circle-outline"
          label={me ? 'Change who I am' : 'Choose who I am'}
          hint={me ? undefined : 'Pick a person or type your name'}
          onPress={() => setPicking(true)}
          last={!me}
        />
        {me ? <Row icon="person-outline" label="Open my profile" onPress={() => router.push(`/person/${me.id}`)} /> : null}
        {me ? (
          <Row
            icon="close-circle-outline"
            label="Nobody is me"
            hint={`${me.name} stays in your jar, just not as you`}
            onPress={() => updateSettings({ meId: null })}
            last
          />
        ) : null}
      </Card>

      <Card style={[ui.card, ui.section]}>
        <SwitchRow
          icon="happy-outline"
          label="Show me as “Me”"
          hint={
            showMeAsMe
              ? 'Notes you said show “Me”, and lists tag you. Your profile always says Me.'
              : 'Notes and lists show your name. Your profile still says Me.'
          }
          value={showMeAsMe}
          onChange={(v) => updateSettings({ showMeAsMe: v })}
          last
        />
      </Card>

      <PersonPicker
        visible={picking}
        title="Who are you?"
        selectedId={meId}
        onClose={() => setPicking(false)}
        onPick={(p) => {
          setPicking(false);
          updateSettings({ meId: p.id });
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  name: { fontSize: 18, fontWeight: '800', color: colors.ink },
});
