import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { onSecretFound, SecretFoundEvent } from '@/lib/secrets';
import { colors, space } from '@/lib/theme';

import { Button } from '../ui';

/**
 * "Secret found" pop-up, shown the first time any secret is found, wherever
 * you are in the app. Mounted once, at the root.
 */
export function SecretFound() {
  const [event, setEvent] = useState<SecretFoundEvent | null>(null);

  useEffect(
    () =>
      onSecretFound((e) => {
        setEvent(e);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }),
    [],
  );

  const close = () => setEvent(null);
  const open = () => {
    setEvent(null);
    router.push('/secrets');
  };

  return (
    <Modal visible={event !== null} animationType="fade" transparent onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
        {event ? (
          <View style={styles.card} accessibilityLiveRegion="polite">
            <View style={styles.badge}>
              <Ionicons name={event.secret.icon} size={30} color={colors.accent} />
            </View>
            <Text style={styles.kicker}>SECRET FOUND</Text>
            <Text style={styles.name}>{event.secret.name}</Text>
            <Text style={styles.body}>
              {event.first
                ? 'You found your first secret. A secret cabinet has appeared on your Profile to keep it in.'
                : 'It’s in your secret cabinet now.'}
            </Text>
            <Button label="Open the secret cabinet" icon="key-outline" onPress={open} style={{ alignSelf: 'stretch' }} />
            <Button label="Nice" variant="ghost" onPress={close} style={{ alignSelf: 'stretch' }} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(43,34,51,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: space.lg,
    paddingTop: space.xl,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: space.sm,
  },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  kicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1, color: colors.accent },
  name: { fontSize: 24, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  body: { fontSize: 14.5, color: colors.sub, textAlign: 'center', lineHeight: 20, marginBottom: space.sm },
});
