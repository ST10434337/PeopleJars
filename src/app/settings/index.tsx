import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, Text } from 'react-native';

import { Row, ui, useGuard } from '@/components/SettingsKit';
import { Card } from '@/components/ui';
import { confirm } from '@/lib/confirm';
import { storageKind } from '@/lib/db';
import { countTypes } from '@/lib/query';
import { listJoin } from '@/lib/reading';
import { useActions, useData, useLock, useMe, useSettings } from '@/lib/store';

/** The settings menu: one row per area, each opening its own page. */
export default function SettingsHome() {
  const { allEntries, people, peopleById } = useData();
  const settings = useSettings();
  const { meId } = useMe();
  const me = meId ? peopleById[meId] : undefined;
  const { hasPasscode, unlocked } = useLock();
  const { eraseAll } = useActions();
  const { guarded, modal } = useGuard();
  const types = useMemo(() => countTypes(allEntries), [allEntries]);

  const extraJars = [settings.jokesJar && 'jokes', settings.factsJar && 'facts'].filter(Boolean).join(' and ');
  const hidden = settings.jarHidden.length;
  const only = settings.jarOnly.length;
  const waiting = [!settings.readShowWho && 'who', !settings.jarShowDate && 'the date', !settings.readShowContext && 'the context'].filter(
    (x): x is string => !!x,
  );
  const readingHint = waiting.length
    ? `${listJoin(waiting).replace(/^./, (c) => c.toUpperCase())} ${waiting.length === 1 ? 'waits' : 'wait'} for Reveal`
    : 'Everything shows straight away';
  const whoHint = [
    only ? `Only ${only === 1 ? '1 person' : `${only} people`}` : 'Everyone',
    hidden ? (hidden === 1 ? '1 hidden' : `${hidden} hidden`) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <Card style={ui.card}>
        <Row
          icon="person-circle-outline"
          label="This is me"
          hint={me ? `${me.name}${settings.showMeAsMe ? ' · shown as “Me”' : ''}` : 'Not set · pick which person is you'}
          onPress={() => router.push('/settings/me')}
        />
        <Row
          icon="phone-portrait-outline"
          label="Friends’ phones"
          hint={
            settings.friends.length === 0
              ? 'Remembered when you share with a friend'
              : settings.friends.length === 1
                ? '1 phone remembered'
                : `${settings.friends.length} phones remembered`
          }
          onPress={() => router.push('/settings/friends')}
          last
        />
      </Card>

      <Card style={[ui.card, ui.section]}>
        <Row
          icon="lock-closed-outline"
          label="Passcode lock"
          hint={hasPasscode ? (unlocked ? 'On · unlocked right now' : 'On · locked') : 'Off · [E] notes are visible'}
          onPress={() => router.push('/settings/passcode')}
        />
        <Row
          icon="flask-outline"
          label="Jars"
          hint={`What goes in${extraJars ? `, ${extraJars} jars` : ''}, colours and lids${settings.jarSizesUnlocked ? ', jar sizes' : ''}`}
          onPress={() => router.push('/settings/jars')}
        />
        <Row
          icon="eye-off-outline"
          label="Who’s in the jars"
          hint={whoHint}
          onPress={() => router.push('/settings/hidden')}
        />
        <Row
          icon="reader-outline"
          label="Reading notes"
          hint={readingHint}
          onPress={() => router.push('/settings/reading')}
          last
        />
      </Card>

      <Card style={[ui.card, ui.section]}>
        <Row
          icon="download-outline"
          label="Export and backup"
          hint="CSV for spreadsheets, backup file to restore"
          onPress={() => router.push('/settings/backup')}
        />
        <Row
          icon="copy-outline"
          label="Find duplicates"
          hint="Notes that look the same, to tidy up"
          onPress={() => router.push('/settings/duplicates')}
        />
        <Row icon="logo-whatsapp" label="Import" hint="From WhatsApp or a notepad" onPress={() => router.push('/import')} last />
      </Card>

      <Card style={[ui.card, ui.section]}>
        <Row
          icon="trash-outline"
          label="Erase everything"
          danger
          last
          onPress={() =>
            guarded(() =>
              confirm(
                'Erase everything?',
                `This deletes all ${allEntries.length} notes and ${people.length} people from this phone. It cannot be undone.`,
                'Erase',
                eraseAll,
              ),
            )
          }
        />
      </Card>

      <Text style={ui.about}>
        People Jars · {types.quotes} quotes · {types.jokes} jokes · {types.facts} facts · {people.length} people{'\n'}
        Saved on this device ({storageKind}). Nothing leaves it unless you export it.
      </Text>
      {modal}
    </ScrollView>
  );
}
