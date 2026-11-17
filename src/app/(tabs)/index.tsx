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

import { NoteBody, RelatedLine } from '@/components/EntryCard';
import { Jar } from '@/components/Jar';
import { PasscodeModal } from '@/components/PasscodeModal';
import { Button } from '@/components/ui';
import { formatWhen } from '@/lib/dates';
import { hiddenFromJar } from '@/lib/model';
import { countTypes } from '@/lib/query';
import { useStore } from '@/lib/store';
import { colors, noteColors, space } from '@/lib/theme';
import { Entry } from '@/lib/types';

const NATIVE = Platform.OS !== 'web';
/** Total acceleration, in g, that counts as a shake (resting is about 1). */
const SHAKE_G = 1.8;
/** Paper colour for notes drawn from the explicit jar. */
const POISON_PAPER = '#E0B8F2';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type JarKind = 'normal' | 'explicit';

export default function JarScreen() {
  const { entries, people, peopleById, hiddenCount, hasPasscode, unlocked, settings } = useStore();
  const { width } = useWindowDimensions();
  const [picked, setPicked] = useState<Entry | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [paper, setPaper] = useState(noteColors[0]);
  const [unlocking, setUnlocking] = useState(false);
  const [pageState, setPage] = useState(0);
  const [wobbles] = useState(() => ({ normal: new Animated.Value(0), explicit: new Animated.Value(0) }));
  const [pop] = useState(() => new Animated.Value(0));
  const busy = useRef(false);
  const lastId = useRef<string | null>(null);
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // [E] notes are visible when there is no passcode, or once it has been entered.
  const explicitOpen = !hasPasscode || unlocked;
  const hidden = settings.jarHidden;

  const pools = useMemo(() => {
    const inJar = entries.filter((e) => !hiddenFromJar(e, hidden));
    return {
      normal: inJar.filter((e) => !e.explicit || settings.explicitInNormalJar),
      explicit: inJar.filter((e) => e.explicit),
      // Would be in the jar if nobody were hidden: used to explain an empty jar.
      normalAll: entries.filter((e) => !e.explicit || settings.explicitInNormalJar).length,
      explicitAll: entries.filter((e) => e.explicit).length,
    };
  }, [entries, hidden, settings.explicitInNormalJar]);

  const kinds: JarKind[] = explicitOpen ? ['normal', 'explicit'] : ['normal'];
  // Locking takes the explicit jar away, which puts you back on the normal one.
  const page = explicitOpen ? pageState : 0;
  const current: JarKind = kinds[Math.min(page, kinds.length - 1)];

  useEffect(() => {
    if (!explicitOpen) pager.current?.scrollTo({ x: 0, animated: false });
  }, [explicitOpen]);

  const goTo = (i: number) => {
    setPage(i);
    pager.current?.scrollTo({ x: i * width, animated: true });
  };

  const onPaged = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
    if (i !== page) setPage(Math.max(0, Math.min(kinds.length - 1, i)));
  };

  const shake = useCallback(
    (kind: JarKind) => {
      if (busy.current) return;
      busy.current = true;
      setPicked(null);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      const wobble = wobbles[kind];
      const pool0 = pools[kind];

      const swing = (to: number, ms: number) =>
        Animated.timing(wobble, { toValue: to, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE });

      Animated.sequence([swing(1, 70), swing(-1, 110), swing(0.8, 110), swing(-0.7, 110), swing(0.4, 100), swing(0, 90)]).start(() => {
        busy.current = false;
        if (pool0.length === 0) return;
        let pool = pool0;
        if (pool0.length > 1 && lastId.current) pool = pool0.filter((e) => e.id !== lastId.current);
        const entry = pool[Math.floor(Math.random() * pool.length)];
        lastId.current = entry.id;
        setPaper(kind === 'explicit' ? POISON_PAPER : noteColors[Math.floor(Math.random() * noteColors.length)]);
        setRevealed(false);
        setPicked(entry);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      });
    },
    [pools, wobbles],
  );

  // Keep the latest `shake` and jar reachable from the sensor listener without resubscribing.
  const shakeRef = useRef(() => shake(current));
  useEffect(() => {
    shakeRef.current = () => shake(current);
  }, [shake, current]);

  useEffect(() => {
    if (!picked) return;
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 70, useNativeDriver: NATIVE }).start();
  }, [picked, pop]);

  // Listen for a physical shake only while this tab is on screen.
  useFocusEffect(
    useCallback(() => {
      if (!NATIVE) return;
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
    }, []),
  );

  const resolve = (id: string | null) => (id ? peopleById[id] : undefined);

  const when = (e: Entry) => {
    if (!settings.jarShowDate) return '';
    return formatWhen(e.saidAt, settings.jarShowTime && e.hasTime);
  };

  const renderJar = (kind: JarKind) => {
    const pool = pools[kind];
    const all = kind === 'normal' ? pools.normalAll : pools.explicitAll;
    const t = countTypes(pool);
    const parts = [
      t.quotes ? plural(t.quotes, 'quote', 'quotes') : '',
      t.jokes ? plural(t.jokes, 'joke', 'jokes') : '',
      t.facts ? plural(t.facts, 'fact', 'facts') : '',
    ].filter(Boolean);
    const explicit = kind === 'explicit';

    let empty: React.ReactNode = null;
    if (pool.length === 0) {
      if (all > 0) {
        empty = (
          <>
            <Text style={styles.hint}>Everyone in this jar is hidden. Change who is hidden in Settings.</Text>
            <Button label="Settings" icon="settings-outline" variant="ghost" onPress={() => router.push('/settings')} style={styles.cta} />
          </>
        );
      } else if (explicit) {
        empty = <Text style={styles.hint}>No explicit notes yet. Mark a note [E] to drop it in here.</Text>;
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
            <Text style={[styles.title, explicit && { color: colors.explicit }]}>{explicit ? 'Explicit jar' : 'The jar'}</Text>
          </View>
        ) : null}
        <Text style={styles.count}>
          {plural(pool.length, 'note', 'notes')} in the {explicit ? 'explicit jar' : 'jar'}
        </Text>
        <Text style={styles.sub}>
          {parts.length ? parts.join(' · ') : ''}
          {!explicit ? `${parts.length ? ' · ' : ''}${plural(people.length, 'person', 'people')}` : ''}
        </Text>

        <Pressable
          onPress={() => shake(kind)}
          style={styles.jarWrap}
          accessibilityRole="button"
          accessibilityLabel={explicit ? 'Shake the explicit jar for a random explicit note' : 'Shake the jar for a random note'}>
          <Jar count={pool.length} wobble={wobbles[kind]} variant={kind} />
        </Pressable>

        {empty ?? (
          <>
            <Text style={styles.hint}>{NATIVE ? 'Shake your phone, or tap the jar.' : 'Tap the jar.'}</Text>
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
            onPress={() => goTo(0)}
            disabled={page === 0}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Show the normal jar"
            style={{ opacity: page === 0 ? 0.25 : 1 }}>
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </Pressable>
          {kinds.map((k, i) => (
            <Pressable
              key={k}
              onPress={() => goTo(i)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={k === 'explicit' ? 'Explicit jar' : 'Normal jar'}
              accessibilityState={{ selected: page === i }}
              style={[styles.dot, page === i && (k === 'explicit' ? styles.dotExplicit : styles.dotOn)]}
            />
          ))}
          <Pressable
            onPress={() => goTo(1)}
            disabled={page === 1}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Show the explicit jar"
            style={{ opacity: page === 1 ? 0.25 : 1 }}>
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
                  opacity: pop,
                  transform: [
                    { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                    { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ['-8deg', '-1.5deg'] }) },
                  ],
                },
              ]}>
              <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingBottom: 4 }}>
                <NoteBody
                  large
                  onPaper
                  note={picked}
                  resolve={resolve}
                  revealed={revealed}
                  onReveal={() => {
                    setRevealed(true);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  }}
                />
                <View style={{ marginTop: 10 }}>
                  <RelatedLine ids={picked.related.map((r) => r.id)} resolve={resolve} onPaper />
                </View>
              </ScrollView>
              <View style={styles.paperFooter}>
                <Text style={styles.paperWhen}>{when(picked)}</Text>
                {picked.explicit ? <Text style={styles.paperTag}>[E]</Text> : null}
                {picked.starred ? <Ionicons name="star" size={16} color={colors.ink} /> : null}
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
                    const id = picked.id;
                    setPicked(null);
                    router.push(`/entry/${id}`);
                  }}
                />
                <Button label="Close" variant="ghost" small style={styles.paperBtn} onPress={() => setPicked(null)} />
              </View>
            </Animated.View>
          ) : null}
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
  dotOn: { backgroundColor: colors.accent, opacity: 1 },
  dotExplicit: { backgroundColor: '#7634A0', opacity: 1 },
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
    gap: 8,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(43,34,51,0.18)',
  },
  paperWhen: { flex: 1, fontSize: 13, color: 'rgba(43,34,51,0.75)', fontWeight: '600' },
  paperTag: { fontSize: 12, fontWeight: '900', color: colors.explicit },
  paperActions: { flexDirection: 'row', gap: 8, marginTop: 16 },
  paperBtn: { backgroundColor: 'rgba(255,255,255,0.55)', borderColor: 'rgba(43,34,51,0.18)' },
});
