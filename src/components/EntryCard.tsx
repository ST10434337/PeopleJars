import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { formatSaid } from '@/lib/said';
import { useNoteResolve } from '@/lib/me';
import { punchlineIndex } from '@/lib/model';
import { setViewerDeck } from '@/lib/reading';
import { useActions } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { Entry, Person, QuoteLine } from '@/lib/types';

export function quoted(line: Pick<QuoteLine, 'text' | 'kind'>): string {
  return line.kind === 'direct' ? `“${line.text}”` : `‘${line.text}’`;
}

export type NoteShape = Pick<Entry, 'type' | 'ownerId' | 'lines' | 'context' | 'punchlineId'>;

/**
 * The words of a note: a quote laid out like a script, a joke with its
 * punchline, or a fact. `part` picks which lines to draw, so a card can put the
 * reveal button between the setup and the punchline.
 */
export function NoteBody({
  note,
  resolve,
  onPressPerson,
  large,
  onPaper,
  part = 'all',
  revealed = true,
  onReveal,
  hideNames,
  hideContext,
  hideLineNotes,
}: {
  note: NoteShape;
  resolve: (id: string | null) => Person | undefined;
  onPressPerson?: (id: string) => void;
  large?: boolean;
  /** Drawn on a coloured paper note: use ink for names so they stay readable. */
  onPaper?: boolean;
  part?: 'all' | 'setup' | 'punchline';
  /** For part 'all': whether the punchline is showing. */
  revealed?: boolean;
  /** For part 'all': when given, a hidden punchline gets a tap-to-reveal button. */
  onReveal?: () => void;
  /** Who said it, told it or is in it shows as "???", for guessing first. Joke characters still show. */
  hideNames?: boolean;
  /** Leave the context out (the note viewer shows it after Reveal). */
  hideContext?: boolean;
  /** Leave out each line's own note (part of the context in the note viewer). */
  hideLineNotes?: boolean;
}) {
  const size = large ? 19 : 16;
  const lineStyle = { fontSize: size, lineHeight: size * 1.4 };
  const subInk = onPaper ? 'rgba(43,34,51,0.75)' : colors.sub;
  const punch = punchlineIndex(note);
  const owner = resolve(note.ownerId);

  const personName = (person: Person | undefined, fallback: string, suffix = '') =>
    hideNames ? (
      <Text style={[styles.name, { color: onPaper ? 'rgba(43,34,51,0.55)' : colors.faint }]}>
        ???{suffix}
      </Text>
    ) : (
      <Text
        style={[styles.name, { color: onPaper ? colors.ink : (person?.color ?? colors.sub) }]}
        onPress={person && onPressPerson ? () => onPressPerson(person.id) : undefined}
        suppressHighlighting>
        {person?.name ?? fallback}
        {suffix}
      </Text>
    );

  const noteLine = (l: QuoteLine) =>
    l.note && !hideLineNotes ? <Text style={[styles.lineNote, { color: subInk }, large && { fontSize: 14.5 }]}>{l.note}</Text> : null;

  const kicker = (label: string, person: Person | undefined, fallback: string) => (
    <Text style={[styles.kicker, { color: subInk }]}>
      {label} {personName(person, fallback)}
    </Text>
  );

  if (note.type === 'fact') {
    if (part === 'punchline') return null;
    return (
      <View style={{ gap: large ? 10 : 6 }}>
        {kicker('FACT ABOUT', owner, 'Unknown')}
        <Text style={[styles.line, lineStyle]}>{note.lines[0]?.text ?? ''}</Text>
      </View>
    );
  }

  const header =
    part !== 'punchline' ? (
      <>
        {note.type === 'joke' ? kicker('JOKE · TOLD BY', owner, 'Unknown') : null}
        {note.context && !hideContext ? (
          <Text style={[styles.context, { color: subInk }, large && { fontSize: 15, lineHeight: 21 }]}>{note.context}</Text>
        ) : null}
      </>
    ) : null;

  const renderLine = (l: QuoteLine) => {
    if (note.type === 'joke') {
      const character = (l.character ?? '').trim();
      if (!character) {
        return (
          <View key={l.id}>
            <Text style={[styles.line, styles.narration, lineStyle]}>{l.text}</Text>
            {noteLine(l)}
          </View>
        );
      }
      return (
        <View key={l.id}>
          <Text style={[styles.line, lineStyle]}>
            <Text style={[styles.name, { color: colors.ink }]}>{character}: </Text>
            <Text style={l.kind === 'paraphrase' ? styles.paraphrase : undefined}>{quoted(l)}</Text>
          </Text>
          {noteLine(l)}
        </View>
      );
    }
    return (
      <View key={l.id}>
        <Text style={[styles.line, lineStyle]}>
          {personName(resolve(l.personId), 'Unknown', ': ')}
          <Text style={l.kind === 'paraphrase' ? styles.paraphrase : undefined}>{quoted(l)}</Text>
        </Text>
        {noteLine(l)}
      </View>
    );
  };

  const setupLines = punch >= 0 ? note.lines.slice(0, punch) : note.lines;
  const punchLines = punch >= 0 ? note.lines.slice(punch) : [];

  let body: React.ReactNode;
  if (part === 'setup') body = setupLines.map(renderLine);
  else if (part === 'punchline') body = punchLines.map(renderLine);
  else
    body = (
      <>
        {setupLines.map(renderLine)}
        {punchLines.length > 0 && revealed ? <View style={{ gap: large ? 10 : 6 }}>{punchLines.map(renderLine)}</View> : null}
        {punchLines.length > 0 && !revealed && onReveal ? <RevealButton onPress={onReveal} onPaper={onPaper} /> : null}
      </>
    );

  return (
    <View style={{ gap: large ? 10 : 6 }}>
      {header}
      {body}
    </View>
  );
}

export function RevealButton({ onPress, onPaper }: { onPress: () => void; onPaper?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Reveal the punchline"
      style={({ pressed }) => [styles.reveal, onPaper && styles.revealPaper, pressed && { opacity: 0.7 }]}>
      <Ionicons name="eye-outline" size={17} color={colors.accent} />
      <Text style={styles.revealText}>Tap to reveal the punchline</Text>
    </Pressable>
  );
}

export function RelatedLine({
  ids,
  resolve,
  onPaper,
}: {
  ids: string[];
  resolve: (id: string | null) => Person | undefined;
  onPaper?: boolean;
}) {
  const people = ids.map((id) => resolve(id)).filter((p): p is Person => !!p);
  if (!people.length) return null;
  return (
    <Text style={[styles.related, onPaper && { color: 'rgba(43,34,51,0.75)' }]} numberOfLines={2}>
      Related:{' '}
      {people.map((p, i) => (
        <Text
          key={p.id}
          style={{ fontWeight: '800', color: onPaper ? colors.ink : p.color }}
          onPress={() => router.push(`/person/${p.id}`)}
          suppressHighlighting>
          {p.name}
          {i < people.length - 1 ? ', ' : ''}
        </Text>
      ))}
    </Text>
  );
}

/** Opens a note in the viewer, where next and previous move through `ids` (just this note if not given). */
export function openNote(id: string, ids?: string[]): void {
  setViewerDeck({ kind: 'list', ids: ids?.includes(id) ? ids : [id] });
  router.push(`/note/${id}`);
}

export function EntryCard({
  entry,
  onPress,
  deck,
  style,
}: {
  entry: Entry;
  onPress?: () => void;
  /** The notes around this one (e.g. the search results), for next and previous in the viewer. */
  deck?: string[];
  style?: StyleProp<ViewStyle>;
}) {
  const resolve = useNoteResolve();
  const { toggleStar } = useActions();
  const [revealed, setRevealed] = useState(false);
  const open = onPress ?? (() => openNote(entry.id, deck));
  const toProfile = (id: string) => router.push(`/person/${id}`);
  const allParaphrase = entry.type === 'quote' && entry.lines.length > 0 && entry.lines.every((l) => l.kind === 'paraphrase');
  const hasPunchline = punchlineIndex(entry) >= 0;

  return (
    // The card itself is not a button, so the reveal and star buttons are not nested inside one.
    <View style={[styles.card, style]}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityHint="Opens this note"
        style={({ pressed }) => pressed && { opacity: 0.7 }}>
        <NoteBody note={entry} part="setup" resolve={resolve} onPressPerson={toProfile} />
      </Pressable>
      {hasPunchline && !revealed ? <RevealButton onPress={() => setRevealed(true)} /> : null}
      {hasPunchline && revealed ? (
        <Pressable onPress={open} accessibilityRole="button" accessibilityHint="Opens this note">
          <NoteBody note={entry} part="punchline" resolve={resolve} />
        </Pressable>
      ) : null}
      <RelatedLine ids={entry.related.map((r) => r.id)} resolve={resolve} />
      <View style={styles.footer}>
        <Text style={styles.when} numberOfLines={1} onPress={open}>
          {formatSaid(entry.said)}
        </Text>
        {allParaphrase ? (
          <View style={[styles.badge, { backgroundColor: colors.paraphraseSoft }]}>
            <Text style={[styles.badgeText, { color: colors.paraphrase }]}>paraphrase</Text>
          </View>
        ) : null}
        {entry.explicit ? (
          <View style={[styles.badge, { backgroundColor: colors.explicitSoft }]}>
            <Text style={[styles.badgeText, { color: colors.explicit }]}>[E]</Text>
          </View>
        ) : null}
        <Pressable
          onPress={() => toggleStar(entry.id)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={entry.starred ? 'Remove from favourites' : 'Mark as favourite'}>
          <Ionicons name={entry.starred ? 'star' : 'star-outline'} size={20} color={entry.starred ? colors.star : colors.faint} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  kicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6 },
  context: { fontSize: 13.5, color: colors.sub, fontStyle: 'italic', lineHeight: 19 },
  line: { color: colors.ink },
  narration: { fontStyle: 'italic' },
  lineNote: { fontSize: 13, fontStyle: 'italic', marginTop: 1, marginLeft: 12 },
  name: { fontWeight: '800' },
  paraphrase: { fontStyle: 'italic' },
  reveal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  revealPaper: { backgroundColor: 'rgba(255,255,255,0.6)' },
  revealText: { fontSize: 14.5, fontWeight: '800', color: colors.accent },
  related: { fontSize: 13, color: colors.sub },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  when: { fontSize: 12.5, color: colors.sub, flex: 1 },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '800' },
});
