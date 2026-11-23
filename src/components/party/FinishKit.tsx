import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { SwitchRow, ui } from '@/components/SettingsKit';
import { Avatar, Button, Card } from '@/components/ui';
import type { PartySession } from '@/lib/party/session';
import { MAX_ANSWER, PartyView } from '@/lib/party/types';
import { finishDefaultMasks, maskFinish } from '@/lib/party/words';
import { formatSaid } from '@/lib/said';
import { colors, radius, space } from '@/lib/theme';

import { FILL, QuestionCard } from './PartyKit';
import { WordPicker } from './WordPicker';

/** Finish the Quote's screens. The rules live on the host (host.ts); these send actions and show the view. */

type Act = (a: Parameters<PartySession['act']>[1]) => void;

const COUNTDOWN_MS = 3_000;
/** After locking, how long to wait for the host to say so before telling the player it didn't go through. */
const CONFIRM_MS = 4_000;

/** The reader hides words (the end, by default) and chooses whether to show the context. */
export function PrepareFinish({ view, onAct }: { view: PartyView; onAct: Act }) {
  const d = view.draft!;
  const note = d.note;
  const [masks, setMasks] = useState<Set<string>>(() => new Set(d.masks));
  const hasContext = !!note.context.trim() || note.lines.some((l) => !!l.note?.trim());
  const [showContext, setShowContext] = useState(true);
  const names = useMemo(() => new Map(view.people.map((p) => [p.id, p.name])), [view.people]);
  const nameOf = (id: string) => names.get(id) ?? 'Someone';
  const preview = maskFinish(note, [...masks], showContext, nameOf).question;
  const blanks = preview.blanks ?? 0;

  const toggle = (key: string) => {
    const next = new Set(masks);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setMasks(next);
  };

  return (
    <View style={{ gap: space.md }}>
      <Text style={styles.sub}>
        Added by {d.contributorName}. Hide what everyone has to fill in: the end, a name, any words. Hidden words next to each
        other make one blank.
      </Text>
      <View style={{ gap: space.sm }}>
        <Text style={styles.kicker}>TAP WORDS TO HIDE OR SHOW THEM</Text>
        <WordPicker note={note} masks={masks} onToggle={toggle} answer={d.answer.id} askLineId={d.askLineId} nameOf={nameOf} finish />
      </View>
      {hasContext ? (
        <Card style={ui.card}>
          <SwitchRow
            icon="chatbox-ellipses-outline"
            label="Show the context"
            hint="What was going on, and the notes on each line"
            value={showContext}
            onChange={setShowContext}
            last
          />
        </Card>
      ) : null}
      <View style={{ gap: space.sm }}>
        <Text style={styles.kicker}>WHAT EVERYONE SEES</Text>
        <QuestionCard q={preview} />
      </View>
      {blanks === 0 ? (
        <Text style={styles.warn}>Hide at least one word for everyone to fill in.</Text>
      ) : (
        <Text style={styles.sub}>{blanks === 1 ? 'One blank' : `${blanks} blanks`} to fill in.</Text>
      )}
      <View style={styles.buttons}>
        <Button label="Hide the end" variant="ghost" small onPress={() => setMasks(new Set(finishDefaultMasks(note)))} />
        <Button label="Show every word" variant="ghost" small onPress={() => setMasks(new Set())} />
      </View>
      <View style={styles.buttons}>
        <Button label="Skip" variant="ghost" icon="play-skip-forward-outline" onPress={() => onAct({ t: 'skip' })} />
        <Button
          label="Lock it in"
          icon="lock-closed-outline"
          disabled={!blanks}
          onPress={() => onAct({ t: 'lockIn', askLineId: d.askLineId, masks: [...masks], showContext })}
          style={{ flex: 1 }}
        />
      </View>
      <Text style={styles.sub}>Skipped notes are out for the rest of the game.</Text>
    </View>
  );
}

/**
 * A player fills in the blanks. Send counts straight away, then locks after a
 * 3-second countdown (Lock in now to skip it, Cancel to change the words), the
 * same as a guess in Who Said That?. If the host never confirms the lock, the
 * player is told to send it again.
 */
export function Answering({ view, act }: { view: PartyView; act: Act }) {
  const q = view.question!;
  const n = Math.max(1, q.blanks ?? 1);
  const [texts, setTexts] = useState<string[]>(() => view.myAnswer ?? Array.from({ length: n }, () => ''));
  const [until, setUntil] = useState<number | null>(null);
  const [left, setLeft] = useState(COUNTDOWN_MS);
  /** Locked on this phone; waiting for the host to confirm it. */
  const [sent, setSent] = useState(false);
  const [overdue, setOverdue] = useState(false);
  const actRef = useRef(act);
  useEffect(() => {
    actRef.current = act;
  });
  const locked = view.myGuessLocked;

  useEffect(() => {
    if (until == null || locked) return;
    const tick = setInterval(() => {
      const ms = until - Date.now();
      if (ms <= 0) {
        clearInterval(tick);
        actRef.current({ t: 'lockAnswer' });
        setSent(true);
        setUntil(null);
      } else {
        setLeft(ms);
      }
    }, 100);
    return () => clearInterval(tick);
  }, [until, locked]);

  useEffect(() => {
    if (!sent || locked) return;
    const timer = setTimeout(() => setOverdue(true), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [sent, locked]);

  const ready = texts.every((t) => t.trim());
  const send = () => {
    if (!ready || locked) return;
    act({ t: 'answer', texts: texts.map((t) => t.trim()) });
    setUntil(Date.now() + COUNTDOWN_MS);
    setLeft(COUNTDOWN_MS);
    setSent(false);
    setOverdue(false);
  };
  const lockNow = () => {
    act({ t: 'lockAnswer' });
    setSent(true);
    setUntil(null);
  };
  const cancel = () => {
    act({ t: 'unanswer' });
    setUntil(null);
    setSent(false);
    setOverdue(false);
  };

  const counting = until != null && !locked;
  const failed = overdue && !locked;
  const yours = view.myAnswer ?? texts;

  return (
    <View style={{ gap: space.md }}>
      <QuestionCard q={q} large />
      {locked ? (
        <Card style={{ gap: space.sm }}>
          <Text style={styles.callout}>Locked in. Waiting for the others…</Text>
          <QuestionCard q={q} fills={yours} bare />
        </Card>
      ) : counting ? (
        <Card style={styles.countdown}>
          <Text style={styles.countdownText}>Locking in your answer… {Math.max(1, Math.ceil(left / 1000))}</Text>
          <View style={styles.track}>
            <View style={[styles.fillBar, { width: `${Math.min(100, (1 - left / COUNTDOWN_MS) * 100)}%` }]} />
          </View>
          <QuestionCard q={q} fills={texts} bare />
          <View style={styles.buttons}>
            <Button label="Cancel" variant="ghost" small onPress={cancel} />
            <Button label="Lock in now" icon="lock-closed-outline" small onPress={lockNow} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : sent && !failed ? (
        <Text style={styles.callout}>Locking in your answer…</Text>
      ) : (
        <Card style={{ gap: space.md }}>
          {failed ? <Text style={styles.failed}>That answer didn’t reach the host. Send it again.</Text> : null}
          {texts.map((t, i) => (
            <View key={i} style={{ gap: 6 }}>
              <Text style={styles.kicker}>{n > 1 ? `BLANK ${i + 1}` : 'WHAT GOES IN THE BLANK?'}</Text>
              <TextInput
                value={t}
                onChangeText={(v) => setTexts(texts.map((x, j) => (j === i ? v : x)))}
                placeholder="Your words"
                placeholderTextColor={colors.faint}
                maxLength={MAX_ANSWER}
                multiline
                style={styles.input}
                accessibilityLabel={n > 1 ? `Blank ${i + 1}` : 'What goes in the blank'}
              />
            </View>
          ))}
          <Button label="Send" icon="send" disabled={!ready} onPress={send} />
        </Card>
      )}
    </View>
  );
}

/** The reader picks the best answer (gold), then any that were very close (green). No names until the reveal. */
export function Judge({ view, act }: { view: PartyView; act: Act }) {
  const j = view.judging!;
  const q = view.question!;
  const [best, setBest] = useState<number | null>(null);
  const [close, setClose] = useState<number[]>([]);

  const tap = (i: number) => {
    if (best === i) return setBest(null);
    if (best === null) {
      setBest(i);
      setClose(close.filter((x) => x !== i));
      return;
    }
    setClose(close.includes(i) ? close.filter((x) => x !== i) : [...close, i]);
  };

  return (
    <View style={{ gap: space.md }}>
      <Card style={{ gap: space.sm }}>
        <Text style={styles.kicker}>THE REAL ONE</Text>
        <QuestionCard q={q} fills={j.real} tone="real" bare />
      </Card>
      <Text style={styles.callout}>{best === null ? 'Tap the best answer' : 'Now tap any that were very close'}</Text>
      <View style={styles.legend}>
        <Badge tone="best" label="Best · +1" />
        <Badge tone="close" label="Very close · +1" />
      </View>
      {j.answers.map((a) => {
        const isBest = best === a.index;
        const isClose = close.includes(a.index);
        return (
          <Pressable
            key={a.index}
            onPress={() => tap(a.index)}
            accessibilityRole="button"
            accessibilityState={{ selected: isBest || isClose }}
            accessibilityHint={isBest ? 'Picked as the best. Tap to unpick.' : best === null ? 'Pick as the best' : 'Mark as very close'}
            style={({ pressed }) => [styles.answer, isBest && styles.answerBest, isClose && styles.answerClose, pressed && { opacity: 0.75 }]}>
            <QuestionCard q={q} fills={a.texts} tone={isBest ? 'best' : isClose ? 'close' : 'plain'} bare />
            {isBest ? <Badge tone="best" label="Best" /> : isClose ? <Badge tone="close" label="Very close" /> : null}
          </Pressable>
        );
      })}
      <Button
        label="Show everyone"
        icon="eye-outline"
        disabled={best === null}
        onPress={() => act({ t: 'judge', best, close })}
      />
      <Text style={styles.sub}>Names stay hidden until everyone sees the results.</Text>
    </View>
  );
}

/** Everyone else while the reader judges: what you wrote. */
export function WaitingForJudge({ view }: { view: PartyView }) {
  const t = view.turn!;
  const q = view.question;
  return (
    <Card style={styles.center}>
      <Avatar name={t.readerName} color={view.players.find((p) => p.id === t.readerId)?.color ?? colors.accent} size={48} />
      <Text style={styles.big}>{t.readerName} is picking the best…</Text>
      {q && view.myAnswer ? (
        <View style={{ gap: space.sm, alignSelf: 'stretch' }}>
          <Text style={styles.kicker}>YOUR ANSWER</Text>
          <QuestionCard q={q} fills={view.myAnswer} bare />
        </View>
      ) : (
        <Text style={styles.sub}>You didn’t answer this one.</Text>
      )}
    </Card>
  );
}

/** The real ending, then every answer with who wrote it: the best in gold, very close ones in green. */
export function FinishReveal({ view }: { view: PartyView }) {
  const r = view.reveal!;
  const f = r.finish!;
  const q = view.question!;
  const mine = f.answers.find((a) => a.mine);
  const iAmReader = view.turn?.iAmReader;
  const result = mine?.best
    ? 'Your answer was the best! +1'
    : mine?.close
      ? 'Very close! +1'
      : mine
        ? 'Not picked this time.'
        : 'You didn’t answer.';

  return (
    <View style={{ gap: space.md }}>
      <Card style={{ gap: space.sm }}>
        <Text style={styles.kicker}>THE REAL ONE</Text>
        <QuestionCard q={q} fills={f.real} tone="real" bare />
        <Text style={styles.sub}>
          {r.note.said ? `${formatSaid(r.note.said)} · ` : ''}Added by {r.contributorName}
        </Text>
        {!iAmReader ? (
          <Text style={[styles.result, { color: mine?.best ? '#8A6400' : mine?.close ? colors.good : colors.sub }]}>{result}</Text>
        ) : null}
      </Card>
      {f.answers.length ? <Text style={styles.kicker}>EVERYONE’S ANSWERS</Text> : <Text style={styles.sub}>Nobody answered.</Text>}
      {f.answers.map((a, i) => (
        <View key={i} style={[styles.answer, a.best && styles.answerBest, a.close && styles.answerClose]}>
          <View style={styles.nameRow}>
            <Avatar name={a.name} color={a.color} size={26} />
            <Text style={styles.name} numberOfLines={1}>
              {a.name}
              {a.mine ? ' (you)' : ''}
            </Text>
            {a.best ? <Badge tone="best" label="Best · +1" /> : a.close ? <Badge tone="close" label="Very close · +1" /> : null}
          </View>
          <QuestionCard q={q} fills={a.texts} tone={a.best ? 'best' : a.close ? 'close' : 'plain'} bare />
        </View>
      ))}
    </View>
  );
}

function Badge({ tone, label }: { tone: 'best' | 'close'; label: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: FILL[tone].bg, borderColor: FILL[tone].border }]}>
      <Ionicons name={tone === 'best' ? 'star' : 'checkmark-circle'} size={13} color={FILL[tone].color} />
      <Text style={[styles.badgeText, { color: FILL[tone].color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: 13.5, color: colors.sub, textAlign: 'center', lineHeight: 19 },
  warn: { fontSize: 13.5, color: colors.explicit, textAlign: 'center', fontWeight: '700' },
  kicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, color: colors.sub },
  callout: { fontSize: 16, fontWeight: '800', color: colors.accent, textAlign: 'center' },
  failed: { fontSize: 15, fontWeight: '700', color: colors.explicit, textAlign: 'center', lineHeight: 21 },
  big: { fontSize: 19, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  center: { alignItems: 'center', gap: space.md, paddingVertical: space.xl },
  result: { fontSize: 16, fontWeight: '800' },
  buttons: { flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center' },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.card,
    textAlignVertical: 'top',
  },
  countdown: { gap: space.sm, borderColor: colors.accent, backgroundColor: '#FFF9F4' },
  countdownText: { fontSize: 16, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.accentSoft, overflow: 'hidden' },
  fillBar: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  legend: { flexDirection: 'row', gap: space.sm, justifyContent: 'center' },
  answer: {
    gap: space.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space.md,
  },
  answerBest: { borderColor: FILL.best.border, borderWidth: 2, backgroundColor: '#FFFBEC' },
  answerClose: { borderColor: FILL.close.border, borderWidth: 2, backgroundColor: '#F2FAF6' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { fontSize: 15, fontWeight: '800', color: colors.ink, flexShrink: 1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 12, fontWeight: '800' },
});
