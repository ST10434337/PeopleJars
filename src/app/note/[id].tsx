import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NotePaper, RevealPartsButton } from '@/components/NotePaper';
import { Button, EmptyState } from '@/components/ui';
import { JAR_TITLE, jarPool } from '@/lib/jars';
import { goBack } from '@/lib/nav';
import { getViewerDeck, hiddenParts, paperColor, ViewerDeck } from '@/lib/reading';
import { useActions, useData, useSettings } from '@/lib/store';
import { colors, space } from '@/lib/theme';

const NATIVE = Platform.OS !== 'web';
/** How far a finger has to move sideways before it counts as a swipe. */
const SWIPE_PX = 50;

function randomItem<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** One move per gesture: the swipe handler and the tap can both see the same finger lift. */
let lastMoveAt = 0;
function tooSoon(): boolean {
  const now = Date.now();
  if (now - lastMoveAt < 250) return true;
  lastMoveAt = now;
  return false;
}

/**
 * Reading notes one at a time, like stories: tap (or swipe) the right side for
 * the next note, the left side for the previous one. Who said it, the date and
 * the context follow Settings → Reading notes; anything hidden waits for Reveal.
 * Edit is the pencil at the top.
 */
export default function NoteViewer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries } = useData();
  const settings = useSettings();
  const { toggleStar, updateSettings } = useActions();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // Where next and previous go, set by whoever opened the viewer. Opened any other way: just this note.
  const [deck, setDeck] = useState<ViewerDeck>(() => {
    const d = getViewerDeck();
    const ids = d ? (d.kind === 'list' ? d.ids : d.seen) : [];
    return d && ids.includes(id) ? d : { kind: 'list', ids: [id] };
  });
  const order = deck.kind === 'list' ? deck.ids : deck.seen;
  const [pos, setPos] = useState(() => Math.max(0, order.indexOf(id)));
  const [revealed, setRevealed] = useState(false);
  /** Height of the space for the card, once laid out. */
  const [stageH, setStageH] = useState(0);
  const [punch, setPunch] = useState(false);

  // Only notes you can see right now (locked ones drop out until you unlock).
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const note = byId.get(order[pos]);
  const hidden = note ? hiddenParts(note, settings) : [];

  const [slide] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  /** Follows the finger while swiping. */
  const [drag] = useState(() => new Animated.Value(0));
  /** Where the finger went down, so a swipe the swipe handler missed isn't read as a tap. */
  const pressStart = useRef(0);

  /** The nearest visible note from `from` in direction `dir`, or -1. */
  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < order.length; i += dir) if (byId.has(order[i])) return i;
    return -1;
  };

  const show = (nextPos: number, dir: 1 | -1) => {
    setPos(nextPos);
    setRevealed(false);
    setPunch(false);
    slide.setValue(dir * 36);
    fade.setValue(0);
    Animated.parallel([
      Animated.timing(slide, { toValue: 0, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: NATIVE }),
    ]).start();
    Haptics.selectionAsync().catch(() => {});
    if (!settings.viewerNavUsed) updateSettings({ viewerNavUsed: true });
  };

  /** A little bump when there's nowhere to go. */
  const bump = (dir: 1 | -1) => {
    Animated.sequence([
      Animated.timing(slide, { toValue: -dir * 14, duration: 80, useNativeDriver: NATIVE }),
      Animated.spring(slide, { toValue: 0, friction: 4, tension: 120, useNativeDriver: NATIVE }),
    ]).start();
  };

  const go = (dir: 1 | -1) => {
    if (tooSoon()) return;
    const next = step(pos, dir);
    if (next >= 0) return show(next, dir);
    // From a jar, past the last note drawn: draw another from the same jar.
    if (dir === 1 && deck.kind === 'jar') {
      const pool = jarPool(deck.jar, entries, settings).notes;
      const choices = pool.length > 1 ? pool.filter((e) => e.id !== order[pos]) : pool;
      if (choices.length) {
        const pick = randomItem(choices);
        setDeck({ ...deck, seen: [...deck.seen, pick.id] });
        return show(deck.seen.length, dir);
      }
    }
    bump(dir);
  };

  const visibleCount = order.filter((x) => byId.has(x)).length;
  const place = order.slice(0, pos + 1).filter((x) => byId.has(x)).length;
  const counter = deck.kind === 'jar' ? JAR_TITLE[deck.jar] : visibleCount > 1 ? `${place} of ${visibleCount}` : '';
  const canMove = deck.kind === 'jar' || visibleCount > 1;

  /**
   * Swiping left moves on, right goes back. It only takes over for a clear
   * sideways drag, so taps, scrolling a long note and the punchline button still
   * work. Made each render (it only uses this render's `go`); nothing re-renders mid-swipe.
   */
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => canMove && Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderMove: (_e, g) => drag.setValue(g.dx * 0.5),
    onPanResponderRelease: (_e, g) => {
      Animated.spring(drag, { toValue: 0, friction: 7, useNativeDriver: NATIVE }).start();
      if (g.dx <= -SWIPE_PX) go(1);
      else if (g.dx >= SWIPE_PX) go(-1);
    },
    onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: NATIVE }).start(),
  });

  /**
   * Tapping the left half goes back, the right half goes on. pageX, because the
   * tap may land on a child. If the finger travelled, it was a swipe after all.
   */
  const tap = (e: GestureResponderEvent) => {
    const dx = e.nativeEvent.pageX - pressStart.current;
    if (Math.abs(dx) >= SWIPE_PX) go(dx < 0 ? 1 : -1);
    else go(e.nativeEvent.pageX < width / 2 ? -1 : 1);
  };
  const pressIn = (e: GestureResponderEvent) => {
    pressStart.current = e.nativeEvent.pageX;
  };

  // The card is square at least, grows with a long note, and scrolls past the space there is.
  const cardW = width - space.lg * 2;
  const minH = stageH ? Math.min(cardW, stageH) : cardW;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 4, paddingBottom: insets.bottom + space.md }]}>
      <View style={styles.bar}>
        <IconButton icon="close" label="Close" onPress={goBack} />
        <View style={styles.counter}>
          {deck.kind === 'jar' ? <Ionicons name="shuffle" size={15} color={colors.sub} /> : null}
          <Text style={styles.counterText}>{counter}</Text>
        </View>
        {note ? (
          <>
            <IconButton
              icon={note.starred ? 'star' : 'star-outline'}
              color={note.starred ? colors.star : colors.ink}
              label={note.starred ? 'Remove from favourites' : 'Mark as favourite'}
              onPress={() => toggleStar(note.id)}
            />
            {/* Explicit notes are never shared as pictures, so they don't get the button. */}
            {!note.explicit ? (
              <IconButton icon="share-social-outline" label="Share as a picture" onPress={() => router.push(`/picture/${note.id}`)} />
            ) : null}
            <IconButton icon="create-outline" label="Edit this note" onPress={() => router.push(`/entry/${note.id}`)} />
          </>
        ) : null}
      </View>

      {note ? (
        <>
          <View style={styles.stage} onLayout={(e) => setStageH(e.nativeEvent.layout.height)} {...swipe.panHandlers}>
            {/* Taps around the card count as well as taps on it. */}
            <Pressable style={StyleSheet.absoluteFill} onPressIn={pressIn} onPress={canMove ? tap : undefined} accessible={false} />
            <Animated.View
              style={[
                styles.paper,
                { backgroundColor: paperColor(note, settings) },
                stageH ? { maxHeight: stageH } : null,
                { opacity: fade, transform: [{ translateX: Animated.add(slide, drag) }] },
              ]}>
              <Pressable
                style={[styles.tapArea, { minHeight: minH }]}
                onPressIn={pressIn}
                onPress={canMove ? tap : undefined}
                accessible={false}>
                <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                  <NotePaper
                    note={note}
                    hidden={hidden}
                    revealed={revealed}
                    punchRevealed={punch}
                    onRevealPunch={() => {
                      setPunch(true);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    }}
                  />
                  {note.explicit ? <Text style={styles.tag}>[E]</Text> : null}
                </ScrollView>
              </Pressable>
            </Animated.View>
          </View>

          <View style={styles.controls}>
            {canMove ? <IconButton icon="chevron-back" label="Previous note" onPress={() => go(-1)} /> : null}
            <View style={{ flex: 1 }}>
              <RevealPartsButton hidden={hidden} revealed={revealed} onPress={() => setRevealed((r) => !r)} />
            </View>
            {canMove ? <IconButton icon="chevron-forward" label="Next note" onPress={() => go(1)} /> : null}
          </View>
          {canMove && !settings.viewerNavUsed ? (
            <Text style={styles.hint}>Tap the left or right side of the note for the previous or next one.</Text>
          ) : null}
        </>
      ) : (
        <EmptyState icon="document-outline" title="That note isn't here" body="It may have been deleted, or locked again.">
          <Button label="Close" onPress={goBack} />
        </EmptyState>
      )}
    </View>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  color = colors.ink,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  color?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={24} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.lg, gap: space.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  counter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  counterText: { fontSize: 14, fontWeight: '700', color: colors.sub },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, justifyContent: 'center' },
  paper: {
    borderRadius: 18,
    shadowColor: '#2B2233',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  tapArea: { flexShrink: 1, justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { padding: 26, gap: 12 },
  tag: { fontSize: 13, fontWeight: '800', color: colors.ink, opacity: 0.7 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 46 },
  hint: { fontSize: 12.5, color: colors.sub, textAlign: 'center' },
});
