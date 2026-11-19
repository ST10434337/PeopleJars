import React, { useMemo } from 'react';
import { ScrollView, Text } from 'react-native';

import { Row, ui, useGuard } from '@/components/SettingsKit';
import { Card } from '@/components/ui';
import { isLockable } from '@/lib/model';
import { useActions, useData, useLock } from '@/lib/store';

export default function PasscodeSettings() {
  const { allEntries } = useData();
  const { hasPasscode, unlocked } = useLock();
  const { lock } = useActions();
  const { ask, modal } = useGuard();
  const lockedCount = useMemo(() => allEntries.filter(isLockable).length, [allEntries]);

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <Card style={ui.card}>
        <Text style={ui.body}>
          {hasPasscode
            ? unlocked
              ? `Unlocked. ${lockedCount} locked ${lockedCount === 1 ? 'note is' : 'notes are'} showing. They lock again when you leave the app.`
              : `Locked. ${lockedCount} ${lockedCount === 1 ? 'note is' : 'notes are'} hidden everywhere, including the jars.`
            : 'No passcode set, so notes marked [E] are visible to anyone holding your phone. Set one to hide them.'}
        </Text>
        {!hasPasscode ? <Row icon="lock-closed-outline" label="Set passcode" onPress={() => ask('set')} last /> : null}
        {hasPasscode && !unlocked ? <Row icon="lock-open-outline" label="Unlock now" onPress={() => ask('unlock')} /> : null}
        {hasPasscode && unlocked ? <Row icon="lock-closed-outline" label="Lock now" onPress={lock} /> : null}
        {hasPasscode ? <Row icon="key-outline" label="Reset passcode" hint="Needs the current one" onPress={() => ask('change')} /> : null}
        {hasPasscode ? <Row icon="close-circle-outline" label="Remove passcode" onPress={() => ask('remove')} last /> : null}
      </Card>
      <Text style={ui.about}>
        Any note marked [E] (quote, joke or fact) is locked. There is no &quot;forgot passcode&quot;, so keep a backup.
      </Text>
      {modal}
    </ScrollView>
  );
}
