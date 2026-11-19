import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { useActions, useLock } from '@/lib/store';
import { colors } from '@/lib/theme';

import { PasscodeModal } from './PasscodeModal';
import { IconButton } from './ui';

/** Lock toggle (only once a passcode exists) and the settings cog. */
export function HeaderActions() {
  const { hasPasscode, unlocked } = useLock();
  const { lock } = useActions();
  const [asking, setAsking] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 10 }}>
      {hasPasscode ? (
        <IconButton
          name={unlocked ? 'lock-open-outline' : 'lock-closed-outline'}
          color={unlocked ? colors.explicit : colors.ink}
          label={unlocked ? 'Lock private notes' : 'Unlock private notes'}
          onPress={() => (unlocked ? lock() : setAsking(true))}
        />
      ) : null}
      <IconButton name="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
      <PasscodeModal visible={asking} mode="unlock" onClose={() => setAsking(false)} />
    </View>
  );
}
