import React, { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg from 'react-native-svg';

import { fillOf, moodFor, POTION_COLORS } from '@/lib/jars';
import { colors, noteColors } from '@/lib/theme';
import type { JarKind, LidStyle, PotionColor, PotionShape } from '@/lib/types';

import { BULB_BOX, BulbArt, CorkArt, MoodFace, POTION_SHAPES, PotionArt } from './JarArt';

const BODY_W = 232;
const BODY_H = 268;
const LID_H = 30;
const NECK_H = 16;
/** Where the glass body starts, from the top of the jar (lid and neck overlap by 3 each). */
const BODY_TOP = LID_H + NECK_H - 6;
const NOTE_W = 46;
const NOTE_H = 31;
/** Enough rows of notes to reach the top of the body. */
const MAX_NOTES = 66;
const PER_ROW = 6;
const POTION_W = 240;

/** Stable pseudo-random number in [0, 1) so the pile looks the same on every render. */
function rand(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Notes drawn in a glass jar: follows how full it is, but a few notes always show as themselves. */
function drawnNotes(count: number, capacity: number): number {
  if (count <= 0) return 0;
  const byFill = Math.round(fillOf(count, capacity) * MAX_NOTES);
  return Math.min(count, MAX_NOTES, Math.max(byFill, Math.min(count, 4)));
}

export interface JarProps {
  kind: JarKind;
  count: number;
  capacity: number;
  /** -1..1, tilts the jar (native driver). */
  wobble: Animated.Value;
  /** -1..1, the same shake driven in JS, for the potion's liquid. */
  slosh: Animated.Value;
  /** 0 → 1 lid flies off, 1 → 2 it drops back. Only used when the jar is full. */
  lidPop: Animated.Value;
  lid: LidStyle;
  potionColor: PotionColor;
  potionShape: PotionShape;
}

/**
 * One of the jars on the Jar tab. The explicit jar is a corked potion; the rest are glass jars of notes.
 * Memoised: a jar only redraws when its own props change (e.g. the potion colour leaves the glass jars alone).
 */
export const Jar = React.memo(function Jar(props: JarProps) {
  return props.kind === 'explicit' ? <Potion {...props} /> : <GlassJar {...props} />;
});

// ---------------------------------------------------------------------------
// Glass jars: normal, jokes, facts
// ---------------------------------------------------------------------------

function GlassJar({ kind, count, capacity, wobble, lidPop, lid }: JarProps) {
  const shown = drawnNotes(count, capacity);
  const fill = fillOf(count, capacity);
  const full = count > 0 && count >= capacity;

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

  return (
    <Animated.View style={[styles.jar, { transform: [{ rotate: tilt }] }]}>
      <Animated.View
        style={{
          zIndex: 3,
          transform: [
            { translateY: lidPop.interpolate({ inputRange: [0, 1, 2], outputRange: [0, -80, 0] }) },
            { translateX: lidPop.interpolate({ inputRange: [0, 1, 2], outputRange: [0, -24, 0] }) },
            { rotate: lidPop.interpolate({ inputRange: [0, 1, 2], outputRange: ['0deg', '-38deg', '0deg'] }) },
          ],
        }}>
        <Lid style={lid} />
      </Animated.View>
      <View style={styles.neck} />
      <View style={styles.body}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: slosh }, { translateY: hop }] }]}>
          {notes.map((n, i) => (
            <View
              key={i}
              style={[styles.note, { left: n.left, bottom: n.bottom, backgroundColor: n.color, transform: [{ rotate: n.rotate }] }]}>
              <View style={styles.fold} />
              <View style={styles.scribble} />
              <View style={[styles.scribble, { width: 18 }]} />
            </View>
          ))}
        </Animated.View>
        <View style={styles.shine} />
        <View style={styles.shineSmall} />
        {count === 0 && kind === 'normal' ? <Text style={styles.empty}>empty</Text> : null}
      </View>

      {kind === 'jokes' ? (
        <View style={styles.label} pointerEvents="none">
          <MoodFace mood={moodFor(count, capacity)} size={78} />
        </View>
      ) : null}
      {kind === 'facts' ? (
        <View style={styles.label} pointerEvents="none">
          <View style={styles.bulb}>
            <BulbArt level={fill} />
          </View>
        </View>
      ) : null}

      {full ? <FlyingNotes pop={lidPop} top={BODY_TOP - 4} centerX={BODY_W / 2} colors={noteColors} /> : null}
    </Animated.View>
  );
}

function Lid({ style }: { style: LidStyle }) {
  return (
    <View style={styles.lid}>
      {style !== 'plain' ? (
        <View style={styles.grooves}>
          {Array.from({ length: 15 }, (_, i) => (
            <View key={i} style={styles.groove} />
          ))}
        </View>
      ) : null}
      {style === 'screw' ? <View style={styles.rim} /> : <View style={styles.lidBand} />}
      <View style={styles.lidShine} />
    </View>
  );
}

/** A few notes that burst out of a full jar when its lid pops. */
function FlyingNotes({ pop, top, centerX, colors: palette }: { pop: Animated.Value; top: number; centerX: number; colors: string[] }) {
  const opacity = pop.interpolate({ inputRange: [0, 0.15, 1, 1.5, 2], outputRange: [0, 1, 1, 0, 0] });
  return (
    <>
      {[-2, -1, 0, 1, 2].map((d, i) => (
        <Animated.View
          key={d}
          pointerEvents="none"
          style={[
            styles.flyNote,
            {
              left: centerX - 14,
              top,
              backgroundColor: palette[i % palette.length],
              opacity,
              transform: [
                { translateX: pop.interpolate({ inputRange: [0, 1, 2], outputRange: [0, d * 34, d * 40] }) },
                { translateY: pop.interpolate({ inputRange: [0, 1, 2], outputRange: [0, -70 - (2 - Math.abs(d)) * 18, -40] }) },
                { rotate: pop.interpolate({ inputRange: [0, 1, 2], outputRange: ['0deg', `${d * 35 + 10}deg`, `${d * 60}deg`] }) },
              ],
            },
          ]}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// The explicit potion
// ---------------------------------------------------------------------------

function Potion({ count, capacity, wobble, slosh, lidPop, potionColor, potionShape }: JarProps) {
  const [tip, setTip] = useState(0);
  useEffect(() => {
    const id = slosh.addListener(({ value }) => setTip(value));
    return () => slosh.removeListener(id);
  }, [slosh]);

  const fill = fillOf(count, capacity);
  const full = count > 0 && count >= capacity;
  const k = POTION_W / 200;
  const [bx, by, bw, bh] = POTION_SHAPES[potionShape].cork;
  const tilt = wobble.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] });
  const paper = POTION_COLORS[potionColor].paper;

  return (
    <Animated.View style={{ width: POTION_W, transform: [{ rotate: tilt }] }}>
      <PotionArt shape={potionShape} color={potionColor} fill={fill} slosh={tip} width={POTION_W} withCork={false} />
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: bx * k,
          top: by * k,
          width: bw * k,
          height: bh * k,
          transform: [
            { translateY: lidPop.interpolate({ inputRange: [0, 1, 2], outputRange: [0, -70, 0] }) },
            { translateX: lidPop.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 18, 0] }) },
            { rotate: lidPop.interpolate({ inputRange: [0, 1, 2], outputRange: ['0deg', '40deg', '0deg'] }) },
          ],
        }}>
        <Svg width={bw * k} height={bh * k} viewBox={`${bx} ${by} ${bw} ${bh}`}>
          <CorkArt shape={potionShape} />
        </Svg>
      </Animated.View>
      {full ? <FlyingNotes pop={lidPop} top={by * k + 10} centerX={POTION_W / 2} colors={[paper, '#FFFFFF', paper]} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  jar: { alignItems: 'center', width: BODY_W },
  lid: {
    width: 180,
    height: LID_H,
    borderRadius: 9,
    backgroundColor: colors.lid,
    borderWidth: 3,
    borderColor: colors.lidDark,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  lidBand: { height: 8, backgroundColor: colors.lidDark, opacity: 0.55 },
  grooves: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
  },
  groove: { width: 2, height: '100%', backgroundColor: colors.lidDark, opacity: 0.5 },
  rim: { height: 8, backgroundColor: colors.lidDark, borderTopWidth: 2, borderTopColor: '#D9A46B' },
  lidShine: { position: 'absolute', top: 3, left: 8, right: 8, height: 3, borderRadius: 2, backgroundColor: '#FFFFFF', opacity: 0.25 },
  neck: {
    width: 164,
    height: NECK_H,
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
  empty: {
    position: 'absolute',
    alignSelf: 'center',
    top: BODY_H / 2 - 16,
    fontSize: 16,
    fontWeight: '700',
    color: colors.glassEdge,
    letterSpacing: 1,
  },
  label: {
    position: 'absolute',
    top: BODY_TOP + 36,
    left: (BODY_W - 112) / 2,
    width: 112,
    height: 100,
    borderRadius: 10,
    backgroundColor: '#FFF8E8',
    borderWidth: 2,
    borderColor: colors.lidDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulb: {
    position: 'absolute',
    // Centre the bulb (about 80, 68 in its box) on the label; the rays spill past the label's edge.
    left: 56 - BULB_BOX.width / 2,
    top: 50 - 68,
  },
  flyNote: {
    position: 'absolute',
    width: 28,
    height: 19,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(43,34,51,0.2)',
  },
});
