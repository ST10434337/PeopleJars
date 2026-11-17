import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useStore } from '@/lib/store';
import { colors, space } from '@/lib/theme';

const LENGTH = 4;

type Mode = 'unlock' | 'set' | 'change' | 'remove';
type Step = 'current' | 'new' | 'confirm';

/**
 * 4-digit passcode pad.
 *  unlock: enter the passcode to reveal explicit quotes.
 *  set:    choose a passcode, then confirm it.
 *  change: enter the current one, then choose and confirm a new one.
 *  remove: enter the current one to switch the lock off.
 */
export function PasscodeModal({
  visible,
  mode,
  onClose,
  onDone,
}: {
  visible: boolean;
  mode: Mode;
  onClose: () => void;
  onDone?: () => void;
}) {
  const { unlock, checkPasscode, setPasscode, removePasscode } = useStore();
  const [step, setStep] = useState<Step>('current');
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setStep(mode === 'set' ? 'new' : 'current');
    setPin('');
    setFirst('');
    setError('');
    setBusy(false);
  }, [visible, mode]);

  const heading =
    step === 'current'
      ? mode === 'unlock'
        ? 'Enter passcode'
        : 'Enter current passcode'
      : step === 'new'
        ? 'Choose a 4-digit passcode'
        : 'Enter it again to confirm';

  const sub =
    mode === 'unlock'
      ? 'Unlocks notes marked [E] (and facts, if they are locked).'
      : mode === 'remove'
        ? 'Locked notes will no longer be hidden.'
        : 'Notes marked [E] stay hidden until this is entered.';

  const submit = async (code: string) => {
    setBusy(true);
    try {
      if (step === 'current') {
        if (mode === 'unlock') {
          if (await unlock(code)) {
            onDone?.();
            onClose();
            return;
          }
          setError('Wrong passcode');
        } else if (await checkPasscode(code)) {
          if (mode === 'remove') {
            removePasscode();
            onDone?.();
            onClose();
            return;
          }
          setStep('new');
          setError('');
        } else {
          setError('Wrong passcode');
        }
      } else if (step === 'new') {
        setFirst(code);
        setStep('confirm');
        setError('');
      } else if (code === first) {
        await setPasscode(code);
        onDone?.();
        onClose();
        return;
      } else {
        setStep('new');
        setFirst('');
        setError('Those did not match. Try again.');
      }
      setPin('');
    } catch {
      setError('Something went wrong. Try again.');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const press = (digit: string) => {
    if (busy || pin.length >= LENGTH) return;
    const next = pin + digit;
    setPin(next);
    if (error) setError('');
    if (next.length === LENGTH) void submit(next);
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Pressable style={styles.close} onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel">
            <Ionicons name="close" size={24} color={colors.sub} />
          </Pressable>
          <Ionicons name="lock-closed" size={28} color={colors.accent} />
          <Text style={styles.heading}>{heading}</Text>
          <Text style={styles.sub}>{sub}</Text>
          <View style={styles.dots} accessibilityLabel={`${pin.length} of ${LENGTH} digits entered`}>
            {Array.from({ length: LENGTH }, (_, i) => (
              <View key={i} style={[styles.dot, i < pin.length && styles.dotOn]} />
            ))}
          </View>
          <Text style={styles.error}>{error || ' '}</Text>
          <View style={styles.pad}>
            {keys.map((k, i) => {
              if (k === '') return <View key={i} style={styles.key} />;
              if (k === 'del') {
                return (
                  <Pressable
                    key={i}
                    style={styles.key}
                    onPress={() => setPin((p) => p.slice(0, -1))}
                    accessibilityRole="button"
                    accessibilityLabel="Delete digit">
                    <Ionicons name="backspace-outline" size={26} color={colors.ink} />
                  </Pressable>
                );
              }
              return (
                <Pressable
                  key={i}
                  style={({ pressed }) => [styles.key, styles.keyDigit, pressed && { backgroundColor: colors.accentSoft }]}
                  onPress={() => press(k)}
                  accessibilityRole="button"
                  accessibilityLabel={k}>
                  <Text style={styles.keyText}>{k}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(43,34,51,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
  },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 24,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  close: { position: 'absolute', top: 14, right: 14, zIndex: 1 },
  heading: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 10, textAlign: 'center' },
  sub: { fontSize: 13, color: colors.sub, marginTop: 4, textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 16, marginTop: 22 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.faint },
  dotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  error: { color: colors.explicit, fontSize: 13, fontWeight: '600', marginTop: 10, minHeight: 18 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', width: 252, marginTop: 6 },
  key: { width: 84, height: 66, alignItems: 'center', justifyContent: 'center' },
  keyDigit: { borderRadius: 33 },
  keyText: { fontSize: 26, fontWeight: '600', color: colors.ink },
});
