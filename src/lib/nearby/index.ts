import { createNearbyTransport } from './nearby';
import { createPretendTransport } from './pretend';
import type { Transport } from './transport';

export type { Peer, Transport } from './transport';
export { explainProblem, NearbyError } from './transport';

let current: Transport | null | undefined;

/**
 * The connection to use, or null when this build has none:
 * - Android builds (release APK, or `npx expo run:android`): the real Nearby connection.
 * - Expo Go and the web preview in development: the Pretend friend, "Josh".
 * - Anywhere else: none, and sharing shows "Coming soon".
 */
export function getTransport(): Transport | null {
  if (current === undefined) current = createNearbyTransport() ?? (__DEV__ ? createPretendTransport() : null);
  return current;
}
