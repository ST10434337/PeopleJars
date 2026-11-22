import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NoteBody } from '@/components/EntryCard';
import { PersonMatchRow } from '@/components/PersonMatch';
import { PersonPicker } from '@/components/PersonPicker';
import { useGuard } from '@/components/SettingsKit';
import { BottomBar, PairCode, PretendBanner, ShareGate, ShareProblem, Waiting } from '@/components/ShareKit';
import { Button, Card, SectionTitle } from '@/components/ui';
import { formatSaid } from '@/lib/said';
import { useNoteResolve } from '@/lib/me';
import { noteSignature } from '@/lib/model';
import { goBack } from '@/lib/nav';
import { getParty } from '@/lib/party/session';
import { explainProblem } from '@/lib/nearby';
import { acceptPackage, NEW_PERSON as NEW, readPackage, SharedPerson, SharePackage } from '@/lib/share';
import { uid, useActions, useData, useLock, useMe, useSettings } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { Person } from '@/lib/types';
import { useShareLink } from '@/lib/useShareLink';

type Phase = 'waiting' | 'receiving' | 'preview' | 'done' | 'lost' | 'update' | 'problem';
type Outcome = { added: number; newPeople: string[] } | 'declined';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Get from a friend: your phone is visible while this screen is open. A friend
 * connects and sends notes; you see them first, match their people to yours,
 * untick anything you don't want, and only then do they go in your jar.
 */
export default function ReceiveScreen() {
  // During a party, don't even start the share connection: closing it would hang up the party.
  const [inParty] = useState(() => !!getParty());
  if (inParty) return <ShareGate hasMe transport={null} />;
  return <Receive />;
}

function Receive() {
  const { people, peopleById, allEntries } = useData();
  const { meId } = useMe();
  const { phoneId, friends } = useSettings();
  const { hasPasscode, unlocked } = useLock();
  const { addEntries, rememberFriend } = useActions();
  const { guarded, modal } = useGuard();
  const insets = useSafeAreaInsets();
  const resolveLocal = useNoteResolve();
  const me = meId ? peopleById[meId] : undefined;

  const [phase, setPhase] = useState<Phase>('waiting');
  const [progress, setProgress] = useState({ got: 0, total: 0 });
  const [pkg, setPkg] = useState<SharePackage | null>(null);
  const [from, setFrom] = useState<{ phoneId: string; name: string }>({ phoneId: '', name: 'Your friend' });
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [dupes, setDupes] = useState<Set<string>>(new Set());
  const [matching, setMatching] = useState<SharedPerson | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [lostWhy, setLostWhy] = useState('');
  const [problem, setProblem] = useState<ReturnType<typeof explainProblem> | null>(null);
  /** Connect was tapped and the connection hasn't happened yet. */
  const [accepting, setAccepting] = useState(false);
  const [senderGone, setSenderGone] = useState(false);
  const inbox = useRef<{ id: string; parts: string[]; got: number; expected: number } | null>(null);
  /** The id of the package being looked at, for the answer. */
  const offerId = useRef('');

  /** Who a person from the package becomes here, before you change anything. */
  const defaultTarget = (p: SharedPerson, senderPhoneId: string): string => {
    if (p.role === 'receiver' && meId) return meId;
    if (p.role === 'sender') {
      const known = friends.find((f) => f.phoneId === senderPhoneId && peopleById[f.personId]);
      if (known) return known.personId;
    }
    const sameName = people.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
    return sameName ? sameName.id : NEW + p.ref;
  };

  const openPreview = (read: SharePackage, friend: { phoneId: string; name: string }) => {
    // Note ids come from the other phone: make sure they are unique here.
    const ids = new Set<string>();
    const notes = read.notes.map((n) => {
      const id = ids.has(n.id) ? uid() : n.id;
      ids.add(id);
      return id === n.id ? n : { ...n, id };
    });
    const seen = new Set(allEntries.map((e) => noteSignature(e.said, e.lines.map((l) => l.text))));
    const tick = new Set<string>();
    const already = new Set<string>();
    for (const n of notes) {
      const sig = noteSignature(n.said, n.lines.map((l) => l.text));
      if (seen.has(sig)) already.add(n.id);
      else {
        tick.add(n.id);
        seen.add(sig);
      }
    }
    const next: Record<string, string> = {};
    for (const p of read.people) next[p.ref] = defaultTarget(p, friend.phoneId);
    setFrom(friend);
    setMapping(next);
    setTicked(tick);
    setDupes(already);
    setPkg({ people: read.people, notes });
    setSenderGone(false);
    setPhase('preview');
  };

  const { transport, invitation, link, advertise, accept, reject, send, hangUp } = useShareLink({
    myName: me?.name ?? '',
    myPhoneId: phoneId,
    onMessage: (m) => {
      if (m.t === 'offer') {
        inbox.current = { id: m.id, parts: [], got: 0, expected: Math.max(1, m.parts) };
        offerId.current = m.id;
        setProgress({ got: 0, total: inbox.current.expected });
        setPhase('receiving');
      } else if (m.t === 'part' && inbox.current && m.id === inbox.current.id) {
        const box = inbox.current;
        if (m.i < 0 || m.i >= box.expected || typeof m.data !== 'string') return;
        if (box.parts[m.i] === undefined) box.got++;
        box.parts[m.i] = m.data;
        setProgress({ got: box.got, total: box.expected });
        if (box.got === box.expected) {
          inbox.current = null;
          const read = readPackage(box.parts.join(''), uid);
          if (!read || read.notes.length === 0) {
            setLostWhy('What arrived didn’t look like notes. Nothing was saved.');
            setPhase('lost');
            hangUp();
            return;
          }
          openPreview(read, link?.friend ?? { phoneId: '', name: link?.peer.name ?? 'Your friend' });
        }
      } else if (m.t === 'cancel') {
        if (phase === 'preview' || phase === 'done') return;
        setLostWhy(`${link?.friend?.name ?? 'Your friend'} cancelled. Nothing was saved.`);
        setPhase('lost');
        hangUp();
      }
    },
    onLost: () => {
      if (phase === 'preview') setSenderGone(true);
      else if (phase === 'waiting' && accepting && !link) {
        setAccepting(false);
        setLostWhy('Couldn’t connect to your friend’s phone. Keep the phones close and try again. Nothing was saved.');
        setPhase('lost');
      } else if (phase === 'receiving' || (phase === 'waiting' && link)) {
        setLostWhy('The connection dropped before everything arrived. Nothing was saved.');
        setPhase('lost');
      }
    },
    onWrongVersion: (why) => {
      setAccepting(false);
      setLostWhy(why);
      setPhase('update');
    },
  });

  // Visible to friends' phones while this screen is open (and set up).
  const showProblem = (e: unknown) => {
    setProblem(explainProblem(e));
    setPhase('problem');
  };
  const myName = me?.name;
  useEffect(() => {
    if (myName) advertise().catch(showProblem);
  }, [advertise, myName]);

  const gate = <ShareGate hasMe={!!me} transport={transport} />;
  if (!transport || !me) return gate;

  const again = async () => {
    await hangUp();
    setPkg(null);
    setOutcome(null);
    setAccepting(false);
    setPhase('waiting');
    advertise().catch(showProblem);
  };

  // ------------------------------------------------------------------ preview
  if (phase === 'preview' && pkg) {
    const hideExplicit = hasPasscode && !unlocked;
    const chosen = pkg.notes.filter((n) => ticked.has(n.id));
    const personFor = (ref: string | null): Person | undefined => {
      if (!ref) return undefined;
      const target = mapping[ref];
      if (!target) return undefined;
      if (target.startsWith(NEW)) {
        const p = pkg.people.find((x) => x.ref === ref);
        return p ? { id: target, name: p.name, color: p.color, createdAt: 0 } : undefined;
      }
      return resolveLocal(target);
    };
    const toggle = (id: string) => {
      const next = new Set(ticked);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setTicked(next);
    };

    const add = () => {
      const { entries, newPeople, idFor } = acceptPackage(pkg, chosen, mapping, people, from.name, uid);
      addEntries(entries, newPeople);
      const sender = pkg.people.find((p) => p.role === 'sender');
      if (sender && idFor[sender.ref] && from.phoneId) rememberFriend(from.phoneId, from.name, idFor[sender.ref]);
      send({ t: 'reply', id: offerId.current, added: entries.length, skipped: pkg.notes.length - entries.length })
        .catch(() => {})
        .finally(() => hangUp());
      setOutcome({ added: entries.length, newPeople: newPeople.map((p) => p.name) });
      setPhase('done');
    };

    const decline = () => {
      send({ t: 'decline', id: offerId.current })
        .catch(() => {})
        .finally(() => hangUp());
      setOutcome('declined');
      setPhase('done');
    };

    const matchingNew = matching
      ? people.some((x) => x.name.toLowerCase() === matching.name.toLowerCase())
        ? []
        : [{ id: NEW + matching.ref, name: matching.name, color: matching.color, createdAt: 0 }]
      : [];

    return (
      <View style={{ flex: 1 }}>
        <FlatList
          data={pkg.notes}
          keyExtractor={(n) => n.id}
          contentContainerStyle={[styles.content, { paddingBottom: 110 + insets.bottom }]}
          ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
          ListHeaderComponent={
            <View style={{ gap: space.md, marginBottom: space.md }}>
              <PretendBanner transport={transport} />
              <View>
                <Text style={styles.title}>From {from.name}</Text>
                <Text style={styles.lead}>
                  {plural(pkg.notes.length, 'note', 'notes')}
                  {dupes.size ? ` · ${plural(dupes.size, 'is', 'are')} already in your jar` : ''}. Nothing is saved until you
                  tap Add.
                </Text>
                {senderGone ? (
                  <Text style={[styles.lead, { marginTop: 4 }]}>{from.name}’s phone has gone, but you can still add these.</Text>
                ) : null}
              </View>
              <Card style={{ paddingVertical: 4 }}>
                <SectionTitle style={{ marginTop: space.sm, marginBottom: 0 }}>Who’s who</SectionTitle>
                {pkg.people.map((p, i) => {
                  const target = mapping[p.ref];
                  return (
                    <PersonMatchRow
                      key={p.ref}
                      fromName={p.name}
                      fromColor={p.color}
                      hint={p.role === 'sender' ? 'sent these' : p.role === 'receiver' ? 'that’s you' : undefined}
                      to={target?.startsWith(NEW) ? personFor(p.ref) : target ? peopleById[target] : undefined}
                      isNew={target?.startsWith(NEW)}
                      isMe={target === meId}
                      onPress={() => setMatching(p)}
                      last={i === pkg.people.length - 1}
                    />
                  );
                })}
              </Card>
            </View>
          }
          renderItem={({ item }) => {
            const on = ticked.has(item.id);
            const locked = item.explicit && hideExplicit;
            return (
              <Pressable
                onPress={() => toggle(item.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { opacity: 0.75 }]}>
                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.accent : colors.faint} />
                <View style={{ flex: 1, gap: 6 }}>
                  {locked ? (
                    <View style={styles.lockedRow}>
                      <Text style={styles.locked}>An explicit note. Unlock to read it.</Text>
                      <Button label="Unlock" small variant="secondary" onPress={() => guarded(() => {})} />
                    </View>
                  ) : (
                    <NoteBody note={item} resolve={personFor} revealed={false} />
                  )}
                  <View style={styles.meta}>
                    <Text style={styles.when}>{formatSaid(item.said)}</Text>
                    {item.explicit ? <Text style={styles.tagExplicit}>[E]</Text> : null}
                    {dupes.has(item.id) ? <Text style={styles.tag}>Already in your jar</Text> : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
        <BottomBar bottom={insets.bottom}>
          <Button label="No thanks" variant="ghost" onPress={decline} />
          <Button
            label={`Add ${plural(chosen.length, 'note', 'notes')}`}
            icon="add-circle-outline"
            disabled={chosen.length === 0}
            onPress={add}
            style={{ flex: 1 }}
          />
        </BottomBar>
        <PersonPicker
          visible={!!matching}
          title={matching ? `Who is ${matching.name}?` : ''}
          allowCreate={false}
          extraPeople={matchingNew}
          selectedId={matching ? mapping[matching.ref] : null}
          onClose={() => setMatching(null)}
          onPick={(p) => {
            if (matching) setMapping({ ...mapping, [matching.ref]: p.id });
            setMatching(null);
          }}
        />
        {modal}
      </View>
    );
  }

  // ------------------------------------------------------------------ everything else
  const friendName = link?.friend?.name ?? link?.peer.name ?? invitation?.name ?? 'your friend';
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={{ gap: space.md }}>
        <PretendBanner transport={transport} />

        {phase === 'waiting' && invitation && !link && accepting ? (
          <Waiting title={`Connecting to ${invitation.name}…`} body="Keep both phones close." />
        ) : null}

        {phase === 'waiting' && invitation && !link && !accepting ? (
          <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
            <Ionicons name="paper-plane-outline" size={36} color={colors.accent} />
            <Text style={styles.doneTitle}>{invitation.name} wants to send you notes</Text>
            <Text style={styles.hint}>You’ll see every note before anything goes in your jar.</Text>
            <View style={styles.buttons}>
              <Button label="No thanks" variant="ghost" onPress={() => reject().then(() => advertise()).catch(showProblem)} />
              <Button
                label="Connect"
                icon="link-outline"
                onPress={() => {
                  setAccepting(true);
                  accept().catch(() => {
                    setAccepting(false);
                    setLostWhy('Couldn’t connect to your friend’s phone. Nothing was saved.');
                    setPhase('lost');
                  });
                }}
              />
            </View>
          </Card>
        ) : null}

        {phase === 'waiting' && !invitation && !link ? (
          <Waiting
            title="Waiting for a friend"
            body={`Your phone shows up as “${me.name}”. Ask your friend to open Profile → Share with a friend, and keep both phones close.`}
          />
        ) : null}

        {phase === 'waiting' && link && !link.code ? <Waiting title={`Connecting to ${friendName}…`} /> : null}

        {phase === 'waiting' && link?.code ? (
          <>
            <PairCode code={link.code} friend={friendName} />
            <Waiting title={`Waiting for ${friendName} to send`} onCancel={again} />
          </>
        ) : null}

        {phase === 'receiving' ? (
          <Waiting title={`Receiving… ${progress.got} of ${progress.total}`} body="Keep both phones close." />
        ) : null}

        {phase === 'done' && outcome ? (
          <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
            <Ionicons
              name={outcome === 'declined' ? 'hand-left-outline' : 'checkmark-circle'}
              size={44}
              color={outcome === 'declined' ? colors.sub : colors.good}
            />
            <Text style={styles.doneTitle}>
              {outcome === 'declined'
                ? 'Nothing was added'
                : `Added ${plural(outcome.added, 'note', 'notes')} from ${from.name}`}
            </Text>
            {outcome !== 'declined' && outcome.newPeople.length ? (
              <Text style={styles.hint}>New people: {outcome.newPeople.join(', ')}</Text>
            ) : null}
            <View style={styles.buttons}>
              <Button label="Get more" variant="ghost" onPress={again} />
              <Button label="Done" onPress={goBack} />
            </View>
          </Card>
        ) : null}

        {phase === 'problem' && problem ? <ShareProblem problem={problem} onRetry={again} /> : null}

        {phase === 'lost' || phase === 'update' ? (
          <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
            <Ionicons name={phase === 'update' ? 'download-outline' : 'cloud-offline-outline'} size={40} color={colors.sub} />
            <Text style={styles.doneTitle}>{phase === 'update' ? 'One phone needs updating' : 'Lost the connection'}</Text>
            <Text style={styles.hint}>{lostWhy}</Text>
            <Button label="Wait for a friend again" onPress={again} />
          </Card>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: 2, paddingBottom: 48 },
  title: { fontSize: 20, fontWeight: '800', color: colors.ink },
  lead: { fontSize: 13.5, color: colors.sub, lineHeight: 19, marginTop: 2 },
  hint: { fontSize: 13.5, color: colors.sub, textAlign: 'center', lineHeight: 19 },
  doneTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: space.md },
  row: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  rowOn: { borderColor: colors.accent, backgroundColor: '#FFF9F4' },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  locked: { flex: 1, fontSize: 14, color: colors.sub, fontStyle: 'italic' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  when: { fontSize: 12.5, color: colors.sub },
  tag: { fontSize: 11.5, fontWeight: '800', color: colors.paraphrase },
  tagExplicit: { fontSize: 11.5, fontWeight: '800', color: colors.explicit },
});
