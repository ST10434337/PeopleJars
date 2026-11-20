/**
 * The connection layer: how phones find each other and swap text messages.
 *
 * The shape follows `expo-nearby-connections` (Google Nearby Connections on
 * Android) one-to-one, so the real version (step 4 in docs/ROADMAP.md) is a thin
 * wrapper. Until then the only version is the Pretend one, which simulates a
 * friend's phone so every screen can be built and tested in Expo Go.
 */

export interface Peer {
  peerId: string;
  name: string;
}

export type Unsubscribe = () => void;

export interface Transport {
  /** 'pretend' shows a banner, so nobody mistakes it for a real phone. */
  kind: 'pretend' | 'nearby';
  /** Ask for what the connection needs (permissions, Play services) before looking or being visible. Throws NearbyError. */
  prepare(): Promise<void>;
  /** Become visible to phones that are looking. */
  startAdvertise(name: string): Promise<void>;
  stopAdvertise(): Promise<void>;
  /** Look for visible phones (reported through onPeerFound / onPeerLost). */
  startDiscovery(name: string): Promise<void>;
  stopDiscovery(): Promise<void>;
  /** Ask a found phone to connect. Its owner sees onInvitationReceived. */
  requestConnection(peerId: string): Promise<void>;
  acceptConnection(peerId: string): Promise<void>;
  rejectConnection(peerId: string): Promise<void>;
  /** Hang up one phone, or every phone when no id is given. */
  disconnect(peerId?: string): Promise<void>;
  /** One message. Keep it under MAX_TEXT; bigger things are split by the protocol. */
  sendText(peerId: string, text: string): Promise<void>;

  onPeerFound(cb: (peer: Peer) => void): Unsubscribe;
  onPeerLost(cb: (peer: { peerId: string }) => void): Unsubscribe;
  onInvitationReceived(cb: (peer: Peer) => void): Unsubscribe;
  onConnected(cb: (peer: Peer) => void): Unsubscribe;
  onDisconnected(cb: (peer: { peerId: string }) => void): Unsubscribe;
  onTextReceived(cb: (msg: { peerId: string; text: string }) => void): Unsubscribe;
}

/**
 * Biggest single message, in characters. Nearby's byte payloads top out at 32 KB,
 * and a character can take up to 4 bytes in UTF-8, so stay well under 8 KB.
 */
export const MAX_TEXT = 7000;

export type NearbyProblem =
  /** Nearby devices (or location, on older phones) was refused; asking again is still possible. */
  | 'permission-denied'
  /** Refused with "don't ask again": only the phone's settings can fix it. */
  | 'permission-blocked'
  | 'no-play-services'
  /** Could not start looking or being visible: usually Bluetooth, Wi-Fi or location is switched off. */
  | 'cannot-start';

export class NearbyError extends Error {
  constructor(
    public problem: NearbyProblem,
    detail?: string,
  ) {
    super(detail ? `${problem}: ${detail}` : problem);
  }
}

/**
 * What to tell the person, whether the phone's settings page would help, and the
 * raw error (shown small, so a failure on someone's phone can be reported exactly).
 */
export function explainProblem(e: unknown): { title: string; body: string; openSettings: boolean; detail: string } {
  const detail = e instanceof Error ? e.message : String(e);
  return { ...describe(e instanceof NearbyError ? e.problem : 'cannot-start'), detail };
}

function describe(problem: NearbyProblem): { title: string; body: string; openSettings: boolean } {
  switch (problem) {
    case 'permission-denied':
      return {
        title: 'Allow Nearby devices',
        body: 'Sharing finds your friend’s phone over Bluetooth and Wi-Fi, so it needs the Nearby devices permission. Nothing goes over the internet.',
        openSettings: false,
      };
    case 'permission-blocked':
      return {
        title: 'Nearby devices is turned off',
        body: 'Turn on Nearby devices for People Jars in your phone’s settings (Permissions), then come back.',
        openSettings: true,
      };
    case 'no-play-services':
      return {
        title: 'Needs Google Play services',
        body: 'Phone-to-phone sharing uses Google’s Nearby Connections, which this phone doesn’t have.',
        openSettings: false,
      };
    default:
      return {
        title: 'Couldn’t start Nearby',
        body: 'Check Bluetooth and Wi-Fi are on (and Location, on older phones), then try again.',
        openSettings: false,
      };
  }
}

/** A tiny event list for transports. */
export class Emitter<T> {
  private subs = new Set<(v: T) => void>();
  on(cb: (v: T) => void): Unsubscribe {
    this.subs.add(cb);
    return () => {
      this.subs.delete(cb);
    };
  }
  emit(v: T) {
    for (const cb of [...this.subs]) cb(v);
  }
}
