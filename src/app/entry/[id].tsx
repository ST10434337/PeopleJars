import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { EntryEditor } from '@/components/EntryEditor';
import { EmptyState } from '@/components/ui';
import { confirm } from '@/lib/confirm';
import { goBack } from '@/lib/nav';
import { entryToDraft, useActions, useData } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';

export default function EditEntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries } = useData();
  const { updateEntry, deleteEntry } = useActions();
  const headerHeight = useHeaderHeight();
  // Looked up in the visible list, so a locked explicit note cannot be opened by id.
  const entry = entries.find((e) => e.id === id);
  const initial = useMemo(() => (entry ? entryToDraft(entry) : null), [entry?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!entry || !initial) {
    return <EmptyState icon="document-outline" title="That note is not here" body="It may have been deleted or locked." />;
  }

  return (
    <EntryEditor
      initial={initial}
      resetKey={entry.id}
      submitLabel="Save changes"
      keyboardOffset={headerHeight}
      allowUnassigned={false}
      header={
        entry.sharedBy ? (
          <View style={styles.from}>
            <Ionicons name="paper-plane-outline" size={15} color={colors.paraphrase} />
            <Text style={styles.fromText}>From {entry.sharedBy}</Text>
          </View>
        ) : undefined
      }
      onSubmit={(draft) => {
        updateEntry(entry.id, draft);
        goBack();
      }}
      onDelete={() =>
        confirm('Delete this note?', 'It will be removed from the jar for good.', 'Delete', () => {
          deleteEntry(entry.id);
          goBack();
        })
      }
    />
  );
}

const styles = StyleSheet.create({
  from: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.paraphraseSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: space.sm,
  },
  fromText: { fontSize: 13, fontWeight: '700', color: colors.paraphrase },
});
