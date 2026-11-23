import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useNoteResolve } from '@/lib/me';
import { ReadingPart, revealLabel } from '@/lib/reading';
import { formatSaid } from '@/lib/said';
import { useSettings } from '@/lib/store';
import { colors, radius } from '@/lib/theme';
import { Entry } from '@/lib/types';

import { NoteBody, RelatedLine } from './EntryCard';

const SUB_INK = 'rgba(43,34,51,0.72)';

/**
 * A note as you read it on paper: its words, who said it, the date, and the
 * context with related people. Anything in `hidden` (see hiddenParts) waits
 * until `revealed`. The Reveal button is separate (RevealPartsButton), so the
 * jar's pop-up and the viewer can each put it where it fits.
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
  const hasContext = !!note.context.trim() || note.related.length > 0;

  return (
    <View style={styles.wrap}>
      <NoteBody
        large
        onPaper
        note={note}
        resolve={resolve}
        revealed={punchRevealed}
        onReveal={onRevealPunch}
        hideNames={!shows('who')}
        hideContext
      />
      {shows('date') ? <Text style={styles.when}>{formatSaid(note.said, settings.jarShowTime)}</Text> : null}
      {hasContext && shows('context') ? (
        <View style={styles.context}>
          {note.context.trim() ? <Text style={styles.contextText}>{note.context}</Text> : null}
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
  context: {
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderTopColor: 'rgba(43,34,51,0.3)',
  },
  contextText: { fontSize: 15, lineHeight: 21, fontStyle: 'italic', color: SUB_INK },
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
