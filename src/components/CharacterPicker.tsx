import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space } from '@/lib/theme';

import { Button, Chip } from './ui';

/**
 * Who says a line inside a joke. Characters only exist inside the joke they are
 * typed into, so they never show up as People.
 */
export function CharacterPicker({
  visible,
  characters,
  current,
  onClose,
  onPick,
}: {
  visible: boolean;
  /** Characters already used in this joke. */
  characters: string[];
  current: string | undefined;
  onClose: () => void;
  /** '' = narration. */
  onPick: (character: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');

  useEffect(() => {
    if (visible) setName('');
  }, [visible]);

  const add = () => {
    const n = name.trim().replace(/\s+/g, ' ');
    if (n) onPick(n);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Who says this line?</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.sub} />
            </Pressable>
          </View>
          <Text style={styles.sub}>Characters only live inside this joke. They are not added to People.</Text>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips} style={{ maxHeight: 180 }}>
            <Chip
              label="Narration (nobody)"
              icon="book-outline"
              selected={current === ''}
              color={colors.sub}
              onPress={() => onPick('')}
            />
            {characters.map((c) => (
              <Chip key={c} label={c} selected={current === c} onPress={() => onPick(c)} />
            ))}
          </ScrollView>

          <Text style={styles.label}>New character</Text>
          <View style={styles.newRow}>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Her, the bartender, a duck"
              placeholderTextColor={colors.faint}
              style={styles.input}
              autoCapitalize="sentences"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={add}
              accessibilityLabel="New character name"
            />
            <Button label="Use" small onPress={add} disabled={!name.trim()} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(43,34,51,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: space.lg,
    paddingHorizontal: space.lg,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13, color: colors.sub, marginTop: 4, marginBottom: space.md, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.sub, marginTop: space.lg, marginBottom: space.sm },
  newRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.bg,
  },
});
