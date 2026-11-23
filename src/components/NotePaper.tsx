import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useNoteResolve } from '@/lib/me';
import { hasContext, ReadingPart, revealLabel } from '@/lib/reading';
import { formatSaid } from '@/lib/said';
import { useSettings } from '@/lib/store';
import { colors, radius } from '@/lib/theme';
import { Entry } from '@/lib/types';

import { NoteBody, RelatedLine } from './EntryCard';

const SUB_INK = 'rgba(43,34,51,0.72)';

/**
 * A note as you read it on paper: the context at the top, then the words (each
 * line's own note under that line), who said it, the date, and related people at
 * the bottom. Anything in `hidden` (see hiddenParts) waits until `revealed`; the
 * context, line notes and related people come and go together. The Reveal button
 * is separate (RevealPartsButton), so the jar's pop-up and the viewer can each put it where it fits.
 */
export function NotePaper({
  note,
  hidden,
  revealed,
  punchRevealed,
  onRevealPunch,
}: {
  note: Entry;
  hidden: ReadingPart[];
  revealed: boolean;
  /** A joke's punchline, which has its own tap-to-reveal. */
  punchRevealed: boolean;
  onRevealPunch: () => void;
}) {
  const settings = useSettings();
  const resolve = useNoteResolve();
  const shows = (part: ReadingPart) => revealed || !hidden.includes(part);
  const context = hasContext(note) && shows('context');

  return (
    <View style={styles.wrap}>
      {context && note.context.trim() ? <Text style={styles.contextTop}>{note.context}</Text> : null}
      <NoteBody
        large
        onPaper
        note={note}
        resolve={resolve}
        revealed={punchRevealed}
        onReveal={onRevealPunch}
        hideNames={!shows('who')}
        hideContext
        hideLineNotes={!context}
      />
      {shows('date') ? <Text style={styles.when}>{formatSaid(note.said, settings.jarShowTime)}</Text> : null}
      {context && note.related.length ? (
        <View style={styles.related}>
          <RelatedLine ids={note.related.map((r) => r.id)} resolve={resolve} onPaper />
        </View>
      ) : null}
    </View>
  );
}

/** "Reveal the context" (or whatever is hidden), then "Hide again". */
export function RevealPartsButton({
  hidden,
  revealed,
  onPress,
  onPaper,
}: {
  hidden: ReadingPart[];
  revealed: boolean;
  onPress: () => void;
  onPaper?: boolean;
}) {
  if (!hidden.length) return null;
  const label = revealed ? 'Hide again' : revealLabel(hidden);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.reveal, onPaper && styles.revealPaper, revealed && styles.revealDone, pressed && { opacity: 0.7 }]}>
      <Ionicons name={revealed ? 'eye-off-outline' : 'eye-outline'} size={17} color={colors.accent} />
      <Text style={styles.revealText} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  when: { fontSize: 13, fontWeight: '700', color: SUB_INK },
  contextTop: {
    fontSize: 15,
    lineHeight: 21,
    fontStyle: 'italic',
    color: SUB_INK,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: 'rgba(43,34,51,0.3)',
  },
  related: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderTopColor: 'rgba(43,34,51,0.3)',
  },
  reveal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  revealPaper: { backgroundColor: 'rgba(255,255,255,0.6)' },
  revealDone: { borderStyle: 'solid', backgroundColor: 'transparent' },
  revealText: { fontSize: 14.5, fontWeight: '800', color: colors.accent, flexShrink: 1 },
});
