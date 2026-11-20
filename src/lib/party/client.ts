/**
 * A player's phone in someone else's party: finds lobbies nearby, joins with
 * the code, shows what the host sends, and sends back what this player does.
 * If the connection drops, it can rejoin the same party (same phone id, so the
 * host keeps the score).
 */
import type { Peer, Transport, Unsubscribe } from '../nearby/transport';
import {
  DeniedReason,
  HEARTBEAT_MS,
  HEARTBEAT_TIMEOUT_MS,
  PARTY_TAG,
  PARTY_VERSION,
  parseLobbyName,
  Reassembler,
  ToHost,
  ToPlayer,
  toWire,
} from './protocol';
import type { Contribution, PartyAction, PartyView } from './types';

export type ClientStatus = 'idle' | 'joining' | 'in' | 'lost' | 'rejoining' | 'ended';
export type JoinResult = 'ok' | DeniedReason | 'failed';

const JOIN_TIMEOUT_MS = 25_000;
const CONTRIBUTE_TIMEOUT_MS = 90_000;

export interface Lobby {
  peerId: string;
  name: string;
}

export class PartyClient {
  readonly role = 'player' as const;
  status: ClientStatus = 'idle';
  lobbies: Lobby[] = [];
  /** The host's party version, from its last refusal (hosts before version 2 didn't say, so 1). */
  hostVersion: number | null = null;
  private view: PartyView | null = null;
  private history: PartyView['history'] = [];
  private listeners = new Set<() => void>();
  private subs: Unsubscribe[] = [];
  private reassembler = new Reassembler();
  private lobby: Lobby | null = null;
  private code = '';
  private hostPeer: string | null = null;
  private joinDone: ((r: JoinResult) => void) | null = null;
  private joinTimer: ReturnType<typeof setTimeout> | null = null;
  private pending = new Map<string, { resolve: (r: { added: number; skipped: number }) => void; reject: (e: Error) => void }>();
  private counter = 0;
  /** When anything last arrived from the host. */
  private lastHeard = 0;
  private beat: ReturnType<typeof setInterval> | null = null;

  constructor(
    private transport: Transport,
    private me: { id: string; name: string },
  ) {}

  get kind() {
    return this.transport.kind;
  }

  /** The party this phone joined: remembered so it can rejoin after the app restarts. */
  get joined(): { name: string; code: string } | null {
    return this.lobby && this.code ? { name: this.lobby.name, code: this.code } : null;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private changed() {
    for (const fn of [...this.listeners]) fn();
  }

  private listen() {
    if (this.subs.length) return;
    const t = this.transport;
    // The host pings every few seconds. Silence for longer than that means the connection is gone,
    // even if Android hasn't said so yet.
    this.beat = setInterval(() => {
      if (this.status === 'in' && Date.now() - this.lastHeard > HEARTBEAT_TIMEOUT_MS) {
        const peer = this.hostPeer;
        this.hostPeer = null;
        this.status = 'lost';
        this.changed();
        if (peer) this.transport.disconnect(peer).catch(() => {});
      }
    }, HEARTBEAT_MS);
    this.subs = [
      t.onPeerFound((p) => this.found(p)),
      t.onPeerLost(({ peerId }) => {
        this.lobbies = this.lobbies.filter((l) => l.peerId !== peerId);
        this.changed();
      }),
      t.onConnected((p) => {
        if (!this.lobby || p.peerId !== this.lobby.peerId || (this.status !== 'joining' && this.status !== 'rejoining')) return;
        this.hostPeer = p.peerId;
        this.send({ t: 'join', v: PARTY_VERSION, phoneId: this.me.id, name: this.me.name, code: this.code });
      }),
      t.onDisconnected(({ peerId }) => {
        if (peerId !== this.hostPeer) return;
        this.hostPeer = null;
        this.reassembler.forget(peerId);
        if (this.status === 'joining' || this.status === 'rejoining') this.finishJoin('failed');
        else if (this.status === 'in') {
          this.status = 'lost';
          this.changed();
        }
      }),
      t.onTextReceived(({ peerId, text }) => {
        if (peerId !== this.hostPeer) return;
        this.lastHeard = Date.now();
        const m = this.reassembler.take(peerId, text);
        if (m) this.handle(m as ToPlayer);
      }),
    ];
  }

  private found(p: Peer) {
    const name = parseLobbyName(p.name);
    if (!name) return;
    if (!this.lobbies.some((l) => l.peerId === p.peerId)) this.lobbies = [...this.lobbies, { peerId: p.peerId, name }];
    this.changed();
    // Rejoining: the same party showed up again (it may have a new id after a drop).
    if (this.status === 'rejoining' && this.lobby && name === this.lobby.name && !this.hostPeer) {
      this.lobby = { peerId: p.peerId, name };
      this.transport.stopDiscovery().catch(() => {});
      this.transport.requestConnection(p.peerId).catch(() => this.finishJoin('failed'));
    }
  }

  /** Start listing parties nearby (this.lobbies). Throws NearbyError if Nearby can't start. */
  async look(): Promise<void> {
    this.listen();
    this.lobbies = [];
    this.changed();
    await this.transport.prepare();
    await this.transport.startDiscovery(PARTY_TAG + this.me.name);
  }

  async join(lobby: Lobby, code: string): Promise<JoinResult> {
    this.listen();
    this.lobby = lobby;
    this.code = code.replace(/\D/g, '');
    this.status = 'joining';
    this.changed();
    const result = new Promise<JoinResult>((resolve) => {
      this.joinDone = resolve;
    });
    this.joinTimer = setTimeout(() => this.finishJoin('failed'), JOIN_TIMEOUT_MS);
    try {
      await this.transport.stopDiscovery();
      await this.transport.requestConnection(lobby.peerId);
    } catch {
      this.finishJoin('failed');
    }
    return result;
  }

  /** After a drop: look for the same party again and rejoin it. */
  async rejoin(): Promise<JoinResult> {
    if (!this.lobby) return 'failed';
    this.status = 'rejoining';
    this.changed();
    const result = new Promise<JoinResult>((resolve) => {
      this.joinDone = resolve;
    });
    this.joinTimer = setTimeout(() => this.finishJoin('failed'), JOIN_TIMEOUT_MS);
    try {
      await this.transport.disconnect();
      await this.transport.startDiscovery(PARTY_TAG + this.me.name);
    } catch {
      this.finishJoin('failed');
    }
    return result;
  }

  private finishJoin(r: JoinResult) {
    if (this.joinTimer) clearTimeout(this.joinTimer);
    this.joinTimer = null;
    const done = this.joinDone;
    this.joinDone = null;
    if (r === 'ok') this.status = 'in';
    else if (this.status === 'rejoining') this.status = 'lost';
    else if (this.status === 'joining') this.status = 'idle';
    if (r !== 'ok' && this.hostPeer) this.transport.disconnect(this.hostPeer).catch(() => {});
    this.changed();
    done?.(r);
  }

  private send(msg: ToHost) {
    const peer = this.hostPeer;
    if (!peer) throw new Error('Not connected to the host');
    for (const text of toWire(msg)) this.transport.sendText(peer, text).catch(() => {});
  }

  private handle(m: ToPlayer) {
    switch (m.t) {
      case 'welcome':
        this.lastHeard = Date.now();
        this.finishJoin('ok');
        break;
      case 'ping':
        try {
          this.send({ t: 'pong' });
        } catch {
          // Not connected any more; the heartbeat check will notice.
        }
        break;
      case 'denied':
        this.hostVersion = typeof m.v === 'number' ? m.v : 1;
        this.finishJoin(m.reason);
        break;
      case 'history':
        this.history = m.from === 0 ? [...m.items] : [...this.history.slice(0, m.from), ...m.items];
        if (this.view) this.view = { ...this.view, history: this.history };
        this.changed();
        break;
      case 'view': {
        const { historyLength: _length, ...rest } = m.view;
        this.view = { ...rest, history: this.history };
        this.changed();
        break;
      }
      case 'contributed': {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) p?.reject(new Error(m.error));
        else p?.resolve({ added: m.added, skipped: m.skipped });
        break;
      }
      case 'bye':
        this.status = 'ended';
        this.changed();
        this.transport.disconnect().catch(() => {});
        break;
    }
  }

  // ---------------------------------------------------------------- what screens use

  viewFor(): PartyView | null {
    return this.view;
  }

  act(a: PartyAction): Promise<void> {
    try {
      this.send({ t: 'act', action: a });
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  }

  contribute(c: Contribution): Promise<{ added: number; skipped: number }> {
    const id = `c${Date.now().toString(36)}${(this.counter++).toString(36)}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('The host didn’t answer. Try again.'));
      }, CONTRIBUTE_TIMEOUT_MS);
      this.pending.set(id, {
        resolve: (r) => {
          clearTimeout(timer);
          resolve(r);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      try {
        this.send({ t: 'contribute', id, contribution: c });
      } catch (e) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  }

  lastPicks(): string[] {
    return this.view?.myPicks ?? [];
  }

  /** Leave the party (the host is told) and stop everything. */
  async destroy(): Promise<void> {
    if (this.hostPeer && this.status === 'in') {
      try {
        this.send({ t: 'leave' });
        await new Promise((r) => setTimeout(r, 300));
      } catch {
        // Not connected any more.
      }
    }
    if (this.joinTimer) clearTimeout(this.joinTimer);
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    this.subs.forEach((off) => off());
    this.subs = [];
    this.listeners.clear();
    try {
      await this.transport.stopDiscovery();
      await this.transport.disconnect();
    } catch {
      // Already gone.
    }
  }
}
