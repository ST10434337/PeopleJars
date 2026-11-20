import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Card, EmptyState } from '@/components/ui';
import { confirm, notify } from '@/lib/confirm';
import { minutesAgo } from '@/lib/dates';
import { getTransport } from '@/lib/nearby';
import {
  discardSavedParty,
  endParty,
  forgetRememberedParty,
  hostParty,
  joinTransport,
  resumeParty,
  useParty,
  usePartyView,
  useRememberedParty,
  useSavedParty,
} from '@/lib/party/session';
import { useData, useMe, useSettings } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';

/**
 * The Party tab: host or join a Jar Party, get back to the one you're in, or
 * pick one up again after the app closed (resume as host, rejoin as a player).
 */
export default function PartyScreen() {
  const { peopleById } = useData();
  const { meId } = useMe();
  const { phoneId } = useSettings();
  const me = meId ? peopleById[meId] : undefined;
  const view = usePartyView(phoneId);
  const party = useParty();
  const [name, setName] = useState('');
  // Real Nearby: friends' phones. Development without it: the pretend party to join.
  const [nearby] = useState(() => getTransport()?.kind === 'nearby');
  const [canJoin] = useState(() => !!joinTransport());
  const [busy, setBusy] = useState(false);
  const saved = useSavedParty();
  const remembered = useRememberedParty();

  if (!me) {
    return (
      <EmptyState
        icon="sparkles-outline"
        title="First, who are you?"
        body="You play under your Me name, and notes you said count as yours. Pick which person in your jar is you.">
        <Button label="Choose who I am" icon="person-circle-outline" onPress={() => router.push('/settings/me')} />
      </EmptyState>
    );
  }

  const host = async () => {
    setBusy(true);
    try {
      await hostParty(name.trim() || `${me.name}'s party`, { id: phoneId, name: me.name });
      router.push('/party/lobby');
    } catch (e) {
      notify('Couldn’t start the party', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const resume = async () => {
    setBusy(true);
    try {
      const session = await resumeParty();
      if (session) router.push('/party/lobby');
      else notify('Couldn’t pick the party up again', 'It may have been too long ago. Host a new one.');
    } finally {
      setBusy(false);
    }
  };

  if (view && party) {
    const isPlayer = party.role === 'player';
    const where = view.phase === 'lobby' ? 'In the lobby' : view.phase === 'playing' ? 'Playing now' : 'Finished';
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={{ gap: space.md, alignItems: 'center', paddingVertical: space.xl }}>
          <Ionicons name="sparkles" size={40} color={colors.accent} />
          <Text style={styles.title}>{view.name}</Text>
          <Text style={styles.sub}>
            {where} · {view.players.length} {view.players.length === 1 ? 'player' : 'players'}
          </Text>
          <Button
            label={view.phase === 'lobby' ? 'Back to the lobby' : 'Back to the game'}
            icon="arrow-forward"
            onPress={() => router.push(view.phase === 'lobby' ? '/party/lobby' : '/party/play')}
          />
          <Button
            label={isPlayer ? 'Leave the party' : 'End the party'}
            variant="ghost"
            small
            onPress={() =>
              isPlayer
                ? confirm('Leave the party?', 'You can rejoin while it’s in the lobby.', 'Leave', () => {
                    endParty().catch(() => {});
                  })
                : confirm('End the party?', 'The game stops for everyone and everything added to it is deleted.', 'End', () => {
                    endParty().catch(() => {});
                  })
            }
          />
        </Card>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.hero}>
        <Ionicons name="sparkles" size={40} color={colors.accent} />
        <Text style={styles.title}>Jar Party</Text>
        <Text style={styles.lead}>
          Everyone adds notes from their own jar. One person reads, the rest guess who said it. Points for every right guess.
          Nothing is kept when the game ends.
        </Text>
      </View>

      {saved ? (
        <Card style={[styles.resume, { gap: space.md }]}>
          <Text style={styles.cardTitle}>Pick up “{saved.name}”?</Text>
          <Text style={styles.hint}>
            The app closed {minutesAgo(saved.savedAt)} while you were hosting ({saved.phase === 'playing' ? 'mid-game' : 'in the lobby'}, {saved.players}{' '}
            players). Resume and everyone’s phones can rejoin with their scores. Otherwise it’s deleted after 30 minutes.
          </Text>
          <View style={styles.row}>
            <Button label="Discard" variant="ghost" disabled={busy} onPress={() => discardSavedParty().catch(() => {})} />
            <Button label={busy ? 'Resuming…' : 'Resume'} icon="play" disabled={busy} onPress={resume} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : null}

      {remembered && canJoin ? (
        <Card style={[styles.resume, { gap: space.md }]}>
          <Text style={styles.cardTitle}>Rejoin “{remembered.name}”?</Text>
          <Text style={styles.hint}>You were in it {minutesAgo(remembered.at)}. Rejoining keeps your score.</Text>
          <View style={styles.row}>
            <Button label="Forget it" variant="ghost" onPress={forgetRememberedParty} />
            <Button
              label="Rejoin"
              icon="refresh"
              onPress={() => router.push({ pathname: '/party/join', params: { rejoin: '1' } })}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      ) : null}

      <Card style={{ gap: space.md }}>
        <Text style={styles.cardTitle}>Host a party</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={`${me.name}'s party`}
          placeholderTextColor={colors.faint}
          style={styles.input}
          maxLength={40}
          accessibilityLabel="Party name"
        />
        <Button label={busy ? 'Starting…' : 'Host a party'} icon="sparkles-outline" disabled={busy} onPress={host} />
        <Text style={styles.hint}>
          {nearby
            ? 'Friends join from their own phones with your party code (no internet needed). You can add pretend players too.'
            : 'This build can’t reach friends’ phones (Expo Go or a browser), so you play against pretend players.'}
        </Text>
      </Card>

      <Card style={[{ gap: space.md }, !canJoin && { opacity: 0.55 }]}>
        <Text style={styles.cardTitle}>Join a party</Text>
        <Text style={styles.hint}>
          {!canJoin
            ? 'Joining needs the installed app.'
            : nearby
              ? 'Find a friend’s party nearby and type the code from their screen.'
              : 'Testing mode: join a pretend party (“Josh’s party”) hosted on this phone.'}
        </Text>
        {canJoin ? <Button label="Join a party" icon="enter-outline" variant="secondary" onPress={() => router.push('/party/join')} /> : null}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: 48 },
  hero: { alignItems: 'center', gap: space.sm, paddingTop: space.md },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  sub: { fontSize: 14, color: colors.sub },
  lead: { fontSize: 14.5, color: colors.sub, textAlign: 'center', lineHeight: 21 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.bg,
  },
  hint: { fontSize: 13, color: colors.sub, lineHeight: 18 },
  resume: { borderColor: colors.accent, backgroundColor: '#FFF9F4' },
  row: { flexDirection: 'row', gap: space.sm },
});
