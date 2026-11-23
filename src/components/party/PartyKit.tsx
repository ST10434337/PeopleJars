import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextStyle,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { router } from 'expo-router';

import { endParty, PartySession } from '@/lib/party/session';
import { BLANK, BLANK_MARK, QUESTION_TITLE } from '@/lib/party/words';
import type { GuessOption, MaskedQuestion, Player } from '@/lib/party/types';
import { colors, radius, space } from '@/lib/theme';

import { quoted, RevealButton } from '../EntryCard';
import { Avatar, Button, Card } from '../ui';

/** A small label: "you", "host", "pretend", "not here". */
export function Tag({ label, tone = 'plain' }: { label: string; tone?: 'plain' | 'accent' | 'blue' }) {
  const bg = tone === 'accent' ? colors.accentSoft : tone === 'blue' ? colors.paraphraseSoft : '#F1E9DA';
  const fg = tone === 'accent' ? colors.accent : tone === 'blue' ? colors.paraphrase : colors.sub;
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <Text style={[styles.tagText, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** Colours for filled-in blanks: the real words, the best answer, a very close one, any other answer. */
export const FILL = {
  real: { color: colors.paraphrase, bg: colors.paraphraseSoft },
  best: { color: '#8A6400', bg: '#FFF4D1', border: colors.star },
  close: { color: colors.good, bg: '#E3F4EC', border: colors.good },
  plain: { color: colors.accent, bg: colors.accentSoft },
} as const;
export type FillTone = keyof typeof FILL;

/**
 * Hidden words, drawn so they stand out from the real ones. Finish the Quote's
 * [[n]] blanks show as one blank each (numbered when there are several), or, with
 * `fills`, filled in with someone's words in the `tone` colour.
 */
function Blanked({
  text,
  style,
  fills,
  tone = 'plain',
  numbered,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  fills?: string[];
  tone?: FillTone;
  numbered?: boolean;
}) {
  const pieces = text.split(new RegExp(BLANK_MARK.source));
  // split with one capture group gives [text, n, text, n, …]
  return (
    <Text style={style}>
      {pieces.map((p, i) => {
        if (i % 2 === 1) {
          const n = Number(p);
          return fills ? (
            <Text key={i} style={[styles.fill, { color: FILL[tone].color, backgroundColor: FILL[tone].bg }]}>
              {fills[n - 1] ?? '…'}
            </Text>
          ) : (
            <Text key={i} style={styles.blank}>
              {numbered ? `(${n})` : ''}
              {BLANK}
            </Text>
          );
        }
        const parts = p.split(BLANK);
        return (
          <Text key={i}>
            {parts.map((q, j) => (
              <Text key={j}>
                {q}
                {j < parts.length - 1 ? <Text style={styles.blank}>{BLANK}</Text> : null}
              </Text>
            ))}
          </Text>
        );
      })}
    </Text>
  );
}

/**
 * The note as guessers see it: hidden words blanked, the asked person as ???.
 * Finish the Quote: `fills` fills the blanks in (in the `tone` colour); `bare` drops the card and heading.
 */
export function QuestionCard({
  q,
  large,
  fills,
  tone,
  bare,
}: {
  q: MaskedQuestion;
  large?: boolean;
  fills?: string[];
  tone?: FillTone;
  bare?: boolean;
}) {
  const [punchShown, setPunchShown] = useState(false);
  const finish = q.blanks != null;
  const numbered = (q.blanks ?? 0) > 1;
  const blanked = (text: string, style?: StyleProp<TextStyle>) => (
    <Blanked text={text} style={style} fills={fills} tone={tone} numbered={numbered} />
  );
  const size = large ? 19 : bare ? 15.5 : 16.5;
  const lineStyle = { fontSize: size, lineHeight: size * 1.4, color: colors.ink };
  const setup = q.punchline >= 0 ? q.lines.slice(0, q.punchline) : q.lines;
  const punch = q.punchline >= 0 ? q.lines.slice(q.punchline) : [];

  const line = (l: MaskedQuestion['lines'][number]) => (
    <View key={l.id}>
      {q.type === 'fact' ? (
        blanked(l.text, lineStyle)
      ) : q.type === 'joke' ? (
        <Text style={lineStyle}>
          {l.character ? <Text style={styles.who}>{l.character}: </Text> : null}
          {blanked(l.character ? quoted({ text: l.text, kind: l.kind }) : l.text, !l.character && styles.italic)}
        </Text>
      ) : (
        <Text style={lineStyle}>
          <Text style={[styles.who, l.asked && styles.asked]}>{l.who ?? '???'}: </Text>
          {blanked(quoted({ text: l.text, kind: l.kind }), l.kind === 'paraphrase' && styles.italic)}
        </Text>
      )}
      {l.note ? blanked(l.note, styles.lineNote) : null}
    </View>
  );

  const body = (
    <>
      {finish && q.about ? (
        <Text style={styles.kicker}>{q.type === 'joke' ? `JOKE · TOLD BY ${q.about.toUpperCase()}` : `A FACT ABOUT ${q.about.toUpperCase()}`}</Text>
      ) : null}
      {q.context ? blanked(q.context, styles.context) : null}
      {setup.map(line)}
      {punch.length > 0 && punchShown ? punch.map(line) : null}
      {punch.length > 0 && !punchShown ? <RevealButton onPress={() => setPunchShown(true)} /> : null}
    </>
  );
  if (bare) return <View style={{ gap: 6 }}>{body}</View>;
  return (
    <Card style={{ gap: large ? 12 : 8 }}>
      <Text style={styles.kicker}>{finish ? 'FINISH THE QUOTE' : QUESTION_TITLE[q.type].toUpperCase()}</Text>
      {body}
    </Card>
  );
}

/** Everyone a guess can name: players first, then people who aren't here. */
export function GuessList({
  people,
  selectedId,
  locked,
  onGuess,
  me,
}: {
  people: GuessOption[];
  /** The person currently chosen (locked or not). */
  selectedId: string | null;
  /** The guess can't change any more. */
  locked: boolean;
  onGuess: (id: string) => void;
  me: string;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = people.filter((p) => !q || p.name.toLowerCase().includes(q));

  const row = (p: GuessOption) => {
    const chosen = selectedId === p.id;
    return (
      <Pressable
        key={p.id}
        onPress={() => onGuess(p.id)}
        disabled={locked}
        accessibilityRole="button"
        accessibilityState={{ selected: chosen, disabled: locked }}
        style={({ pressed }) => [styles.guess, chosen && styles.guessOn, locked && !chosen && { opacity: 0.45 }, pressed && { opacity: 0.6 }]}>
        <Avatar name={p.name} color={p.color} size={32} />
        <Text style={styles.guessName} numberOfLines={1}>
          {p.name}
        </Text>
        {p.id === me ? <Tag label="you" /> : null}
        {chosen ? <Ionicons name="checkmark-circle" size={22} color={colors.accent} /> : null}
      </Pressable>
    );
  };

  const playing = shown.filter((p) => p.isPlayer);
  const away = shown.filter((p) => !p.isPlayer);
  return (
    <View style={{ gap: space.sm }}>
      {people.length > 8 && !locked ? (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Find a person"
          placeholderTextColor={colors.faint}
          style={styles.search}
          autoCorrect={false}
          accessibilityLabel="Find a person"
        />
      ) : null}
      {playing.length ? <Text style={styles.group}>Playing</Text> : null}
      {playing.map(row)}
      {away.length ? <Text style={styles.group}>Not here</Text> : null}
      {away.map(row)}
    </View>
  );
}

/**
 * What's wrong with the connection, if anything. Host: friends can't join
 * (Nearby didn't start). Player: the host's phone dropped out, or ended the party.
 */
export function PartyBanner({ party }: { party: PartySession }) {
  const leave = () => {
    endParty().catch(() => {});
    router.replace('/party');
  };
  if (party.role === 'host' && party.problem) {
    return (
      <Card style={styles.bannerCard}>
        <Text style={styles.bannerTitle}>Friends can’t join yet</Text>
        <Text style={styles.bannerBody}>{party.problem.body}</Text>
        <Text style={styles.bannerDetail} selectable>
          Details: {party.problem.detail}
        </Text>
        <View style={styles.bannerRow}>
          {party.problem.openSettings ? (
            <Button label="Open settings" variant="ghost" small onPress={() => Linking.openSettings().catch(() => {})} />
          ) : null}
          <Button label="Try again" small onPress={() => party.retry().catch(() => {})} />
        </View>
      </Card>
    );
  }
  if (party.role === 'player' && party.status === 'lost') {
    return (
      <Card style={styles.bannerCard}>
        <Text style={styles.bannerTitle}>Lost the connection to the host</Text>
        <Text style={styles.bannerBody}>Keep the phones close. Rejoining keeps your score.</Text>
        <View style={styles.bannerRow}>
          <Button label="Leave" variant="ghost" small onPress={leave} />
          <Button label="Rejoin" small icon="refresh" onPress={() => party.retry().catch(() => {})} />
        </View>
      </Card>
    );
  }
  if (party.role === 'player' && party.status === 'rejoining') {
    return (
      <Card style={styles.bannerCard}>
        <Text style={styles.bannerTitle}>Rejoining…</Text>
        <Text style={styles.bannerBody}>Looking for the host’s phone.</Text>
      </Card>
    );
  }
  if (party.role === 'player' && party.status === 'ended') {
    return (
      <Card style={styles.bannerCard}>
        <Text style={styles.bannerTitle}>The host ended the party</Text>
        <Text style={styles.bannerBody}>Everything from it has gone from this phone.</Text>
        <Button label="OK" small onPress={leave} />
      </Card>
    );
  }
  return null;
}

/**
 * Everyone in the game at a glance, with a dot: green when their phone is
 * connected, grey when it has dropped out. No pop-ups; just there to look at.
 */
export function PlayerDots({ players, me }: { players: Player[]; me: string }) {
  return (
    <View style={styles.dots}>
      {players.map((p) => (
        <View
          key={p.id}
          style={[styles.dotPlayer, p.away && { opacity: 0.5 }]}
          accessible
          accessibilityLabel={`${p.id === me ? 'You' : p.name}, ${p.away ? 'disconnected' : 'connected'}`}>
          <View>
            <Avatar name={p.name} color={p.color} size={26} />
            <View style={[styles.dot, { backgroundColor: p.away ? colors.faint : colors.good }]} />
          </View>
          <Text style={styles.dotName} numberOfLines={1}>
            {p.id === me ? 'You' : p.name}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Players by score. Ties share a place. */
export function Leaderboard({ players, me }: { players: Player[]; me: string }) {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const placeOf = (p: Player) => 1 + sorted.filter((x) => x.score > p.score).length;
  const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);
  return (
    <Card style={{ paddingVertical: 4 }}>
      {sorted.map((p, i) => {
        const place = placeOf(p);
        return (
          <View key={p.id} style={[styles.board, i < sorted.length - 1 && styles.border]}>
            <Text style={[styles.place, place === 1 && { color: colors.star }]}>{ordinal(place)}</Text>
            <Avatar name={p.name} color={p.color} size={32} />
            <Text style={styles.boardName} numberOfLines={1}>
              {p.name}
            </Text>
            {p.id === me ? <Tag label="you" /> : null}
            {p.isBot ? <Tag label="pretend" tone="blue" /> : null}
            {p.away ? <Tag label="away" /> : null}
            <Text style={styles.score}>{p.score}</Text>
          </View>
        );
      })}
    </Card>
  );
}

export interface Choice {
  key: string;
  label: string;
  sub?: string;
  color?: string;
}

/** A bottom sheet with a list to pick one from. */
export function ChoiceSheet({
  visible,
  title,
  choices,
  selected,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  choices: Choice[];
  selected?: string;
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const data = useMemo(() => choices, [choices]);
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.sub} />
            </Pressable>
          </View>
          <FlatList
            data={data}
            keyExtractor={(c) => c.key}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => onPick(item.key)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.choice, pressed && { backgroundColor: colors.bg }]}>
                {item.color ? <Avatar name={item.label} color={item.color} size={32} /> : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.choiceLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                  {item.sub ? <Text style={styles.choiceSub}>{item.sub}</Text> : null}
                </View>
                {item.key === selected ? <Ionicons name="checkmark" size={20} color={colors.accent} /> : null}
              </Pressable>
            )}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tag: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  dots: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md },
  dotPlayer: { alignItems: 'center', width: 52, gap: 2 },
  dot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.bg,
  },
  dotName: { fontSize: 11, color: colors.sub, maxWidth: 52 },
  bannerCard: { gap: space.sm, borderColor: colors.explicit, backgroundColor: colors.explicitSoft },
  bannerTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  bannerBody: { fontSize: 13.5, color: colors.sub, lineHeight: 19 },
  bannerDetail: { fontSize: 11.5, color: colors.faint },
  bannerRow: { flexDirection: 'row', gap: space.sm },
  tagText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.3 },
  blank: { color: colors.accent, fontWeight: '800' },
  fill: { fontWeight: '800', borderRadius: 4 },
  kicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, color: colors.sub },
  context: { fontSize: 14, color: colors.sub, fontStyle: 'italic', lineHeight: 20 },
  who: { fontWeight: '800', color: colors.ink },
  asked: { color: colors.accent },
  italic: { fontStyle: 'italic' },
  lineNote: { fontSize: 13, color: colors.sub, fontStyle: 'italic', marginLeft: 12, marginTop: 1 },
  search: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.card,
  },
  group: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: colors.sub, textTransform: 'uppercase', marginTop: 4 },
  guess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingVertical: 10,
    paddingHorizontal: space.md,
  },
  guessOn: { borderColor: colors.accent, backgroundColor: '#FFF9F4' },
  guessName: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
  board: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10 },
  border: { borderBottomWidth: 1, borderBottomColor: colors.border },
  place: { width: 36, fontSize: 14, fontWeight: '800', color: colors.sub },
  boardName: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
  score: { fontSize: 20, fontWeight: '800', color: colors.ink, minWidth: 28, textAlign: 'right' },
  backdrop: { flex: 1, backgroundColor: 'rgba(43,34,51,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: space.lg,
    paddingHorizontal: space.lg,
    maxHeight: '80%',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, flex: 1 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderRadius: radius.sm },
  choiceLabel: { fontSize: 16, fontWeight: '700', color: colors.ink },
  choiceSub: { fontSize: 13, color: colors.sub },
});
