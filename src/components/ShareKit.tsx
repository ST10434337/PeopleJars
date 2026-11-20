import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';

import type { Transport } from '@/lib/nearby';
import { useParty } from '@/lib/party/session';
import { colors, radius, space } from '@/lib/theme';

import { Button, Card, EmptyState } from './ui';

/** Shown while the connection is the pretend one, so nobody mistakes Josh for a real phone. */
export function PretendBanner({ transport }: { transport: Transport | null }) {
  if (transport?.kind !== 'pretend') return null;
  return (
    <View style={styles.banner}>
      <Ionicons name="construct-outline" size={16} color={colors.paraphrase} />
      <Text style={styles.bannerText}>
        Testing mode: “Josh” is a pretend phone. Real phones work in the installed app, not in Expo Go or a browser.
      </Text>
    </View>
  );
}

/** The 4 digits both phones show. */
export function PairCode({ code, friend }: { code: string; friend: string }) {
  return (
    <Card style={{ alignItems: 'center', gap: space.sm }}>
      <Text style={styles.codeLabel}>CHECK THE CODE</Text>
      <Text style={styles.code} accessibilityLabel={`Code ${code.split('').join(' ')}`}>
        {code.split('').join(' ')}
      </Text>
      <Text style={styles.codeHint}>{friend}’s phone should show the same code.</Text>
    </Card>
  );
}

export function Waiting({ title, body, onCancel }: { title: string; body?: string; onCancel?: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.waitTitle}>{title}</Text>
      {body ? <Text style={styles.waitBody}>{body}</Text> : null}
      {onCancel ? <Button label="Cancel" variant="ghost" small onPress={onCancel} /> : null}
    </Card>
  );
}

/** Sharing needs to know who you are (your name goes to your friend), and a connection. */
export function ShareGate({ hasMe, transport }: { hasMe: boolean; transport: Transport | null }) {
  // Sharing and a party use the same radio: sharing would cut the party off.
  const party = useParty();
  if (party) {
    return (
      <EmptyState
        icon="sparkles-outline"
        title="You’re in a party"
        body="Sharing and a party can’t use Nearby at the same time. Leave or end the party first.">
        <Button label="Party tab" onPress={() => router.replace('/party')} />
      </EmptyState>
    );
  }
  if (!transport) {
    return (
      <EmptyState
        icon="radio-outline"
        title="Coming soon"
        body="Sharing phone to phone arrives with the Nearby update. Nothing has been sent."
      />
    );
  }
  if (!hasMe) {
    return (
      <EmptyState
        icon="person-circle-outline"
        title="First, who are you?"
        body="Your friend sees your name, and notes about you land on your Me. Pick which person in your jar is you.">
        <Button label="Choose who I am" icon="person-circle-outline" onPress={() => router.push('/settings/me')} />
      </EmptyState>
    );
  }
  return null;
}

/** Something stopped Nearby from starting: a permission, Play services, or Bluetooth/Wi-Fi switched off. */
export function ShareProblem({
  problem,
  onRetry,
}: {
  problem: { title: string; body: string; openSettings: boolean; detail?: string };
  onRetry: () => void;
}) {
  return (
    <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
      <Ionicons name="bluetooth-outline" size={40} color={colors.sub} />
      <Text style={styles.waitTitle}>{problem.title}</Text>
      <Text style={styles.waitBody}>{problem.body}</Text>
      {problem.detail ? (
        <Text style={styles.detail} selectable>
          Details: {problem.detail}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.md }}>
        {problem.openSettings ? (
          <Button label="Open settings" variant="ghost" onPress={() => Linking.openSettings().catch(() => {})} />
        ) : null}
        <Button label="Try again" onPress={onRetry} />
      </View>
    </Card>
  );
}

/** A bar pinned to the bottom of the screen. */
export function BottomBar({ children, bottom }: { children: React.ReactNode; bottom: number }) {
  return <View style={[styles.bar, { paddingBottom: Math.max(bottom, space.md) }]}>{children}</View>;
}

const styles = StyleSheet.create({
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
  codeLabel: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8, color: colors.sub },
  code: { fontSize: 40, fontWeight: '800', color: colors.ink, letterSpacing: 4 },
  codeHint: { fontSize: 13.5, color: colors.sub, textAlign: 'center' },
  waitTitle: { fontSize: 17, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  waitBody: { fontSize: 14, color: colors.sub, textAlign: 'center', lineHeight: 20 },
  detail: { fontSize: 11.5, color: colors.faint, textAlign: 'center' },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
