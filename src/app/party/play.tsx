import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { NoteBody } from '@/components/EntryCard';
import { Answering, FinishReveal, Judge, PrepareFinish, WaitingForJudge } from '@/components/party/FinishKit';
import { GuessList, Leaderboard, PartyBanner, PlayerDots, QuestionCard } from '@/components/party/PartyKit';
import { WordPicker } from '@/components/party/WordPicker';
import { Avatar, Button, Card, EmptyState, Segmented } from '@/components/ui';
import { confirm } from '@/lib/confirm';
import { formatSaid } from '@/lib/said';
import { endParty, PartySession, useParty, usePartyView } from '@/lib/party/session';
import type { GuessOption, PartyView } from '@/lib/party/types';
import { answerOf, maskQuestion } from '@/lib/party/words';
import { useSettings } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import type { Entry, Person } from '@/lib/types';

type Pane = 'game' | 'scores' | 'history';
const PANES: { value: Pane; label: string }[] = [
  { value: 'game', label: 'Game' },
  { value: 'scores', label: 'Scores' },
  { value: 'history', label: 'History' },
];

/** Session id → a person to draw notes with (names as the game knows them). */
function resolver(people: GuessOption[]) {
  const byId = new Map(people.map((p) => [p.id, p]));
  return (id: string | null): Person | undefined => {
    const p = id ? byId.get(id) : undefined;
    return p ? { id: p.id, name: p.name, color: p.color, createdAt: 0 } : undefined;
  };
}

/** The game: whoever is reading prepares and reads a note, everyone else guesses, then the reveal. */
export default function PlayScreen() {
  const { phoneId } = useSettings();
  const party = useParty();
  const view = usePartyView(phoneId);
  const [pane, setPane] = useState<Pane>('game');
  const phase = view?.phase;

  useEffect(() => {
    if (phase === 'lobby') router.replace('/party/lobby');
  }, [phase]);

  if (!party || !view) {
    return (
      <EmptyState icon="sparkles-outline" title="The party is over" body="Everything from it has been deleted from this phone.">
        <Button label="Party tab" onPress={() => router.replace('/party')} />
      </EmptyState>
    );
  }

  if (view.phase === 'ended') return <Finished party={party} view={view} me={phoneId} />;

  const t = view.turn;
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: view.name }} />
      <PartyBanner party={party} />
      {t ? (
        <Text style={styles.turn}>
          Turn {t.turn} of {t.turns} · {t.iAmReader ? 'You’re reading' : `${t.readerName} is reading`} · note {t.note} of {t.of}
        </Text>
      ) : null}
      <PlayerDots players={view.players} me={phoneId} />
      <Segmented options={PANES} value={pane} onChange={setPane} />

      {pane === 'scores' ? <Leaderboard players={view.players} me={phoneId} /> : null}
      {pane === 'history' ? <History view={view} /> : null}
      {pane === 'game' ? <Game party={party} view={view} me={phoneId} /> : null}

      {pane === 'game' ? (
        <Button
          label="Add more notes"
          icon="add-circle-outline"
          variant="ghost"
          small
          style={{ alignSelf: 'center', marginTop: space.xl }}
          onPress={() => router.push('/party/add')}
        />
      ) : null}
      {pane === 'game' && view.isHost ? (
        <Button
          label="End the game now"
          variant="ghost"
          small
          style={{ alignSelf: 'center' }}
          onPress={() => confirm('End the game now?', 'Everyone goes to the final scores.', 'End', () => party.act(phoneId, { t: 'end' }).catch(() => {}))}
        />
      ) : null}
    </ScrollView>
  );
}

function Game({ party, view, me }: { party: PartySession; view: PartyView; me: string }) {
  const act = (a: Parameters<PartySession['act']>[1]) => party.act(me, a).catch(() => {});
  const t = view.turn;
  if (!t) return null;
  const finish = view.settings.mode === 'finish';
  /** Keyed by the note, so each note starts with fresh choices, countdowns and answers. */
  const noteKey = `${t.turn}:${t.note}:${view.history.length}`;

  // ---------------------------------------------------------------- reader
  if (t.iAmReader) {
    if (view.stage === 'draw') {
      return (
        <Card style={styles.center}>
          <Ionicons name="hand-left-outline" size={36} color={colors.accent} />
          <Text style={styles.big}>Your turn to read</Text>
          <Text style={styles.sub}>
            {finish
              ? 'Hide part of the note, read the rest out, then pick the best answer.'
              : 'You’ll see who said it, hide anything that gives it away, then read it out.'}{' '}
            {view.poolLeft} {view.poolLeft === 1 ? 'note' : 'notes'} left.
          </Text>
          <Button label="Draw a note" icon="shuffle" onPress={() => act({ t: 'draw' })} />
        </Card>
      );
    }
    if (view.stage === 'preparing' && view.draft) {
      // Keyed by the note, so a fresh note starts with fresh choices.
      const key = `${view.history.length}:${view.poolLeft}:${view.draft.note.id}`;
      return finish ? <PrepareFinish key={key} view={view} onAct={act} /> : <Prepare key={key} view={view} onAct={act} />;
    }
    if (view.stage === 'guessing' && view.question) {
      return (
        <View style={{ gap: space.md }}>
          <Text style={styles.callout}>{finish ? 'Read it out loud, saying “blank” for the gaps!' : 'Read it out loud!'}</Text>
          <QuestionCard q={view.question} large />
          <Card style={{ gap: space.sm }}>
            <Text style={styles.progress}>
              {view.guessed} of {view.guessers} {finish ? 'answered' : 'guessed'}
            </Text>
            {view.choosing.length ? (
              <Text style={styles.sub}>
                {view.choosing.join(', ')} {view.choosing.length === 1 ? 'is' : 'are'} still {finish ? 'deciding' : 'choosing'}
              </Text>
            ) : null}
            {view.waitingFor.length ? <Text style={styles.sub}>Waiting for {view.waitingFor.join(', ')}</Text> : null}
            {finish ? (
              <Button label="Judge the answers now" variant="ghost" icon="ribbon-outline" onPress={() => act({ t: 'closeAnswers' })} />
            ) : (
              <Button label="Reveal now" variant="ghost" icon="eye-outline" onPress={() => act({ t: 'reveal' })} />
            )}
          </Card>
        </View>
      );
    }
    if (view.stage === 'judging' && view.judging) {
      return <Judge key={noteKey} view={view} act={act} />;
    }
    if (view.stage === 'revealed' && view.reveal) {
      const last = t.turn === t.turns && t.note === t.of;
      return (
        <View style={{ gap: space.md }}>
          {view.reveal.finish ? <FinishReveal view={view} /> : <RevealCard view={view} />}
          <Button label={last || view.poolLeft === 0 ? 'See the final scores' : 'Next'} icon="arrow-forward" onPress={() => act({ t: 'next' })} />
        </View>
      );
    }
    return null;
  }

  // ---------------------------------------------------------------- everyone else
  if (view.stage === 'draw' || view.stage === 'preparing') {
    return (
      <Card style={styles.center}>
        <Avatar name={t.readerName} color={view.players.find((p) => p.id === t.readerId)?.color ?? colors.accent} size={48} />
        <Text style={styles.big}>{t.readerName} is picking a note…</Text>
        <Text style={styles.sub}>
          {view.players.find((p) => p.id === t.readerId)?.away
            ? `${t.readerName}’s phone dropped out. If it doesn’t come back in about 30 seconds, the next person reads.`
            : finish
              ? 'Get ready to finish the quote.'
              : 'Get ready to guess who said it.'}
        </Text>
      </Card>
    );
  }
  if (view.stage === 'guessing' && view.question) {
    // Keyed by the note, so each question starts with a fresh countdown.
    return finish ? <Answering key={noteKey} view={view} act={act} /> : <Guessing key={noteKey} view={view} me={me} act={act} />;
  }
  if (view.stage === 'judging') {
    return <WaitingForJudge view={view} />;
  }
  if (view.stage === 'revealed' && view.reveal) {
    const readerAway = !!view.players.find((p) => p.id === t.readerId)?.away;
    return (
      <View style={{ gap: space.md }}>
        {view.reveal.finish ? <FinishReveal view={view} /> : <RevealCard view={view} />}
        {readerAway && view.isHost ? (
          <Button label={`Carry on for ${t.readerName}`} icon="arrow-forward" onPress={() => act({ t: 'next' })} />
        ) : (
          <Text style={styles.sub}>
            {readerAway ? `${t.readerName}’s phone dropped out. Waiting for the host to carry on…` : `Waiting for ${t.readerName} to carry on…`}
          </Text>
        )}
      </View>
    );
  }
  return null;
}

const COUNTDOWN_MS = 3_000;
/** After locking, how long to wait for the host to say so before telling the player it didn't go through. */
const CONFIRM_MS = 4_000;

/**
 * Guessing: tapping a person sends the guess straight away (so it counts even if the
 * reader reveals right then), then counts down 3 seconds before locking it. Tap someone
 * else to change (the count restarts), Lock in now to skip the wait, Cancel to take the
 * guess back. If the host never confirms the lock, the player is told to tap again,
 * instead of being left looking at a guess the host doesn't have.
 */
function Guessing({ view, me, act }: { view: PartyView; me: string; act: (a: Parameters<PartySession['act']>[1]) => void }) {
  const [pending, setPending] = useState<{ id: string; until: number } | null>(null);
  const [left, setLeft] = useState(COUNTDOWN_MS);
  /** Locked on this phone; waiting for the host to confirm it. */
  const [sent, setSent] = useState<string | null>(null);
  const [overdue, setOverdue] = useState(false);
  const actRef = useRef(act);
  useEffect(() => {
    actRef.current = act;
  });
  const locked = view.myGuessLocked;

  useEffect(() => {
    if (!pending || locked) return;
    const tick = setInterval(() => {
      const ms = pending.until - Date.now();
      if (ms <= 0) {
        clearInterval(tick);
        actRef.current({ t: 'lockGuess' });
        setSent(pending.id);
        setPending(null);
      } else {
        setLeft(ms);
      }
    }, 100);
    return () => clearInterval(tick);
  }, [pending, locked]);

  useEffect(() => {
    if (!sent || locked) return;
    const timer = setTimeout(() => setOverdue(true), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [sent, locked]);

  const pick = (id: string) => {
    if (locked) return;
    act({ t: 'guess', personId: id });
    setPending({ id, until: Date.now() + COUNTDOWN_MS });
    setLeft(COUNTDOWN_MS);
    setSent(null);
    setOverdue(false);
  };
  const lockNow = () => {
    if (!pending) return;
    act({ t: 'lockGuess' });
    setSent(pending.id);
    setPending(null);
  };
  const cancel = () => {
    act({ t: 'unguess' });
    setPending(null);
    setSent(null);
    setOverdue(false);
  };

  const failed = overdue && !locked;
  const hostHas = view.myGuess?.id ?? null;
  const selectedId = locked || failed ? hostHas : (pending?.id ?? sent ?? hostHas);
  const selected = view.people.find((p) => p.id === selectedId);
  const counting = !!pending && !locked;

  return (
    <View style={{ gap: space.md }}>
      <QuestionCard q={view.question!} large />
      {failed ? (
        <Text style={styles.failed}>That guess didn’t reach the host. Tap a person to try again.</Text>
      ) : counting && selected ? (
        <Card style={styles.countdown}>
          <Text style={styles.countdownText}>
            Locking in {selected.name}… {Math.max(1, Math.ceil(left / 1000))}
          </Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.min(100, (1 - left / COUNTDOWN_MS) * 100)}%` }]} />
          </View>
          <View style={styles.buttons}>
            <Button label="Cancel" variant="ghost" small onPress={cancel} />
            <Button label="Lock in now" icon="lock-closed-outline" small onPress={lockNow} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : (
        <Text style={styles.callout}>
          {locked && selected
            ? `You guessed ${selected.name}. Waiting for the others…`
            : sent && selected
              ? `Locking in ${selected.name}…`
              : 'Who do you think?'}
        </Text>
      )}
      <GuessList people={view.people} selectedId={selectedId} locked={locked} me={me} onGuess={pick} />
    </View>
  );
}

/** The reader picks the question line, hides words, previews, and locks it in (or skips the note). */
function Prepare({ view, onAct }: { view: PartyView; onAct: (a: Parameters<PartySession['act']>[1]) => void }) {
  const d = view.draft!;
  const note = d.note;
  const [askLineId, setAskLineId] = useState(d.askLineId);
  const [masks, setMasks] = useState<Set<string>>(() => new Set(d.masks));
  const names = useMemo(() => new Map(view.people.map((p) => [p.id, p.name])), [view.people]);
  const nameOf = (id: string) => names.get(id) ?? 'Someone';
  const answer = answerOf(note, askLineId) ?? d.answer.id;
  const answerOption = view.people.find((p) => p.id === answer) ?? d.answer;
  const localName = d.localNames[answer];
  const preview = maskQuestion(note, askLineId, answer, [...masks], nameOf);
  const askable = note.type === 'quote' ? note.lines.filter((l) => l.personId) : [];

  const toggle = (key: string) => {
    const next = new Set(masks);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setMasks(next);
  };

  return (
    <View style={{ gap: space.md }}>
      <Card style={{ gap: space.sm }}>
        <Text style={styles.kicker}>THE ANSWER</Text>
        <View style={styles.answerRow}>
          <Avatar name={answerOption.name} color={answerOption.color} size={36} />
          <Text style={styles.answer}>
            {answerOption.name}
            {localName && localName !== answerOption.name ? (
              <Text style={styles.answerLocal}>
                {'  '}({d.contributorName}: {localName})
              </Text>
            ) : null}
          </Text>
        </View>
        <Text style={styles.sub}>Added by {d.contributorName}. Only you can see this.</Text>
      </Card>

      {askable.length > 1 ? (
        <Card style={{ gap: space.sm }}>
          <Text style={styles.kicker}>ASK ABOUT WHICH LINE?</Text>
          {askable.map((l) => {
            const on = l.id === askLineId;
            return (
              <Pressable
                key={l.id}
                onPress={() => setAskLineId(l.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [styles.lineChoice, on && styles.lineChoiceOn, pressed && { opacity: 0.7 }]}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={18} color={on ? colors.accent : colors.faint} />
                <Text style={styles.lineChoiceText} numberOfLines={2}>
                  <Text style={{ fontWeight: '800' }}>{nameOf(l.personId as string)}: </Text>“{l.text}”
                </Text>
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Text style={styles.kicker}>TAP WORDS TO HIDE OR SHOW THEM</Text>
        <WordPicker note={note} masks={masks} onToggle={toggle} answer={answer} askLineId={askLineId} nameOf={nameOf} />
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={styles.kicker}>WHAT EVERYONE SEES</Text>
        <QuestionCard q={preview} />
      </View>

      <View style={styles.buttons}>
        <Button label="Skip" variant="ghost" icon="play-skip-forward-outline" onPress={() => onAct({ t: 'skip' })} />
        <Button label="Clear" variant="ghost" onPress={() => setMasks(new Set())} />
        <Button
          label="Lock it in"
          icon="lock-closed-outline"
          onPress={() => onAct({ t: 'lockIn', askLineId, masks: [...masks] })}
          style={{ flex: 1 }}
        />
      </View>
      <Text style={styles.sub}>Skipped notes are out for the rest of the game.</Text>
    </View>
  );
}

function RevealCard({ view }: { view: PartyView }) {
  const r = view.reveal!;
  const resolve = resolver(view.people);
  const iAmReader = view.turn?.iAmReader;
  const right = r.myGuess?.id === r.answer.id;
  return (
    <Card style={{ gap: space.md }}>
      <Text style={styles.kicker}>THE ANSWER</Text>
      <View style={styles.answerRow}>
        <Avatar name={r.answer.name} color={r.answer.color} size={44} />
        <Text style={styles.answerBig}>{r.answer.name}</Text>
      </View>
      {!iAmReader ? (
        <View style={styles.answerRow}>
          <Ionicons
            name={right ? 'checkmark-circle' : 'close-circle'}
            size={22}
            color={right ? colors.good : colors.explicit}
          />
          <Text style={[styles.result, { color: right ? colors.good : colors.explicit }]}>
            {right ? 'You got it! +1' : r.myGuess ? `You guessed ${r.myGuess.name}` : 'You didn’t guess'}
          </Text>
        </View>
      ) : null}
      <Text style={styles.sub}>{r.rightNames.length ? `Got it right: ${r.rightNames.join(', ')}` : 'Nobody got it.'}</Text>
      <View style={styles.noteBox}>
        <NoteBody note={r.note} resolve={resolve} revealed />
      </View>
      <Text style={styles.sub}>
        {r.note.said ? `${formatSaid(r.note.said)} · ` : ''}Added by {r.contributorName}
      </Text>
    </Card>
  );
}

function History({ view }: { view: PartyView }) {
  const resolve = resolver(view.people);
  if (!view.history.length) return <Text style={[styles.sub, { marginTop: space.lg }]}>Nothing revealed yet.</Text>;
  return (
    <View style={{ gap: space.sm }}>
      {[...view.history].reverse().map((h) => (
        <Card key={h.n} style={{ gap: space.sm }}>
          <View style={styles.historyHead}>
            <Text style={styles.kicker}>
              #{h.n} · READ BY {h.readerName.toUpperCase()}
            </Text>
            {h.right === null ? null : (
              <Ionicons name={h.right ? 'checkmark-circle' : 'close-circle'} size={20} color={h.right ? colors.good : colors.explicit} />
            )}
          </View>
          {h.finish ? (
            <>
              <QuestionCard q={h.finish.question} fills={h.finish.real} tone="real" bare />
              {h.finish.mine ? (
                <View style={{ gap: 4 }}>
                  <Text style={styles.kicker}>YOUR ANSWER</Text>
                  <QuestionCard q={h.finish.question} fills={h.finish.mine} tone={h.finish.best ? 'best' : h.finish.close ? 'close' : 'plain'} bare />
                </View>
              ) : null}
              <Text style={styles.sub}>
                {h.right === null
                  ? 'You read this one'
                  : h.finish.best
                    ? 'Your answer was the best'
                    : h.finish.close
                      ? 'Your answer was very close'
                      : h.finish.mine
                        ? 'Not picked'
                        : 'You didn’t answer'}
                {h.finish.bestName && !h.finish.best ? ` · best: ${h.finish.bestName}` : ''}
              </Text>
            </>
          ) : (
            <>
              <NoteBody note={h.note as Entry} resolve={resolve} revealed />
              <Text style={styles.sub}>
                Answer: {h.answer.name}
                {h.right === null ? ' · you read this one' : h.myGuess ? ` · you guessed ${h.myGuess.name}` : ' · you didn’t guess'}
              </Text>
            </>
          )}
        </Card>
      ))}
    </View>
  );
}

function Finished({ party, view, me }: { party: PartySession; view: PartyView; me: string }) {
  const top = Math.max(...view.players.map((p) => p.score));
  const winners = view.players.filter((p) => p.score === top);
  const leave = async () => {
    await endParty();
    router.replace('/party');
  };
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Final scores' }} />
      <Card style={styles.center}>
        <Ionicons name="trophy" size={44} color={colors.star} />
        <Text style={styles.big}>
          {top === 0 ? 'Nobody scored!' : winners.length === 1 ? `${winners[0].id === me ? 'You win' : `${winners[0].name} wins`}!` : `A tie: ${winners.map((w) => w.name).join(' & ')}`}
        </Text>
        <Text style={styles.sub}>{view.history.length} {view.history.length === 1 ? 'note' : 'notes'} played</Text>
      </Card>
      <Leaderboard players={view.players} me={me} />
      <History view={view} />
      {view.isHost ? (
        <View style={styles.buttons}>
          <Button label="Done" variant="ghost" onPress={leave} />
          <Button label="Play again" icon="refresh" onPress={() => party.act(me, { t: 'playAgain' }).catch(() => {})} style={{ flex: 1 }} />
        </View>
      ) : (
        <Button label="Leave" onPress={leave} />
      )}
      <Text style={styles.sub}>Done deletes everything from the party. Play again keeps the players and starts a new lobby.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: 2, gap: space.md, paddingBottom: 56 },
  turn: { fontSize: 13.5, fontWeight: '700', color: colors.sub, textAlign: 'center' },
  center: { alignItems: 'center', gap: space.md, paddingVertical: space.xl },
  big: { fontSize: 19, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  sub: { fontSize: 13.5, color: colors.sub, textAlign: 'center', lineHeight: 19 },
  callout: { fontSize: 16, fontWeight: '800', color: colors.accent, textAlign: 'center' },
  failed: { fontSize: 15, fontWeight: '700', color: colors.explicit, textAlign: 'center', lineHeight: 21 },
  progress: { fontSize: 16, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  kicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, color: colors.sub },
  answerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  answer: { fontSize: 18, fontWeight: '800', color: colors.ink, flexShrink: 1 },
  answerLocal: { fontSize: 14, fontWeight: '600', color: colors.sub },
  answerBig: { fontSize: 22, fontWeight: '800', color: colors.ink, flexShrink: 1 },
  result: { fontSize: 16, fontWeight: '800' },
  noteBox: { backgroundColor: '#F6F1E7', borderRadius: radius.md, padding: space.md },
  lineChoice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  lineChoiceOn: { borderColor: colors.accent, backgroundColor: '#FFF9F4' },
  lineChoiceText: { flex: 1, fontSize: 14.5, color: colors.ink },
  buttons: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  historyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countdown: { gap: space.sm, borderColor: colors.accent, backgroundColor: '#FFF9F4' },
  countdownText: { fontSize: 16, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.accentSoft, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
});
