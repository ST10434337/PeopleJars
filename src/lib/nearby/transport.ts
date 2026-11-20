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
