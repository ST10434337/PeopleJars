import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useHeaderHeight } from 'expo-router/react-navigation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { EntryEditor } from '@/components/EntryEditor';
import { KNOCK_KNOCK, KnockKnock } from '@/components/secrets/KnockKnock';
import { TYPE_LABEL } from '@/lib/model';
import { newDraft, useActions } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { EntryType } from '@/lib/types';
import { useSecrets } from '@/lib/useSecrets';

export default function LogScreen() {
  const { addEntry } = useActions();
  const headerHeight = useHeaderHeight();
  const [formKey, setFormKey] = useState(0);
  const [saved, setSaved] = useState<{ at: number; type: EntryType } | null>(null);
  /** The "Who's There?" secret playing, keyed so another knock-knock joke plays it again. */
  const [knock, setKnock] = useState<number | null>(null);
  const { find } = useSecrets();
  // The next empty form keeps the type just used, so logging several jokes in a row is quick.
  const lastType = useRef<EntryType>('quote');
  const initial = useMemo(() => newDraft(lastType.current), [formKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (saved == null) return;
    const t = setTimeout(() => setSaved(null), 2600);
    return () => clearTimeout(t);
  }, [saved]);

  return (
    <View style={{ flex: 1 }}>
      <EntryEditor
        initial={initial}
        resetKey={formKey}
        submitLabel="Put it in the jar"
        keyboardOffset={headerHeight}
        onSubmit={(draft) => {
          addEntry(draft);
          lastType.current = draft.type;
          setFormKey((k) => k + 1);
          setSaved({ at: Date.now(), type: draft.type });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          if (draft.type === 'joke' && KNOCK_KNOCK.test(draft.lines.map((l) => l.text).join(' '))) {
            setKnock(Date.now());
            // The pop-up waits until the jar has asked who's there.
            find('knock', 3700);
          }
        }}
        header={
          saved != null ? (
            <View style={styles.saved} accessibilityLiveRegion="polite">
              <Ionicons name="checkmark-circle" size={20} color={colors.good} />
              <Text style={styles.savedText}>{TYPE_LABEL[saved.type]} saved. It's in the jar.</Text>
            </View>
          ) : null
        }
      />
      {knock != null ? <KnockKnock key={knock} onDone={() => setKnock(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  saved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E3F4EC',
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: space.lg,
  },
  savedText: { color: colors.good, fontWeight: '700', fontSize: 15 },
});
