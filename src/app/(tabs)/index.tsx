import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { Accelerometer } from 'expo-sensors';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { Jar } from '@/components/Jar';
import { NotePaper, RevealPartsButton } from '@/components/NotePaper';
import { PasscodeModal } from '@/components/PasscodeModal';
import { Echo } from '@/components/secrets/Echo';
import { Button } from '@/components/ui';
import { JAR_TITLE, jarCapacity, jarKinds, jarPool, JarPool, POTION_COLORS, UNLOCK_AT } from '@/lib/jars';
import { countTypes } from '@/lib/query';
import { hiddenParts, paperColor, setViewerDeck } from '@/lib/reading';
import { useActions, useData, useLock, useSettings } from '@/lib/store';
import { colors, noteColors, space } from '@/lib/theme';
import { Entry, JarKind } from '@/lib/types';
import { useSecrets } from '@/lib/useSecrets';

const NATIVE = Platform.OS !== 'web';
/** Total acceleration, in g, that counts as a shake (resting is about 1). */
const SHAKE_G = 1.8;
const ALL_KINDS: JarKind[] = ['normal', 'jokes', 'facts', 'explicit'];
/** The "Hello?" secret: this many taps on a jar, each within TAP_GAP_MS of the last. */
const HELLO_TAPS = 7;
const TAP_GAP_MS = 1500;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The wobble a shake gives a jar, as -1..1 steps: [value, ms]. */
const SWINGS: [number, number][] = [
  [1, 70],
  [-1, 110],
  [0.8, 110],
  [-0.7, 110],
  [0.4, 100],
  [0, 90],
];

export default function JarScreen() {
  const { loaded, entries, people, hiddenCount } = useData();
  const { hasPasscode, unlocked } = useLock();
  const settings = useSettings();
  const { updateSettings } = useActions();
  const { width } = useWindowDimensions();
  const [picked, setPicked] = useState<Entry | null>(null);
  /** The joke's punchline in the pop-up. */
  const [revealed, setRevealed] = useState(false);
  /** Whatever Settings → Reading notes keeps for Reveal (the context, by default). */
  const [shown, setShown] = useState(false);
  /** Which jar the note in the pop-up came from, so the viewer can keep drawing from it. */
  const pickedFrom = useRef<JarKind>('normal');
  const [paper, setPaper] = useState(noteColors[0]);
  const [unlocking, setUnlocking] = useState(false);
  /** The jar you are looking at, by name, so jars appearing or disappearing never mix up the pages. */
  const [selected, setSelected] = useState<JarKind>('normal');
  const [anim] = useState(() => ({
    wobble: Object.fromEntries(ALL_KINDS.map((k) => [k, new Animated.Value(0)])) as Record<JarKind, Animated.Value>,
    lidPop: Object.fromEntries(ALL_KINDS.map((k) => [k, new Animated.Value(0)])) as Record<JarKind, Animated.Value>,
    /** JS-driven twin of the potion's wobble, for its liquid (drawn in SVG). */
    slosh: new Animated.Value(0),
    pop: new Animated.Value(0),
  }));
  const busy = useRef(false);
  const lastId = useRef<string | null>(null);
  const { find } = useSecrets();
  /** The "Hello?" echo playing over a jar, if any. */
  const [echo, setEcho] = useState<{ kind: JarKind; key: number } | null>(null);
  const taps = useRef<{ kind: JarKind; n: number; last: number }>({ kind: 'normal', n: 0, last: 0 });
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // [E] notes are visible when there is no passcode, or once it has been entered.
  const explicitOpen = !hasPasscode || unlocked;
  const kinds = useMemo(() => jarKinds(settings, explicitOpen), [settings, explicitOpen]);

  // The jar you were on went away (locked, or switched off in Settings): go back to the normal jar.
  if (!kinds.includes(selected)) setSelected('normal');
  const page = Math.max(0, kinds.indexOf(selected));
  const current = kinds[page];

  // Keep the picture lined up with the dots whenever jars come or go, or the screen changes size.
  const pageRef = useRef(page);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);
  const kindsKey = kinds.join(',');
  useEffect(() => {
    pager.current?.scrollTo({ x: pageRef.current * width, animated: false });
  }, [kindsKey, width]);

  const pools = useMemo(
    () => Object.fromEntries(ALL_KINDS.map((k) => [k, jarPool(k, entries, settings)])) as Record<JarKind, JarPool>,
    [entries, settings],
  );
  const caps = useMemo(
    () => Object.fromEntries(ALL_KINDS.map((k) => [k, jarCapacity(k, settings)])) as Record<JarKind, number>,
    [settings],
  );
  const potionShape = settings.jarSizesUnlocked ? settings.potionShape : 'bottle';

  const goTo = (i: number) => {
    const k = kinds[Math.max(0, Math.min(kinds.length - 1, i))];
    setSelected(k);
    pager.current?.scrollTo({ x: kinds.indexOf(k) * width, animated: true });
  };

  const onPaged = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
    const k = kinds[Math.max(0, Math.min(kinds.length - 1, i))];
    if (k !== selected) setSelected(k);
  };

  /** The wobble a jar does when it's shaken or tapped. The potion's liquid sloshes along with it. */
  const swingJar = useCallback(
    (kind: JarKind) => {
      const swings = (value: Animated.Value, nativeDriver: boolean) =>
        Animated.sequence(
          SWINGS.map(([to, ms]) =>
            Animated.timing(value, { toValue: to, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: nativeDriver }),
          ),
        );
      swings(anim.wobble[kind], NATIVE).start();
      if (kind === 'explicit') swings(anim.slosh, false).start();
    },
    [anim],
  );

  const shake = useCallback(
    (kind: JarKind) => {
      if (busy.current) return;
      busy.current = true;
      setPicked(null);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      const notes = pools[kind].notes;
      const full = notes.length > 0 && notes.length >= caps[kind];

      const draw = () => {
        busy.current = false;
        if (notes.length === 0) return;
        let pool = notes;
        if (notes.length > 1 && lastId.current) pool = notes.filter((e) => e.id !== lastId.current);
        const entry = pool[Math.floor(Math.random() * pool.length)];
        lastId.current = entry.id;
        // Each note always comes out on the same colour paper, the same as in the note viewer.
        setPaper(kind === 'explicit' ? POTION_COLORS[settings.potionColor].paper : paperColor(entry, { potionColor: settings.potionColor }));
        setRevealed(false);
        setShown(false);
        pickedFrom.current = kind;
        setPicked(entry);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      };

      swingJar(kind);

      if (full) {
        // A full jar can't hold it in: the lid shoots off, some notes fly out, and the note pops up
        // just as the lid drops back on, rather than after everything has settled.
        const lid = anim.lidPop[kind];
        lid.setValue(0);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        Animated.sequence([
          Animated.delay(80),
          Animated.timing(lid, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }),
          Animated.delay(140),
          Animated.timing(lid, { toValue: 2, duration: 300, easing: Easing.bounce, useNativeDriver: NATIVE }),
        ]).start(() => lid.setValue(0));
        setTimeout(draw, 80 + 220 + 140 + 190);
      } else {
        // Pop the note during the last little wobble (the shake takes about 590 ms).
        setTimeout(draw, 490);
      }
    },
    [pools, caps, anim, swingJar, settings.potionColor],
  );

  /**
   * Tapping a jar wobbles it, just like shaking it, but doesn't draw a note.
   * Tap it 7 times quickly and something inside answers (the "Hello?" secret).
   */
  const tapJar = useCallback(
    (kind: JarKind) => {
      // While a shake is drawing a note, its own wobble is playing.
      if (!busy.current) {
        swingJar(kind);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
      const now = Date.now();
      const t = taps.current;
      t.n = t.kind === kind && now - t.last < TAP_GAP_MS ? t.n + 1 : 1;
      t.kind = kind;
      t.last = now;
      if (t.n < HELLO_TAPS) return;
      t.n = 0;
      setEcho({ kind, key: now });
      // The pop-up waits until the echoes have faded.
      find('hello', 2800);
    },
    [swingJar, find],
  );

  // Keep the latest `shake` and jar reachable from the sensor listener without resubscribing.
  const shakeRef = useRef(() => shake(current));
  useEffect(() => {
    shakeRef.current = () => shake(current);
  }, [shake, current]);

  useEffect(() => {
    if (!picked) return;
    anim.pop.setValue(0);
    Animated.spring(anim.pop, { toValue: 1, friction: 6, tension: 70, useNativeDriver: NATIVE }).start();
  }, [picked, anim]);

  // Listen for a physical shake only while this tab is on screen, and only if shaking is switched on.
  const shakeOn = settings.jarShake;
  useFocusEffect(
    useCallback(() => {
      if (!NATIVE || !shakeOn) return;
      let last = 0;
      let sub: { remove: () => void } | undefined;
      try {
        Accelerometer.setUpdateInterval(100);
        sub = Accelerometer.addListener(({ x, y, z }) => {
          const g = Math.sqrt(x * x + y * y + z * z);
          const now = Date.now();
          if (g > SHAKE_G && now - last > 1200) {
            last = now;
            shakeRef.current();
          }
        });
      } catch {
        // No accelerometer: the button still works.
      }
      return () => sub?.remove();
    }, [shakeOn]),
  );

  const dotColor = (k: JarKind) =>
    k === 'explicit' ? POTION_COLORS[settings.potionColor].liquid : k === 'jokes' ? colors.star : k === 'facts' ? '#E8A800' : colors.accent;

  const renderJar = (kind: JarKind) => {
    const { notes, withHidden } = pools[kind];
    const capacity = caps[kind];
    const full = notes.length > 0 && notes.length >= capacity;
    const t = countTypes(notes);
    const parts = [
      t.quotes ? plural(t.quotes, 'quote', 'quotes') : '',
      t.jokes ? plural(t.jokes, 'joke', 'jokes') : '',
      t.facts ? plural(t.facts, 'fact', 'facts') : '',
    ].filter(Boolean);
    const explicit = kind === 'explicit';
    const headline =
      kind === 'jokes'
        ? `${plural(notes.length, 'joke', 'jokes')} in the jar`
        : kind === 'facts'
          ? `${plural(notes.length, 'fact', 'facts')} in the jar`
          : `${plural(notes.length, 'note', 'notes')} in the ${explicit ? 'explicit jar' : 'jar'}`;
    const sub =
      kind === 'normal'
        ? `${parts.length ? `${parts.join(' · ')} · ` : ''}${plural(people.length, 'person', 'people')}`
        : kind === 'explicit'
          ? parts.join(' · ')
          : '';

    let empty: React.ReactNode = null;
    if (notes.length === 0) {
      if (withHidden > 0) {
        empty = (
          <>
            <Text style={styles.hint}>
              {settings.jarOnly.length
                ? 'Nobody in this jar is on your "Only these people" list, or they are hidden. Change who is in the jars in Settings.'
                : 'Everyone in this jar is hidden. Change who is hidden in Settings.'}
            </Text>
            <Button label="Settings" icon="settings-outline" variant="ghost" onPress={() => router.push('/settings/hidden')} style={styles.cta} />
          </>
        );
      } else if (kind === 'explicit') {
        empty = <Text style={styles.hint}>No explicit notes yet. Mark a note [E] to drop it in here.</Text>;
      } else if (kind === 'jokes') {
        empty = <Text style={styles.hint}>No jokes yet. Log one and the face starts cheering up.</Text>;
      } else if (kind === 'facts') {
        empty = <Text style={styles.hint}>No facts yet. Every fact you log lights the bulb a little more.</Text>;
      } else {
        empty = (
          <>
            <Text style={styles.hint}>The jar is empty. Log the first thing someone said.</Text>
            <Button label="Log something" icon="create-outline" onPress={() => router.push('/log')} style={styles.cta} />
          </>
        );
      }
    }

    return (
      <View key={kind} style={[styles.page, { width }]}>
        {kinds.length > 1 ? (
          <View style={styles.titleRow}>
            {explicit ? <Ionicons name="skull" size={16} color={colors.explicit} /> : null}
            <Text style={[styles.title, explicit && { color: colors.explicit }]}>{JAR_TITLE[kind]}</Text>
          </View>
        ) : null}
        <Text style={styles.count}>{headline}</Text>
        <Text style={styles.sub}>{sub}</Text>

        {/* Tapping the jar doesn't draw a note: shaking the phone or the button does. Taps are for secrets. */}
        <Pressable style={styles.jarWrap} onPress={() => tapJar(kind)} accessible={false}>
          <Jar
            kind={kind}
            count={notes.length}
            capacity={capacity}
            wobble={anim.wobble[kind]}
            slosh={anim.slosh}
            lidPop={anim.lidPop[kind]}
            lid={kind === 'explicit' ? 'plain' : settings.lids[kind]}
            potionColor={kind === 'explicit' ? settings.potionColor : 'purple'}
            potionShape={kind === 'explicit' ? potionShape : 'bottle'}
          />
          {echo?.kind === kind ? <Echo key={echo.key} onDone={() => setEcho(null)} /> : null}
        </Pressable>

        {empty ?? (
          <>
            <Text style={styles.hint}>
              {full
                ? `It's full to the brim. Shake it and watch the ${explicit ? 'cork' : 'lid'}.`
                : NATIVE && shakeOn
                  ? 'Shake your phone, or tap the button.'
                  : 'Tap the button for a random note.'}
            </Text>
            <Button
              label={explicit ? 'Shake the explicit jar' : 'Shake the jar'}
              icon="shuffle"
              onPress={() => shake(kind)}
              style={styles.cta}
            />
          </>
        )}
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        scrollEnabled={kinds.length > 1}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onPaged}
        onScrollEndDrag={Platform.OS === 'web' ? onPaged : undefined}
        style={{ width }}>
        {kinds.map(renderJar)}
      </ScrollView>

      {kinds.length > 1 ? (
        <View style={styles.dotsRow}>
          <Pressable
            onPress={() => goTo(page - 1)}
            disabled={page === 0}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Previous jar"
            style={{ opacity: page === 0 ? 0.25 : 1 }}>
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </Pressable>
          {kinds.map((k, i) => (
            <Pressable
              key={k}
              onPress={() => goTo(i)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={JAR_TITLE[k]}
              accessibilityState={{ selected: page === i }}
              style={[styles.dot, page === i && { backgroundColor: dotColor(k), opacity: 1 }]}
            />
          ))}
          <Pressable
            onPress={() => goTo(page + 1)}
            disabled={page === kinds.length - 1}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Next jar"
            style={{ opacity: page === kinds.length - 1 ? 0.25 : 1 }}>
            <Ionicons name="chevron-forward" size={22} color={colors.ink} />
          </Pressable>
        </View>
      ) : null}

      {hiddenCount > 0 ? (
        <Pressable style={styles.locked} onPress={() => setUnlocking(true)} accessibilityRole="button">
          <Ionicons name="lock-closed" size={14} color={colors.sub} />
          <Text style={styles.lockedText}>
            {plural(hiddenCount, 'note', 'notes')} locked away. Tap to unlock.
          </Text>
        </Pressable>
      ) : null}

      <Modal visible={!!picked} transparent animationType="fade" onRequestClose={() => setPicked(null)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPicked(null)} accessibilityLabel="Put the note back" />
          {picked ? (
            <Animated.View
              style={[
                styles.paper,
                { backgroundColor: paper },
                {
                  opacity: anim.pop,
                  transform: [
                    { scale: anim.pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                    { rotate: anim.pop.interpolate({ inputRange: [0, 1], outputRange: ['-8deg', '-1.5deg'] }) },
                  ],
                },
              ]}>
              <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingBottom: 4 }}>
                <NotePaper
                  note={picked}
                  hidden={hiddenParts(picked, settings)}
                  revealed={shown}
                  punchRevealed={revealed}
                  onRevealPunch={() => {
                    setRevealed(true);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  }}
                />
              </ScrollView>
              {picked.explicit || picked.starred ? (
                <View style={styles.paperFooter}>
                  {picked.explicit ? <Text style={styles.paperTag}>[E]</Text> : null}
                  {picked.starred ? <Ionicons name="star" size={16} color={colors.ink} /> : null}
                </View>
              ) : null}
              <View style={{ marginTop: 12 }}>
                <RevealPartsButton
                  onPaper
                  hidden={hiddenParts(picked, settings)}
                  revealed={shown}
                  onPress={() => setShown((v) => !v)}
                />
              </View>
              <View style={styles.paperActions}>
                <Button label="Another" icon="shuffle" small onPress={() => shake(current)} style={{ flex: 1 }} />
                <Button
                  label="Open"
                  icon="open-outline"
                  variant="ghost"
                  small
                  style={styles.paperBtn}
                  onPress={() => {
                    // The viewer keeps drawing from the same jar when you tap next.
                    const id = picked.id;
                    setPicked(null);
                    setViewerDeck({ kind: 'jar', jar: pickedFrom.current, seen: [id] });
                    router.push(`/note/${id}`);
                  }}
                />
                <Button label="Close" variant="ghost" small style={styles.paperBtn} onPress={() => setPicked(null)} />
              </View>
            </Animated.View>
          ) : null}
        </View>
      </Modal>

      {/* 300 notes: jar sizes unlocked. */}
      <Modal
        visible={loaded && settings.jarSizesUnlocked && !settings.jarSizesSeen}
        transparent
        animationType="fade"
        onRequestClose={() => updateSettings({ jarSizesSeen: true })}>
        <View style={styles.backdrop}>
          <View style={styles.trophy}>
            <Ionicons name="trophy" size={40} color={colors.star} />
            <Text style={styles.trophyTitle}>Congratulations!</Text>
            <Text style={styles.trophyBody}>
              {`You've added ${UNLOCK_AT} notes. You can now make your jars bigger and pick a different potion bottle in Settings → Jars.`}
            </Text>
            <Button
              label="Open jar settings"
              icon="settings-outline"
              onPress={() => {
                updateSettings({ jarSizesSeen: true });
                router.push('/settings/jars');
              }}
              style={{ alignSelf: 'stretch', marginTop: space.lg }}
            />
            <Button
              label="Later"
              variant="ghost"
              onPress={() => updateSettings({ jarSizesSeen: true })}
              style={{ alignSelf: 'stretch', marginTop: space.sm }}
            />
          </View>
        </View>
      </Modal>

      <PasscodeModal visible={unlocking} mode="unlock" onClose={() => setUnlocking(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', paddingTop: space.sm, paddingBottom: 40 },
  page: { alignItems: 'center', paddingHorizontal: space.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  title: { fontSize: 13, fontWeight: '800', color: colors.sub, letterSpacing: 1, textTransform: 'uppercase' },
  count: { fontSize: 24, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  sub: { fontSize: 14, color: colors.sub, marginTop: 2, textAlign: 'center', minHeight: 19 },
  jarWrap: { marginTop: space.xl, marginBottom: space.lg, padding: 10 },
  hint: { fontSize: 14, color: colors.sub, textAlign: 'center' },
  cta: { alignSelf: 'center', marginTop: space.md, maxWidth: 420, width: '100%' },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: space.xl },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.faint, opacity: 0.6 },
  locked: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.lg, padding: 8 },
  lockedText: { fontSize: 13, color: colors.sub },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(43,34,51,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
  },
  paper: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 6,
    padding: 22,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  paperFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(43,34,51,0.18)',
  },
  paperTag: { fontSize: 12, fontWeight: '900', color: colors.explicit },
  paperActions: { flexDirection: 'row', gap: 8, marginTop: 16 },
  paperBtn: { backgroundColor: 'rgba(255,255,255,0.55)', borderColor: 'rgba(43,34,51,0.18)' },
  trophy: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
  },
  trophyTitle: { fontSize: 22, fontWeight: '900', color: colors.ink, marginTop: 10, textAlign: 'center' },
  trophyBody: { fontSize: 15, color: colors.sub, lineHeight: 22, marginTop: 8, textAlign: 'center' },
});
