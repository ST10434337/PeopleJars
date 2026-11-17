import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { colors, noteColors } from '@/lib/theme';

const BODY_W = 232;
const BODY_H = 268;
const NOTE_W = 46;
const NOTE_H = 31;
const MAX_NOTES = 54;
const PER_ROW = 6;

/** Stable pseudo-random number in [0, 1) so the pile looks the same on every render. */
function rand(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const POISON = {
  lid: '#3B2346',
  lidDark: '#22122B',
  glass: 'rgba(196, 170, 222, 0.30)',
  glassEdge: 'rgba(98, 62, 130, 0.85)',
  liquid: 'rgba(118, 52, 160, 0.82)',
  surface: 'rgba(176, 120, 222, 0.95)',
};

/**
 * A glass jar of folded paper notes, drawn with plain views.
 * `wobble` runs -1..1 and tilts the jar; the notes lag behind it a little.
 * The "explicit" jar is dark-lidded, holds purple liquid that rises with the
 * number of notes, and has a skull-and-crossbones label.
 */
export function Jar({
  count,
  wobble,
  variant = 'normal',
}: {
  count: number;
  wobble: Animated.Value;
  variant?: 'normal' | 'explicit';
}) {
  const poison = variant === 'explicit';
  const shown = Math.min(count, poison ? 24 : MAX_NOTES);
  // How full the liquid is (0..1 of the body height).
  const level = count === 0 ? 0.1 : Math.min(0.84, 0.3 + count * 0.025);

  const notes = useMemo(
    () =>
      Array.from({ length: shown }, (_, i) => {
        const row = Math.floor(i / PER_ROW);
        const col = i % PER_ROW;
        const spread = (BODY_W - 24 - NOTE_W) / (PER_ROW - 1);
        return {
          left: 8 + col * spread + (rand(i, 1) - 0.5) * 16 + (row % 2 ? 9 : 0),
          bottom: 6 + row * 23 + (rand(i, 2) - 0.5) * 10,
          rotate: `${Math.round((rand(i, 3) - 0.5) * 64)}deg`,
          color: noteColors[Math.floor(rand(i, 4) * noteColors.length)],
        };
      }),
    [shown],
  );

  const tilt = wobble.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] });
  const slosh = wobble.interpolate({ inputRange: [-1, 1], outputRange: [10, -10] });
  const hop = wobble.interpolate({ inputRange: [-1, 0, 1], outputRange: [-8, 0, -8] });

  // The liquid leans against the tilt so its surface stays roughly level.
  const counterTilt = wobble.interpolate({ inputRange: [-1, 1], outputRange: ['7deg', '-7deg'] });
  const liquidH = Math.round(BODY_H * level);

  return (
    <Animated.View style={[styles.jar, { transform: [{ rotate: tilt }] }]}>
      <View style={[styles.lid, poison && { backgroundColor: POISON.lid, borderColor: POISON.lidDark }]}>
        <View style={[styles.lidBand, poison && { backgroundColor: POISON.lidDark }]} />
      </View>
      <View style={[styles.neck, poison && { backgroundColor: POISON.glass, borderColor: POISON.glassEdge }]} />
      <View style={[styles.body, poison && { backgroundColor: POISON.glass, borderColor: POISON.glassEdge }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: slosh }, { translateY: hop }] }]}>
          {notes.map((n, i) => (
            <View
              key={i}
              style={[
                styles.note,
                { left: n.left, bottom: n.bottom, backgroundColor: n.color, transform: [{ rotate: n.rotate }] },
              ]}>
              <View style={styles.fold} />
              <View style={styles.scribble} />
              <View style={[styles.scribble, { width: 18 }]} />
            </View>
          ))}
        </Animated.View>
        {poison ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.liquid,
              { height: liquidH + 40, bottom: -40, transform: [{ translateX: slosh }, { rotate: counterTilt }] },
            ]}>
            <View style={styles.surface} />
            <View style={[styles.bubble, { left: 70, top: 26, width: 9, height: 9 }]} />
            <View style={[styles.bubble, { left: 150, top: 48, width: 6, height: 6 }]} />
            <View style={[styles.bubble, { left: 110, top: 70, width: 5, height: 5 }]} />
          </Animated.View>
        ) : null}
        <View style={styles.shine} />
        <View style={styles.shineSmall} />
        {poison ? (
          <View style={styles.label} pointerEvents="none">
            <View style={[styles.bone, { transform: [{ rotate: '40deg' }] }]} />
            <View style={[styles.bone, { transform: [{ rotate: '-40deg' }] }]} />
            <Ionicons name="skull" size={40} color={POISON.lidDark} />
          </View>
        ) : null}
        {count === 0 && !poison ? <Text style={styles.empty}>empty</Text> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  jar: { alignItems: 'center' },
  lid: {
    width: 180,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.lid,
    borderWidth: 3,
    borderColor: colors.lidDark,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    zIndex: 2,
  },
  lidBand: { height: 8, backgroundColor: colors.lidDark, opacity: 0.55 },
  neck: {
    width: 164,
    height: 16,
    marginTop: -3,
    backgroundColor: colors.glass,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderColor: colors.glassEdge,
    zIndex: 1,
  },
  body: {
    width: BODY_W,
    height: BODY_H,
    marginTop: -3,
    borderWidth: 4,
    borderColor: colors.glassEdge,
    backgroundColor: colors.glass,
    borderTopLeftRadius: 44,
    borderTopRightRadius: 44,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: 'hidden',
  },
  note: {
    position: 'absolute',
    width: NOTE_W,
    height: NOTE_H,
    borderRadius: 3,
    paddingTop: 7,
    paddingLeft: 6,
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(43,34,51,0.14)',
  },
  fold: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: NOTE_W / 2,
    width: 1,
    backgroundColor: 'rgba(43,34,51,0.12)',
  },
  scribble: { height: 2, width: 28, borderRadius: 1, backgroundColor: 'rgba(43,34,51,0.28)' },
  shine: {
    position: 'absolute',
    left: 14,
    top: 34,
    width: 12,
    height: 120,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  shineSmall: {
    position: 'absolute',
    left: 15,
    top: 166,
    width: 10,
    height: 22,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  liquid: {
    position: 'absolute',
    left: -30,
    right: -30,
    backgroundColor: POISON.liquid,
  },
  surface: { height: 8, backgroundColor: POISON.surface },
  bubble: { position: 'absolute', borderRadius: 6, backgroundColor: 'rgba(235, 210, 255, 0.55)' },
  label: {
    position: 'absolute',
    alignSelf: 'center',
    top: 78,
    width: 112,
    height: 92,
    borderRadius: 10,
    backgroundColor: '#F4EBDC',
    borderWidth: 2,
    borderColor: POISON.lidDark,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-3deg' }],
  },
  bone: {
    position: 'absolute',
    width: 86,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#B3261E',
  },
  empty: {
    position: 'absolute',
    alignSelf: 'center',
    top: BODY_H / 2 - 16,
    fontSize: 16,
    fontWeight: '700',
    color: colors.glassEdge,
    letterSpacing: 1,
  },
});
