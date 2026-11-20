import React, { useState } from 'react';
import { View } from 'react-native';

import { useActions, useLock } from '@/lib/store';
import { colors } from '@/lib/theme';

import { PasscodeModal } from './PasscodeModal';
import { IconButton } from './ui';

/** The lock toggle, once a passcode exists. (Settings now lives on the Profile tab.) */
export function HeaderActions() {
  const { hasPasscode, unlocked } = useLock();
  const { lock } = useActions();
  const [asking, setAsking] = useState(false);
  if (!hasPasscode) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 10 }}>
      <IconButton
        name={unlocked ? 'lock-open-outline' : 'lock-closed-outline'}
        color={unlocked ? colors.explicit : colors.ink}
        label={unlocked ? 'Lock private notes' : 'Unlock private notes'}
        onPress={() => (unlocked ? lock() : setAsking(true))}
      />
      <PasscodeModal visible={asking} mode="unlock" onClose={() => setAsking(false)} />
    </View>
  );
}
