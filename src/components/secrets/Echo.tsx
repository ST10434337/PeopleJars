import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { colors } from '@/lib/theme';

const NATIVE = Platform.OS !== 'web';

/** Each echo is quieter, smaller and drifts a little further off. */
const WORDS = [
  { text: 'Hello?', size: 20, x: 0, peak: 1 },
  { text: 'hello?', size: 16, x: 34, peak: 0.6 },
  { text: '…hello?', size: 13, x: -30, peak: 0.35 },
];

/**
 * The "Hello?" Easter egg: a speech bubble rises out of the jar, then two
 * fainter echoes. Plays once when mounted, then calls onDone.
 */
export function Echo({ onDone }: { onDone: () => void }) {
  const [values] = useState(() => WORDS.map(() => new Animated.Value(0)));
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const run = Animated.stagger(
      600,
      values.map((v) => Animated.timing(v, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE })),
    );
    run.start(() => done.current());
    return () => run.stop();
  }, [values]);

  return (
    <View pointerEvents="none" style={styles.wrap} accessibilityLiveRegion="polite" accessibilityLabel="Hello? hello? hello?">
      {WORDS.map((w, i) => {
        const v = values[i];
        const style = {
          opacity: v.interpolate({ inputRange: [0, 0.15, 0.65, 1], outputRange: [0, w.peak, w.peak * 0.7, 0] }),
          transform: [
            { translateX: w.x },
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [60, -50 - i * 14] }) },
            { scale: v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.6, 1, 1.05] }) },
          ],
        };
        return i === 0 ? (
          <Animated.View key={w.text} style={[styles.bubble, style]}>
            <Animated.Text style={[styles.word, { fontSize: w.size }]}>{w.text}</Animated.Text>
          </Animated.View>
        ) : (
          <Animated.Text key={w.text} style={[styles.word, styles.echo, { fontSize: w.size }, style]}>
            {w.text}
          </Animated.Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  bubble: {
    position: 'absolute',
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  word: { fontWeight: '800', color: colors.ink },
  echo: { position: 'absolute', fontStyle: 'italic', color: colors.sub },
});
