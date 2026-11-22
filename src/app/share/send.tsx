import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NotePicker } from '@/components/NotePicker';
import { BottomBar, PairCode, PretendBanner, ShareGate, ShareProblem, Waiting } from '@/components/ShareKit';
import { Avatar, Button, Card, SectionTitle } from '@/components/ui';
import { goBack } from '@/lib/nav';
import { getParty } from '@/lib/party/session';
import { explainProblem } from '@/lib/nearby';
import { buildPackage, peopleInNotes, ShareMsg, splitIntoParts } from '@/lib/share';
import { uid, useActions, useData, useMe, useSettings } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { useShareLink } from '@/lib/useShareLink';

type Phase = 'pick' | 'find' | 'connect' | 'sending' | 'waiting' | 'done' | 'lost' | 'update' | 'problem';
type Result = { added: number; skipped: number } | 'declined';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Share with a friend: tick notes, find their phone, check the code, say which
 * person in the notes is them, send. Nothing lands in their jar until they say so.
 */
export default function SendScreen() {
  // During a party, don't even start the share connection: closing it would hang up the party.
  const [inParty] = useState(() => !!getParty());
  if (inParty) return <ShareGate hasMe transport={null} />;
  return <Send />;
}

function Send() {
  const { person } = useLocalSearchParams<{ person?: string }>();
  const { entries, peopleById } = useData();
  const { meId } = useMe();
  const { phoneId, friends } = useSettings();
  const { rememberFriend } = useActions();
  const insets = useSafeAreaInsets();
  const me = meId ? peopleById[meId] : undefined;

  const [phase, setPhase] = useState<Phase>('pick');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState({ sent: 0, total: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [lostWhy, setLostWhy] = useState('');
  const [problem, setProblem] = useState<ReturnType<typeof explainProblem> | null>(null);
  /** Who the notes went to, kept for the result after hanging up. */
  const [sentTo, setSentTo] = useState('');
  /** Which person in the notes is the friend. undefined = not answered yet (use the best guess). */
  const [friendChoice, setFriendChoice] = useState<string | null | undefined>(undefined);

  const { transport, peers, link, discover, connectTo, send, hangUp } = useShareLink({
    myName: me?.name ?? '',
    myPhoneId: phoneId,
    onMessage: (m: ShareMsg) => {
      if (m.t === 'reply') {
        setResult({ added: m.added, skipped: m.skipped });
        setPhase('done');
        hangUp();
      } else if (m.t === 'decline') {
        setResult('declined');
        setPhase('done');
        hangUp();
      } else if (m.t === 'cancel') {
        setLostWhy(`${FriendName} cancelled.`);
        setPhase('lost');
        hangUp();
      }
    },
    onLost: () => {
      if (phase === 'done' || phase === 'pick' || phase === 'find' || phase === 'problem') return;
      setLostWhy(
        phase === 'connect' && !link
          ? 'Couldn’t connect. They may have said no, or be too far away. Nothing was sent.'
          : phase === 'waiting'
            ? 'The notes were sent, but the connection dropped before your friend answered.'
            : 'The connection dropped. Nothing was added to their jar.',
      );
      setPhase('lost');
    },
    onWrongVersion: (why) => {
      setLostWhy(why);
      setPhase('update');
    },
  });

  const notes = useMemo(() => entries.filter((e) => selected.has(e.id)), [entries, selected]);
  const friendName = link?.friend?.name ?? link?.peer.name ?? (sentTo || 'your friend');
  const FriendName = friendName.charAt(0).toUpperCase() + friendName.slice(1);

  // People in the ticked notes who could be the friend (you are always you).
  const candidates = useMemo(
    () =>
      peopleInNotes(notes)
        .filter((id) => id !== meId && peopleById[id])
        .map((id) => peopleById[id])
        .sort((a, b) => a.name.localeCompare(b.name)),
    [notes, meId, peopleById],
  );
  // Best guess: the person this phone was matched to last time, else someone with their name.
  const theirPhone = link?.friend?.phoneId;
  const remembered = friends.find((f) => f.phoneId === theirPhone)?.personId;
  const theirName = link?.friend?.name.toLowerCase();
  const bestGuess =
    remembered && candidates.some((p) => p.id === remembered)
      ? remembered
      : (candidates.find((p) => p.name.toLowerCase() === theirName)?.id ?? null);
  const friendPersonId = friendChoice === undefined ? bestGuess : friendChoice;

  const gate = <ShareGate hasMe={!!me} transport={transport} />;
  if (!transport || !me) return gate;

  const startLooking = () => {
    setPhase('find');
    setFriendChoice(undefined);
    discover().catch((e) => {
      setProblem(explainProblem(e));
      setPhase('problem');
    });
  };

  const cancel = () => {
    if (link) send({ t: 'cancel' }).catch(() => {});
    hangUp();
    setPhase('pick');
  };

  const sendNotes = async () => {
    if (!link?.friend) return;
    const pkg = buildPackage(notes, peopleById, (id) => (id === meId ? 'sender' : id === friendPersonId ? 'receiver' : 'other'));
    const parts = splitIntoParts(JSON.stringify(pkg));
    const id = uid();
    if (friendPersonId) rememberFriend(link.friend.phoneId, link.friend.name, friendPersonId);
    setSentTo(link.friend.name);
    setProgress({ sent: 0, total: parts.length });
    setPhase('sending');
    try {
      await send({ t: 'offer', id, notes: pkg.notes.length, parts: parts.length });
      for (let i = 0; i < parts.length; i++) {
        await send({ t: 'part', id, i, data: parts[i] });
        setProgress({ sent: i + 1, total: parts.length });
      }
      setPhase('waiting');
    } catch {
      setLostWhy('Sending stopped part way. Nothing was added to their jar.');
      setPhase('lost');
      hangUp();
    }
  };

  // ------------------------------------------------------------------ pick
  if (phase === 'pick') {
    return (
      <View style={{ flex: 1 }}>
        <View style={styles.top}>
          <PretendBanner transport={transport} />
        </View>
        <NotePicker
          selected={selected}
          onChange={setSelected}
          initialPersonIds={person && peopleById[person] ? [person] : []}
          bottomInset={90}
        />
        <BottomBar bottom={insets.bottom}>
          <Text style={styles.barText}>{plural(selected.size, 'note', 'notes')} ticked</Text>
          <Button label="Next" icon="arrow-forward" disabled={selected.size === 0} onPress={startLooking} />
        </BottomBar>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <PretendBanner transport={transport} />

      {phase === 'find' && !link ? (
        <>
          <Waiting
            title="Looking for your friend’s phone"
            body="Ask them to open Profile → Get from a friend, and keep both phones close."
          />
          {peers.length ? (
            <Card style={{ paddingVertical: 4 }}>
              {peers.map((p, i) => (
                <Pressable
                  key={p.peerId}
                  onPress={() => {
                    setPhase('connect');
                    connectTo(p).catch(() => {
                      setLostWhy(`Could not connect to ${p.name}.`);
                      setPhase('lost');
                    });
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.peer, i < peers.length - 1 && styles.border, pressed && { opacity: 0.6 }]}>
                  <Avatar name={p.name} color={colors.paraphrase} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.peerName}>{p.name}</Text>
                    <Text style={styles.peerHint}>Tap to connect</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                </Pressable>
              ))}
            </Card>
          ) : null}
          <Button label="Change the notes" variant="ghost" onPress={cancel} />
        </>
      ) : null}

      {phase === 'connect' && !link?.code ? (
        <Waiting title={`Connecting to ${friendName}…`} body="They need to accept on their phone." onCancel={cancel} />
      ) : null}

      {phase === 'connect' && link?.code ? (
        <>
          <PairCode code={link.code} friend={friendName} />
          <Card style={{ gap: space.sm }}>
            <SectionTitle style={{ marginBottom: 0 }}>Is {friendName} in these notes?</SectionTitle>
            <Text style={styles.lead}>Notes about them land on their Me.</Text>
            {[null, ...candidates.map((p) => p.id)].map((id) => {
              const p = id ? peopleById[id] : undefined;
              const on = friendPersonId === id;
              return (
                <Pressable
                  key={id ?? 'none'}
                  onPress={() => setFriendChoice(id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [styles.choice, on && styles.choiceOn, pressed && { opacity: 0.7 }]}>
                  <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? colors.accent : colors.faint} />
                  {p ? <Avatar name={p.name} color={p.color} size={26} /> : null}
                  <Text style={styles.choiceText}>{p ? p.name : 'No, they’re not'}</Text>
                </Pressable>
              );
            })}
          </Card>
          <Text style={styles.summary}>
            {plural(notes.length, 'note', 'notes')} · {plural(peopleInNotes(notes).length, 'person', 'people')}
          </Text>
          <Button label={`Send ${plural(notes.length, 'note', 'notes')}`} icon="paper-plane-outline" onPress={sendNotes} />
          <Button label="Cancel" variant="ghost" onPress={cancel} />
        </>
      ) : null}

      {phase === 'sending' ? (
        <Waiting title={`Sending… ${progress.sent} of ${progress.total}`} body="Keep both phones close." />
      ) : null}

      {phase === 'waiting' ? (
        <Waiting
          title="Sent!"
          body={`Waiting for ${friendName} to look through them. Nothing lands in their jar until they say so.`}
        />
      ) : null}

      {phase === 'done' && result ? (
        <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
          <Ionicons
            name={result === 'declined' ? 'hand-left-outline' : 'checkmark-circle'}
            size={44}
            color={result === 'declined' ? colors.sub : colors.good}
          />
          <Text style={styles.doneTitle}>
            {result === 'declined'
              ? `${FriendName} said no thanks`
              : `${FriendName} added ${plural(result.added, 'note', 'notes')}`}
          </Text>
          {result !== 'declined' && result.skipped ? (
            <Text style={styles.hint}>{plural(result.skipped, 'note was', 'notes were')} left out (already there, or unticked).</Text>
          ) : null}
          <View style={styles.row}>
            <Button label="Send more" variant="ghost" onPress={() => setPhase('pick')} />
            <Button label="Done" onPress={goBack} />
          </View>
        </Card>
      ) : null}

      {phase === 'problem' && problem ? <ShareProblem problem={problem} onRetry={startLooking} /> : null}

      {phase === 'lost' || phase === 'update' ? (
        <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
          <Ionicons name={phase === 'update' ? 'download-outline' : 'cloud-offline-outline'} size={40} color={colors.sub} />
          <Text style={styles.doneTitle}>{phase === 'update' ? 'One phone needs updating' : 'Lost the connection'}</Text>
          <Text style={styles.hint}>{lostWhy}</Text>
          <View style={styles.row}>
            <Button label="Change the notes" variant="ghost" onPress={() => setPhase('pick')} />
            <Button label="Try again" onPress={startLooking} />
          </View>
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  content: { padding: space.lg, paddingTop: 2, gap: space.md, paddingBottom: 48 },
  barText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  peer: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  border: { borderBottomWidth: 1, borderBottomColor: colors.border },
  peerName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  peerHint: { fontSize: 13, color: colors.sub },
  hint: { fontSize: 13.5, color: colors.sub, textAlign: 'center', lineHeight: 19 },
  lead: { fontSize: 13.5, color: colors.sub, lineHeight: 19 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  choiceOn: { borderColor: colors.accent, backgroundColor: '#FFF9F4' },
  choiceText: { fontSize: 15, fontWeight: '700', color: colors.ink, flex: 1 },
  summary: { fontSize: 13.5, color: colors.sub, textAlign: 'center' },
  doneTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  row: { flexDirection: 'row', gap: space.md },
});
