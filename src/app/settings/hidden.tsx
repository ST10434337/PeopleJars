import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PersonPicker } from '@/components/PersonPicker';
import { Row, ui, useGuard } from '@/components/SettingsKit';
import { Card, Chip } from '@/components/ui';
import { useListName } from '@/lib/me';
import { useActions, useData, useLock, useSettings } from '@/lib/store';
import { colors } from '@/lib/theme';
import { Person } from '@/lib/types';

export default function HiddenSettings() {
  const { peopleById } = useData();
  const listName = useListName();
  const settings = useSettings();
  const { hasPasscode, unlocked } = useLock();
  const { updateSettings } = useActions();
  const { guarded, modal } = useGuard();
  const [picking, setPicking] = useState(false);

  const hiddenPeople = settings.jarHidden.map((id) => peopleById[id]).filter((p): p is Person => !!p);
  // Who is hidden is itself private: names only show when unlocked (or with no passcode).
  const showNames = !hasPasscode || unlocked || hiddenPeople.length === 0;
  const setHidden = (ids: string[]) => updateSettings({ jarHidden: ids });

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <Card style={ui.card}>
        <Text style={ui.body}>
          Notes from hidden people never come out of any jar: anything they said, told, or that is about them. They still
          show in Search, Stats and their profile.
        </Text>
        {showNames ? (
          hiddenPeople.length ? (
            <View style={[styles.list, ui.rowBorder]}>
              {hiddenPeople.map((p) => (
                <Chip
                  key={p.id}
                  label={`${listName(p)}  ×`}
                  color={p.color}
                  selected
                  onPress={() => guarded(() => setHidden(settings.jarHidden.filter((x) => x !== p.id)))}
                />
              ))}
            </View>
          ) : null
        ) : (
          <View style={[ui.row, ui.rowBorder]}>
            <Ionicons name="eye-off-outline" size={20} color={colors.accent} />
            <Text style={[ui.rowHint, { flex: 1, marginTop: 0 }]}>
              {hiddenPeople.length === 1 ? '1 person is hidden.' : `${hiddenPeople.length} people are hidden.`} Unlock to see
              or change who.
            </Text>
          </View>
        )}
        <Row
          icon="person-remove-outline"
          label="Hide a person from the jars"
          hint={hasPasscode ? 'Needs the passcode' : undefined}
          onPress={() => guarded(() => setPicking(true))}
          last
        />
      </Card>

      <PersonPicker
        visible={picking}
        title="Hide from the jars"
        allowCreate={false}
        onClose={() => setPicking(false)}
        onPick={(p) => {
          setPicking(false);
          if (!settings.jarHidden.includes(p.id)) setHidden([...settings.jarHidden, p.id]);
        }}
      />
      {modal}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 },
});
