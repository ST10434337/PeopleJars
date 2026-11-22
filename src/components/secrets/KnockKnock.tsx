import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/lib/theme';

import { Jar } from '../Jar';

const NATIVE = Platform.OS !== 'web';
/** The jar is drawn at full size, then shrunk. */
const SCALE = 0.42;
const BOX_W = 240 * SCALE;
const BOX_H = 320 * SCALE;

/** A joke that starts (or has anywhere) "knock knock", however it's written. */
export const KNOCK_KNOCK = /knock[\s,.!…-]*knock/i;

/**
 * The "Who's There?" Easter egg: a little jar pops up, two knocks come from
 * inside it, then it asks "Who's there?". Plays once when mounted, then calls onDone.
 */
export function KnockKnock({ onDone }: { onDone: () => void }) {
  const [a] = useState(() => ({
    pop: new Animated.Value(0),
    wobble: new Animated.Value(0),
    still: new Animated.Value(0),
    ask: new Animated.Value(0),
  }));
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const knock = () =>
      Animated.sequence([
        Animated.timing(a.wobble, { toValue: 0.5, duration: 60, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(a.wobble, { toValue: 0, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      ]);
    const run = Animated.sequence([
      Animated.spring(a.pop, { toValue: 1, friction: 6, tension: 80, useNativeDriver: NATIVE }),
      Animated.delay(350),
      knock(),
      Animated.delay(140),
      knock(),
      Animated.delay(450),
      Animated.timing(a.ask, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2)), useNativeDriver: NATIVE }),
      Animated.delay(1800),
      Animated.timing(a.pop, { toValue: 0, duration: 260, useNativeDriver: NATIVE }),
    ]);
    run.start(() => done.current());
    // The knocks are felt as well as seen.
    const timers = [850, 1190].map((ms) =>
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}), ms),
    );
    return () => {
      run.stop();
      timers.forEach(clearTimeout);
    };
  }, [a]);

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <Animated.View
        style={[
          styles.stage,
          {
            opacity: a.pop,
            transform: [{ translateY: a.pop.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }, { scale: a.pop }],
          },
        ]}
        accessibilityLiveRegion="polite"
        accessibilityLabel="Knock knock. Who's there?">
        <Animated.View style={[styles.bubble, { opacity: a.ask, transform: [{ scale: a.ask }] }]}>
          <Text style={styles.bubbleText}>Who’s there?</Text>
        </Animated.View>
        <View style={styles.jarBox}>
          <View style={styles.jarScaled}>
            <Jar
              kind="normal"
              count={14}
              capacity={200}
              wobble={a.wobble}
              slosh={a.still}
              lidPop={a.still}
              lid="plain"
              potionColor="purple"
              potionShape="bottle"
            />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  stage: {
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 28,
    paddingTop: 16,
    paddingBottom: 20,
    gap: 6,
    shadowColor: '#2B2233',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  bubble: {
    backgroundColor: colors.accentSoft,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  bubbleText: { fontSize: 17, fontWeight: '800', color: colors.accent },
  jarBox: { width: BOX_W, height: BOX_H, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  jarScaled: { transform: [{ scale: SCALE }] },
});
