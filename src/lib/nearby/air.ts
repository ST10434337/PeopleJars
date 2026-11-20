/**
 * "Air": an in-memory stand-in for the radio, so several pretend phones in one
 * app can find and talk to each other through the same Transport interface as
 * real Nearby, with the same message size limit. Used for the pretend party
 * (joining a party on one phone, in Expo Go or the web preview).
 *
 * Behaves like expo-nearby-connections: the connecting phone accepts by itself,
 * the visible phone gets an invitation and must accept, and a hang-up tells the
 * other side.
 */
import { Emitter, MAX_TEXT, Peer, Transport } from './transport';

interface Station {
  id: string;
  advertising: string | null;
  discovering: boolean;
  /** Name used when this station connects to someone. */
  name: string;
  links: Set<string>;
  found: Emitter<Peer>;
  lost: Emitter<{ peerId: string }>;
  invited: Emitter<Peer>;
  connected: Emitter<Peer>;
  disconnected: Emitter<{ peerId: string }>;
  text: Emitter<{ peerId: string; text: string }>;
}

export class Air {
  private stations = new Map<string, Station>();
  /** Pending requests: target id → requester id. */
  private requests = new Map<string, Set<string>>();

  private station(id: string): Station {
    let s = this.stations.get(id);
    if (!s) {
      s = {
        id,
        advertising: null,
        discovering: false,
        name: id,
        links: new Set(),
        found: new Emitter(),
        lost: new Emitter(),
        invited: new Emitter(),
        connected: new Emitter(),
        disconnected: new Emitter(),
        text: new Emitter(),
      };
      this.stations.set(id, s);
    }
    return s;
  }

  private soon(fn: () => void, ms = 30) {
    setTimeout(fn, ms);
  }

  /** A Transport for one pretend phone in this air. */
  transport(id: string, kind: Transport['kind'] = 'pretend'): Transport {
    const me = this.station(id);
    const announce = (to: Station) => {
      for (const s of this.stations.values()) {
        if (s.id !== to.id && s.advertising) to.found.emit({ peerId: s.id, name: s.advertising });
      }
    };
    const hangUp = (otherId: string) => {
      const other = this.stations.get(otherId);
      if (!me.links.delete(otherId)) return;
      other?.links.delete(me.id);
      if (other) this.soon(() => other.disconnected.emit({ peerId: me.id }));
    };

    return {
      kind,
      async prepare() {},
      startAdvertise: async (name) => {
        me.advertising = name;
        me.name = name;
        for (const s of this.stations.values()) {
          if (s.id !== me.id && s.discovering) this.soon(() => s.found.emit({ peerId: me.id, name }));
        }
      },
      stopAdvertise: async () => {
        if (!me.advertising) return;
        me.advertising = null;
        for (const s of this.stations.values()) {
          if (s.id !== me.id && s.discovering) this.soon(() => s.lost.emit({ peerId: me.id }));
        }
      },
      startDiscovery: async (name) => {
        me.discovering = true;
        me.name = name;
        this.soon(() => announce(me), 300);
      },
      stopDiscovery: async () => {
        me.discovering = false;
      },
      requestConnection: async (peerId) => {
        const target = this.stations.get(peerId);
        if (!target?.advertising) throw new Error('That phone is not visible any more');
        const pending = this.requests.get(peerId) ?? new Set<string>();
        pending.add(me.id);
        this.requests.set(peerId, pending);
        this.soon(() => target.invited.emit({ peerId: me.id, name: me.name }), 200);
      },
      acceptConnection: async (peerId) => {
        const requester = this.stations.get(peerId);
        if (!requester || !this.requests.get(me.id)?.delete(peerId)) throw new Error('No such request');
        me.links.add(peerId);
        requester.links.add(me.id);
        this.soon(() => {
          me.connected.emit({ peerId, name: requester.name });
          requester.connected.emit({ peerId: me.id, name: me.advertising ?? me.name });
        }, 150);
      },
      rejectConnection: async (peerId) => {
        this.requests.get(me.id)?.delete(peerId);
      },
      disconnect: async (peerId) => {
        if (peerId) hangUp(peerId);
        else for (const other of [...me.links]) hangUp(other);
      },
      sendText: async (peerId, text) => {
        if (!me.links.has(peerId)) throw new Error('Not connected');
        if (text.length > MAX_TEXT) throw new Error(`Message too big (${text.length} > ${MAX_TEXT})`);
        const target = this.stations.get(peerId);
        this.soon(() => {
          if (target && me.links.has(peerId)) target.text.emit({ peerId: me.id, text });
        }, 10);
      },
      onPeerFound: (cb) => me.found.on(cb),
      onPeerLost: (cb) => me.lost.on(cb),
      onInvitationReceived: (cb) => me.invited.on(cb),
      onConnected: (cb) => me.connected.on(cb),
      onDisconnected: (cb) => me.disconnected.on(cb),
      onTextReceived: (cb) => me.text.on(cb),
    };
  }
}
