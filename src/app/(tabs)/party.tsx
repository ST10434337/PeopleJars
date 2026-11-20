import React from 'react';
import { ScrollView } from 'react-native';

import { EmptyState } from '@/components/ui';

/** Jar Party lands here (see docs/ROADMAP.md, step 5). Until then, a short promise. */
export default function PartyScreen() {
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <EmptyState
        icon="sparkles-outline"
        title="Jar Party is coming"
        body="Everyone adds notes from their own jar, one person reads them out, and the rest guess who said it. Phone to phone, no internet, and nothing is kept when the game ends."
      />
    </ScrollView>
  );
}
