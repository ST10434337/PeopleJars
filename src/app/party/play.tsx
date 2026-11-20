import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { NoteBody } from '@/components/EntryCard';
import { GuessList, Leaderboard, PartyBanner, QuestionCard } from '@/components/party/PartyKit';
import { WordPicker } from '@/components/party/WordPicker';
import { Avatar, Button, Card, EmptyState, Segmented } from '@/components/ui';
import { confirm } from '@/lib/confirm';
import { formatWhen } from '@/lib/dates';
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
      <Segmented options={PANES} value={pane} onChange={setPane} />

      {pane === 'scores' ? <Leaderboard players={view.players} me={phoneId} /> : null}
      {pane === 'history' ? <History view={view} /> : null}
      {pane === 'game' ? <Game party={party} view={view} me={phoneId} /> : null}

      {pane === 'game' && view.isHost ? (
        <Button
          label="End the game now"
          variant="ghost"
          small
          style={{ alignSelf: 'center', marginTop: space.xl }}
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

  // ---------------------------------------------------------------- reader
  if (t.iAmReader) {
    if (view.stage === 'draw') {
      return (
        <Card style={styles.center}>
          <Ionicons name="hand-left-outline" size={36} color={colors.accent} />
          <Text style={styles.big}>Your turn to read</Text>
          <Text style={styles.sub}>
            You’ll see who said it, hide anything that gives it away, then read it out. {view.poolLeft} {view.poolLeft === 1 ? 'note' : 'notes'} left.
          </Text>
          <Button label="Draw a note" icon="shuffle" onPress={() => act({ t: 'draw' })} />
        </Card>
      );
    }
    if (view.stage === 'preparing' && view.draft) {
      // Keyed by the note, so a fresh note starts with fresh choices.
      return <Prepare key={`${view.history.length}:${view.poolLeft}:${view.draft.note.id}`} view={view} onAct={act} />;
    }
    if (view.stage === 'guessing' && view.question) {
      return (
        <View style={{ gap: space.md }}>
          <Text style={styles.callout}>Read it out loud!</Text>
          <QuestionCard q={view.question} large />
          <Card style={{ gap: space.sm }}>
            <Text style={styles.progress}>
              {view.guessed} of {view.guessers} guessed
            </Text>
            {view.waitingFor.length ? <Text style={styles.sub}>Waiting for {view.waitingFor.join(', ')}</Text> : null}
            <Button label="Reveal now" variant="ghost" icon="eye-outline" onPress={() => act({ t: 'reveal' })} />
          </Card>
        </View>
      );
    }
    if (view.stage === 'revealed' && view.reveal) {
      const last = t.turn === t.turns && t.note === t.of;
      return (
        <View style={{ gap: space.md }}>
          <RevealCard view={view} />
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
        <Text style={styles.sub}>Get ready to guess who said it.</Text>
      </Card>
    );
  }
  if (view.stage === 'guessing' && view.question) {
    return (
      <View style={{ gap: space.md }}>
        <QuestionCard q={view.question} large />
        <Text style={styles.callout}>
          {view.myGuess ? `You guessed ${view.myGuess.name}. Waiting for the others…` : 'Who do you think?'}
        </Text>
        <GuessList people={view.people} myGuess={view.myGuess} me={me} onGuess={(id) => act({ t: 'guess', personId: id })} />
      </View>
    );
  }
  if (view.stage === 'revealed' && view.reveal) {
    const readerAway = !!view.players.find((p) => p.id === t.readerId)?.away;
    return (
      <View style={{ gap: space.md }}>
        <RevealCard view={view} />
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
        {r.note.saidAt ? `${formatWhen(r.note.saidAt, r.note.hasTime)} · ` : ''}Added by {r.contributorName}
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
          <NoteBody note={h.note as Entry} resolve={resolve} revealed />
          <Text style={styles.sub}>
            Answer: {h.answer.name}
            {h.right === null ? ' · you read this one' : h.myGuess ? ` · you guessed ${h.myGuess.name}` : ' · you didn’t guess'}
          </Text>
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
});
