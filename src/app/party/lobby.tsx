import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router, Stack } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PartyBanner, Tag } from '@/components/party/PartyKit';
import { StepButton, SwitchRow, ui } from '@/components/SettingsKit';
import { Avatar, Button, Card, EmptyState, SectionTitle, Segmented } from '@/components/ui';
import { notify } from '@/lib/confirm';
import { useParty, usePartyView } from '@/lib/party/session';
import { MAX_PLAYERS, MIN_PLAYERS, PARTY_MODES, PartyMode } from '@/lib/party/types';
import { useSettings } from '@/lib/store';
import { colors, space } from '@/lib/theme';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The lobby: who's in, everyone's notes, the host's settings, and Start. */
export default function LobbyScreen() {
  const { phoneId } = useSettings();
  const party = useParty();
  const view = usePartyView(phoneId);
  const phase = view?.phase;

  // The game started (or this was opened mid-game): go to the game screen.
  useEffect(() => {
    if (phase === 'playing' || phase === 'ended') router.replace('/party/play');
  }, [phase]);

  if (!party || !view) {
    return (
      <EmptyState icon="sparkles-outline" title="No party right now" body="Host one from the Party tab.">
        <Button label="Party tab" onPress={() => router.replace('/party')} />
      </EmptyState>
    );
  }

  const me = view.players.find((p) => p.id === phoneId);
  const s = view.settings;
  const act = (a: Parameters<typeof party.act>[1]) => party.act(phoneId, a).catch(() => {});
  const questions = view.players.length * s.laps * s.perRound;
  const everyoneReady = view.players.every((p) => p.ready);
  const blocker =
    view.players.length < MIN_PLAYERS
      ? `Needs at least ${MIN_PLAYERS} players. Add a pretend player to try it.`
      : !everyoneReady
        ? `Waiting for ${view.players
            .filter((p) => !p.ready)
            .map((p) => (p.id === phoneId ? 'you' : p.name))
            .join(', ')} to add notes (or tap Play without adding notes).`
        : view.summary.notes === 0
          ? 'Nobody has added any notes yet.'
          : null;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: view.name }} />
      <PartyBanner party={party} />

      <Card style={{ alignItems: 'center', gap: 4 }}>
        <Text style={styles.codeLabel}>PARTY CODE</Text>
        <Text style={styles.code}>{`${view.code.slice(0, 3)} ${view.code.slice(3)}`}</Text>
        <CopyCode code={view.code} />
        <Text style={styles.hint}>
          {view.isHost
            ? 'Friends open Party → Join a party, pick this one and type this code.'
            : 'You’re in. Waiting for the host to start.'}
        </Text>
      </Card>

      <View>
        <SectionTitle>Players</SectionTitle>
        <Card style={{ paddingVertical: 4 }}>
          {view.players.map((p, i) => (
            <View key={p.id} style={[styles.player, i < view.players.length - 1 && ui.rowBorder]}>
              <Avatar name={p.name} color={p.color} size={36} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.nameRow}>
                  <Text style={styles.name} numberOfLines={1}>
                    {p.name}
                  </Text>
                  {p.id === phoneId ? <Tag label="you" /> : null}
                  {p.isHost ? <Tag label="host" tone="accent" /> : null}
                  {p.isBot ? <Tag label="pretend" tone="blue" /> : null}
                  {p.away ? <Tag label="away" /> : null}
                </View>
                <Text style={styles.status}>
                  {p.ready ? `Ready · ${plural(p.notes, 'note', 'notes')}` : 'Adding notes…'}
                </Text>
              </View>
              {p.ready ? <Ionicons name="checkmark-circle" size={22} color={colors.good} /> : null}
              {view.isHost && p.isBot ? (
                <Pressable
                  onPress={() => party.removeBot(p.id).catch(() => {})}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${p.name}`}>
                  <Ionicons name="close" size={20} color={colors.faint} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </Card>
        {view.isHost && view.players.length < MAX_PLAYERS ? (
          <Button
            label="Add a pretend player"
            icon="person-add-outline"
            variant="ghost"
            small
            onPress={() => party.addBot()}
            style={{ marginTop: space.sm, alignSelf: 'flex-start' }}
          />
        ) : null}
      </View>

      <View>
        <SectionTitle>Your notes</SectionTitle>
        <Card style={{ gap: space.md }}>
          {me?.ready ? (
            <>
              <Text style={styles.body}>
                {me.notes ? `You added ${plural(me.notes, 'note', 'notes')}. You're ready.` : 'You’re playing without adding notes.'}
              </Text>
              <Button
                label="Change my notes"
                variant="ghost"
                icon="create-outline"
                onPress={async () => {
                  await act({ t: 'unready' });
                  router.push('/party/add');
                }}
              />
            </>
          ) : (
            <>
              <Text style={styles.body}>Pick notes from your jar for everyone to guess. Only the host’s phone keeps them, and only until the game ends.</Text>
              <Button label="Add notes" icon="add-circle-outline" onPress={() => router.push('/party/add')} />
              <Button label="Play without adding notes" variant="ghost" small onPress={() => act({ t: 'ready' })} />
            </>
          )}
        </Card>
      </View>

      <View>
        <SectionTitle>Settings{view.isHost ? '' : ' (the host chooses)'}</SectionTitle>
        <Card style={ui.card}>
          <View style={[styles.mode, ui.rowBorder]}>
            <Text style={ui.inlineLabel}>Game</Text>
            {view.isHost ? (
              <Segmented<PartyMode>
                value={s.mode ?? 'who'}
                onChange={(mode) => act({ t: 'settings', settings: { mode } })}
                options={PARTY_MODES.map((m) => ({ value: m.value, label: m.label }))}
              />
            ) : (
              <Text style={styles.modeName}>{PARTY_MODES.find((m) => m.value === (s.mode ?? 'who'))?.label}</Text>
            )}
            <Text style={styles.body}>{PARTY_MODES.find((m) => m.value === (s.mode ?? 'who'))?.about}</Text>
          </View>
          <View style={[ui.inline, ui.rowBorder]}>
            <Text style={ui.inlineLabel}>Notes per turn</Text>
            {view.isHost ? (
              <StepButton icon="remove" label="Fewer notes per turn" disabled={s.perRound <= 1} onPress={() => act({ t: 'settings', settings: { perRound: s.perRound - 1 } })} />
            ) : null}
            <Text style={styles.value}>{s.perRound}</Text>
            {view.isHost ? (
              <StepButton icon="add" label="More notes per turn" disabled={s.perRound >= 5} onPress={() => act({ t: 'settings', settings: { perRound: s.perRound + 1 } })} />
            ) : null}
          </View>
          <View style={[ui.inline, ui.rowBorder]}>
            <Text style={ui.inlineLabel}>Times everyone reads</Text>
            {view.isHost ? (
              <StepButton icon="remove" label="Fewer times around" disabled={s.laps <= 1} onPress={() => act({ t: 'settings', settings: { laps: s.laps - 1 } })} />
            ) : null}
            <Text style={styles.value}>{s.laps}</Text>
            {view.isHost ? (
              <StepButton icon="add" label="More times around" disabled={s.laps >= 3} onPress={() => act({ t: 'settings', settings: { laps: s.laps + 1 } })} />
            ) : null}
          </View>
          <SwitchRow
            icon="flame-outline"
            label="Allow explicit notes"
            hint="Off: [E] notes can't be added. Applies to notes added after changing it."
            value={s.allowExplicit}
            disabled={!view.isHost}
            onChange={(v) => act({ t: 'settings', settings: { allowExplicit: v } })}
            last
          />
        </Card>
      </View>

      <Text style={styles.summary}>
        {plural(view.summary.notes, 'note', 'notes')} · {plural(view.summary.people, 'person', 'people')} ·{' '}
        {view.summary.ready} of {view.summary.players} ready
      </Text>
      {view.summary.notes > 0 && view.summary.notes < questions ? (
        <Text style={styles.warn}>
          {plural(questions, 'question', 'questions')} planned but only {plural(view.summary.notes, 'note', 'notes')}: the game
          ends early when they run out.
        </Text>
      ) : null}

      {view.isHost ? (
        <View style={{ gap: space.sm }}>
          <Button label="Start the game" icon="play" disabled={!!blocker} onPress={() => act({ t: 'start' })} />
          {blocker ? <Text style={styles.hint}>{blocker}</Text> : null}
        </View>
      ) : (
        <Text style={styles.hint}>Waiting for the host to start.</Text>
      )}
    </ScrollView>
  );
}

/** Copies the 6 digits, to paste into a message to friends. Says "Copied" for a moment. */
function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(code);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Could not copy the code');
    }
  };
  return <Button label={copied ? 'Copied' : 'Copy code'} icon={copied ? 'checkmark' : 'copy-outline'} variant="ghost" small onPress={copy} />;
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: 2, gap: space.lg, paddingBottom: 48 },
  codeLabel: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8, color: colors.sub },
  code: { fontSize: 32, fontWeight: '800', color: colors.ink, letterSpacing: 3 },
  hint: { fontSize: 13, color: colors.sub, textAlign: 'center', lineHeight: 18 },
  player: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  name: { fontSize: 16, fontWeight: '800', color: colors.ink, flexShrink: 1 },
  status: { fontSize: 13, color: colors.sub },
  body: { fontSize: 14, color: colors.sub, lineHeight: 20 },
  mode: { gap: space.sm, paddingVertical: 12 },
  modeName: { fontSize: 17, fontWeight: '800', color: colors.ink },
  value: { fontSize: 17, fontWeight: '800', color: colors.ink, minWidth: 24, textAlign: 'center' },
  summary: { fontSize: 14.5, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  warn: { fontSize: 13, color: colors.explicit, textAlign: 'center', lineHeight: 18 },
});
