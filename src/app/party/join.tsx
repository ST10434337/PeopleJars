import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ShareProblem, Waiting } from '@/components/ShareKit';
import { Avatar, Button, Card, EmptyState } from '@/components/ui';
import { explainProblem } from '@/lib/nearby';
import { JoinResult, Lobby, PartyClient } from '@/lib/party/client';
import { PRETEND_CODE } from '@/lib/party/pretendParty';
import { becomePlayer, getParty, joinTransport } from '@/lib/party/session';
import { useData, useMe, useSettings } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';

const WHY: Record<Exclude<JoinResult, 'ok'>, string> = {
  code: 'That code doesn’t match. Check the host’s lobby screen.',
  started: 'That party has already started. New players can only join in the lobby.',
  full: 'That party is full (8 players).',
  version: 'That party is on a different version of People Jars. Update both phones.',
  failed: 'Couldn’t reach that party. Keep the phones close and try again.',
};

/** Join a friend's party: pick it from the parties nearby, type the code from their screen. */
export default function JoinScreen() {
  const { peopleById } = useData();
  const { meId } = useMe();
  const { phoneId } = useSettings();
  const me = meId ? peopleById[meId] : undefined;
  const [client] = useState(() => {
    const t = joinTransport();
    return t && me && !getParty() ? new PartyClient(t, { id: phoneId, name: me.name }) : null;
  });
  const [, setTick] = useState(0);
  const [problem, setProblem] = useState<ReturnType<typeof explainProblem> | null>(null);
  const [chosen, setChosen] = useState<Lobby | null>(null);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  const joined = useRef(false);
  const [alreadyIn] = useState(() => !!getParty());

  useEffect(() => {
    if (!client) return;
    const off = client.subscribe(() => setTick((n) => n + 1));
    client.look().catch((e) => setProblem(explainProblem(e)));
    return () => {
      off();
      if (!joined.current) client.destroy().catch(() => {});
    };
  }, [client]);

  if (!me) {
    return (
      <EmptyState icon="person-circle-outline" title="First, who are you?" body="You join under your Me name.">
        <Button label="Choose who I am" onPress={() => router.push('/settings/me')} />
      </EmptyState>
    );
  }
  if (alreadyIn) {
    return (
      <EmptyState icon="sparkles-outline" title="You’re already in a party" body="Leave it from the Party tab first.">
        <Button label="Party tab" onPress={() => router.replace('/party')} />
      </EmptyState>
    );
  }
  if (!client) {
    return <EmptyState icon="radio-outline" title="Joining needs the installed app" body="Phone-to-phone parties use Nearby, which Expo Go and the browser don't have." />;
  }

  const look = () => {
    setProblem(null);
    client.look().catch((e) => setProblem(explainProblem(e)));
  };

  const join = async () => {
    if (!chosen || code.length !== 6) return;
    setJoining(true);
    setError('');
    const r = await client.join(chosen, code);
    if (r === 'ok') {
      joined.current = true;
      await becomePlayer(client);
      router.replace('/party/lobby');
      return;
    }
    setJoining(false);
    setError(WHY[r]);
    if (r !== 'code') {
      setChosen(null);
      look();
    }
  };

  const pretend = client.kind === 'pretend';

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {pretend ? (
        <View style={styles.banner}>
          <Ionicons name="construct-outline" size={16} color={colors.paraphrase} />
          <Text style={styles.bannerText}>Testing mode: “Josh’s party” is pretend, hosted on this phone. Its code is {PRETEND_CODE}.</Text>
        </View>
      ) : null}

      {problem ? <ShareProblem problem={problem} onRetry={look} /> : null}

      {!problem && !chosen ? (
        <>
          <Waiting title="Looking for parties nearby" body="Ask the host to open their lobby, and keep the phones close." />
          {client.lobbies.length ? (
            <Card style={{ paddingVertical: 4 }}>
              {client.lobbies.map((l, i) => (
                <Pressable
                  key={l.peerId}
                  onPress={() => {
                    setChosen(l);
                    setCode('');
                    setError('');
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.lobby, i < client.lobbies.length - 1 && styles.border, pressed && { opacity: 0.6 }]}>
                  <Avatar name={l.name} color={colors.accent} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lobbyName}>{l.name}</Text>
                    <Text style={styles.hint}>Tap to join</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                </Pressable>
              ))}
            </Card>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </>
      ) : null}

      {chosen ? (
        <Card style={{ gap: space.md }}>
          <Text style={styles.title}>Join {chosen.name}</Text>
          <Text style={styles.hint}>Type the 6-digit code from the host’s lobby screen.</Text>
          <TextInput
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="000 000"
            placeholderTextColor={colors.faint}
            keyboardType="number-pad"
            autoFocus
            maxLength={6}
            style={styles.code}
            accessibilityLabel="Party code"
            onSubmitEditing={join}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.row}>
            <Button
              label="Back"
              variant="ghost"
              disabled={joining}
              onPress={() => {
                setChosen(null);
                look();
              }}
            />
            <Button
              label={joining ? 'Joining…' : 'Join'}
              icon="enter-outline"
              disabled={joining || code.length !== 6}
              onPress={join}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: 2, gap: space.md, paddingBottom: 48 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.paraphraseSoft,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bannerText: { flex: 1, fontSize: 12.5, color: colors.paraphrase, fontWeight: '600' },
  lobby: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  border: { borderBottomWidth: 1, borderBottomColor: colors.border },
  lobbyName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  hint: { fontSize: 13, color: colors.sub },
  code: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 12,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 6,
    textAlign: 'center',
    color: colors.ink,
    backgroundColor: colors.bg,
  },
  error: { fontSize: 13.5, color: colors.explicit, textAlign: 'center', lineHeight: 19 },
  row: { flexDirection: 'row', gap: space.sm },
});
