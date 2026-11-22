import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PersonPicker } from '@/components/PersonPicker';
import { Row, ui, useGuard } from '@/components/SettingsKit';
import { Card, Chip, SectionTitle } from '@/components/ui';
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
  /** Which list the person picker adds to. Kept after it closes, so its title doesn't change while it slides away. */
  const [pickFor, setPickFor] = useState<'hide' | 'only'>('only');
  const openPicker = (which: 'hide' | 'only') => {
    setPickFor(which);
    setPicking(true);
  };

  const hiddenPeople = settings.jarHidden.map((id) => peopleById[id]).filter((p): p is Person => !!p);
  // Who is hidden is itself private: names only show when unlocked (or with no passcode).
  const showNames = !hasPasscode || unlocked || hiddenPeople.length === 0;
  const setHidden = (ids: string[]) => updateSettings({ jarHidden: ids });
  const onlyPeople = settings.jarOnly.map((id) => peopleById[id]).filter((p): p is Person => !!p);
  const setOnly = (ids: string[]) => updateSettings({ jarOnly: ids });

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <SectionTitle>Only these people</SectionTitle>
      <Card style={ui.card}>
        <Text style={ui.body}>
          {onlyPeople.length
            ? 'Only notes from these people come out of the jars: anything they said, told, or that is about them. Hidden people stay out either way.'
            : 'Everyone’s notes come out of the jars. Pick people here to only draw notes from them.'}
        </Text>
        {onlyPeople.length ? (
          <View style={[styles.list, ui.rowBorder]}>
            {onlyPeople.map((p) => (
              <Chip
                key={p.id}
                label={`${listName(p)}  ×`}
                color={p.color}
                selected
                onPress={() => setOnly(settings.jarOnly.filter((x) => x !== p.id))}
              />
            ))}
          </View>
        ) : null}
        <Row
          icon="person-add-outline"
          label={onlyPeople.length ? 'Add someone' : 'Choose people'}
          onPress={() => openPicker('only')}
          last={!onlyPeople.length}
        />
        {onlyPeople.length ? <Row icon="people-outline" label="Show everyone again" onPress={() => setOnly([])} last /> : null}
      </Card>

      <SectionTitle style={ui.section}>Hidden from the jars</SectionTitle>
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
          onPress={() => guarded(() => openPicker('hide'))}
          last
        />
      </Card>

      <PersonPicker
        visible={picking}
        title={pickFor === 'only' ? 'Only notes from…' : 'Hide from the jars'}
        allowCreate={false}
        onClose={() => setPicking(false)}
        onPick={(p) => {
          if (pickFor === 'only') {
            if (!settings.jarOnly.includes(p.id)) setOnly([...settings.jarOnly, p.id]);
          } else if (!settings.jarHidden.includes(p.id)) setHidden([...settings.jarHidden, p.id]);
          setPicking(false);
        }}
      />
      {modal}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 },
});
