import { useCallback, useMemo } from 'react';

import { announceSecret, readMarks, SECRETS } from './secrets';
import { useActions, useSettings } from './store';

/**
 * The secrets found on this phone, and `find` to record one. The "Secret found"
 * pop-up appears `delayMs` later, so the Easter egg can play out first. Finding
 * one that's already been found does nothing.
 */
export function useSecrets() {
  const { marks } = useSettings();
  const { findSecret } = useActions();
  const found = useMemo(() => readMarks(marks), [marks]);

  const find = useCallback(
    (id: string, delayMs = 0) => {
      const secret = SECRETS.find((s) => s.id === id);
      if (!secret) return;
      const result = findSecret(id);
      if (!result) return;
      setTimeout(() => announceSecret({ secret, first: result.first }), delayMs);
    },
    [findSecret],
  );

  return { found, count: Object.keys(found).length, total: SECRETS.length, find };
}
