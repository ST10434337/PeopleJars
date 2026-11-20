import { createPretendTransport } from './pretend';
import type { Transport } from './transport';

export type { Peer, Transport } from './transport';

let current: Transport | null | undefined;

/**
 * The connection to use, or null when this build has none. Until the real Nearby
 * connection is added (step 4 in docs/ROADMAP.md), only development builds have
 * one: the Pretend friend. Release builds show sharing as "coming soon".
 */
export function getTransport(): Transport | null {
  if (current === undefined) current = __DEV__ ? createPretendTransport() : null;
  return current;
}
