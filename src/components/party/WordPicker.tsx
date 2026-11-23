import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tokenize } from '@/lib/party/words';
import { colors, radius, space } from '@/lib/theme';
import type { Entry } from '@/lib/types';

/**
 * The reader's word hider: every word of the note is a chip; tap to hide it
 * (it turns into ••••), tap again to show it. Names on quote lines are chips
 * too, except (in Who Said That?) the answer's, which are always hidden.
 * `finish`: Finish the Quote, where nobody's name has to be hidden.
 */
export function WordPicker({
  note,
  masks,
  onToggle,
  answer,
  askLineId,
  nameOf,
  finish,
}: {
  note: Entry;
  masks: Set<string>;
  onToggle: (key: string) => void;
  answer: string;
  askLineId: string | null;
  nameOf: (sessionId: string) => string;
  finish?: boolean;
}) {
  const words = (text: string, field: string) =>
    tokenize(text)
      .filter((t) => t.index != null)
      .map((t) => {
        const key = `${field}:${t.index}`;
        const hidden = masks.has(key);
        return (
          <Pressable
            key={key}
            onPress={() => onToggle(key)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? `Hidden word. Show ${t.core}` : `${t.core}. Hide`}
            style={({ pressed }) => [styles.chip, hidden && styles.chipHidden, pressed && { opacity: 0.6 }]}>
            <Text style={[styles.chipText, hidden && styles.chipTextHidden]}>
              {hidden ? `${t.before}••••${t.after}` : t.raw}
            </Text>
          </Pressable>
        );
      });

  return (
    <View style={{ gap: space.md }}>
      {note.context ? (
        <View style={styles.block}>
          <Text style={styles.label}>Context</Text>
          <View style={styles.wrap}>{words(note.context, 'c')}</View>
        </View>
      ) : null}
      {note.lines.map((l) => {
        const isAnswerLine = !finish && note.type === 'quote' && (l.personId === answer || l.id === askLineId);
        const whoKey = `w:${l.id}`;
        return (
          <View key={l.id} style={styles.block}>
            {note.type === 'quote' ? (
              isAnswerLine || !l.personId ? (
                <Text style={styles.label}>{l.personId ? `${nameOf(l.personId)} (always hidden: the answer)` : 'Nobody'}</Text>
              ) : (
                <View style={styles.wrap}>
                  <Text style={styles.label}>Said by</Text>
                  <Pressable
                    onPress={() => onToggle(whoKey)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.chip, masks.has(whoKey) && styles.chipHidden, pressed && { opacity: 0.6 }]}>
                    <Text style={[styles.chipText, masks.has(whoKey) && styles.chipTextHidden]}>
                      {masks.has(whoKey) ? '••••' : nameOf(l.personId)}
                    </Text>
                  </Pressable>
                </View>
              )
            ) : note.type === 'joke' && l.character ? (
              <Text style={styles.label}>{l.character}</Text>
            ) : null}
            <View style={styles.wrap}>{words(l.text, `t:${l.id}`)}</View>
            {l.note ? (
              <>
                <Text style={styles.label}>Note on this line</Text>
                <View style={styles.wrap}>{words(l.note, `n:${l.id}`)}</View>
              </>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 6, backgroundColor: '#F6F1E7', borderRadius: radius.md, padding: space.sm },
  label: { fontSize: 12, fontWeight: '800', color: colors.sub },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  chip: {
    backgroundColor: colors.card,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  chipHidden: { backgroundColor: '#EDE6DA', borderColor: '#CFC4B2' },
  chipText: { fontSize: 15, color: colors.ink, fontWeight: '600' },
  chipTextHidden: { color: colors.sub, letterSpacing: 1 },
});
