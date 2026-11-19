import { useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import React, { useMemo } from 'react';

import { EntryEditor } from '@/components/EntryEditor';
import { EmptyState } from '@/components/ui';
import { confirm } from '@/lib/confirm';
import { goBack } from '@/lib/nav';
import { entryToDraft, useActions, useData } from '@/lib/store';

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
