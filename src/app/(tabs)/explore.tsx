import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SearchView } from '@/components/SearchView';
import { StatsView } from '@/components/StatsView';
import { Segmented } from '@/components/ui';
import { space } from '@/lib/theme';

type Pane = 'search' | 'stats';

const PANES: { value: Pane; label: string }[] = [
  { value: 'search', label: 'Search' },
  { value: 'stats', label: 'Stats' },
];

/**
 * Search and Stats in one tab. Once opened, each half stays mounted (just hidden),
 * so switching back keeps your filters and the stats scope you picked.
 */
export default function ExploreScreen() {
  const [pane, setPane] = useState<Pane>('search');
  const [statsOpened, setStatsOpened] = useState(false);

  const choose = (next: Pane) => {
    if (next === 'stats') setStatsOpened(true);
    setPane(next);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.switch}>
        <Segmented options={PANES} value={pane} onChange={choose} />
      </View>
      <View style={[styles.pane, pane !== 'search' && styles.hidden]}>
        <SearchView />
      </View>
      {statsOpened ? (
        <View style={[styles.pane, pane !== 'stats' && styles.hidden]}>
          <StatsView />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { paddingHorizontal: space.lg, paddingTop: 2, paddingBottom: space.md },
  pane: { flex: 1 },
  hidden: { display: 'none' },
});
