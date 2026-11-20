/**
 * The host phone's side of a party over Nearby: makes the lobby visible, lets
 * friends' phones in when they know the code, passes what they do to the
 * PartyHost, and keeps each one's screen up to date with their own view.
 */
import type { Transport, Unsubscribe } from '../nearby/transport';
import type { PartyHost } from './host';
import {
  DeniedReason,
  HEARTBEAT_MS,
  HEARTBEAT_TIMEOUT_MS,
  lobbyName,
  PARTY_TAG,
  PARTY_VERSION,
  Reassembler,
  ToHost,
  ToPlayer,
  toWire,
  WireView,
} from './protocol';
import type { Contribution, PartyAction } from './types';

/** How long a phone may stay connected without saying who it is. */
const JOIN_TIMEOUT_MS = 20_000;

interface PeerState {
  phoneId: string | null;
  lastView: string;
  historySent: number;
  joinTimer: ReturnType<typeof setTimeout> | null;
  /** When anything last arrived from this phone. */
  lastHeard: number;
}

export class PartyHostLink {
  private peers = new Map<string, PeerState>();
  private reassembler = new Reassembler();
  private subs: Unsubscribe[] = [];
  private stopped = false;
  private beat: ReturnType<typeof setInterval> | null = null;

  constructor(
    private host: PartyHost,
    private transport: Transport,
  ) {}

  /** Asks for permissions and makes the lobby visible nearby. Throws (NearbyError) when it can't. */
  async start(): Promise<void> {
    const t = this.transport;
    await t.prepare();
    this.subs = [
      t.onInvitationReceived((p) => {
        if (p.name.startsWith(PARTY_TAG)) t.acceptConnection(p.peerId).catch(() => {});
        else t.rejectConnection(p.peerId).catch(() => {});
      }),
      t.onConnected((p) => {
        this.peers.set(p.peerId, {
          phoneId: null,
          lastView: '',
          historySent: 0,
          joinTimer: setTimeout(() => this.hangUp(p.peerId), JOIN_TIMEOUT_MS),
          lastHeard: Date.now(),
        });
      }),
      t.onDisconnected(({ peerId }) => this.dropped(peerId)),
      t.onTextReceived(({ peerId, text }) => {
        const st = this.peers.get(peerId);
        if (st) st.lastHeard = Date.now();
        const m = this.reassembler.take(peerId, text);
        if (m) this.handle(peerId, m as ToHost);
      }),
      this.host.subscribe(() => this.syncAll()),
    ];
    await t.startAdvertise(lobbyName(this.host.raw.name));
    this.beat = setInterval(() => this.heartbeat(), HEARTBEAT_MS);
  }

  /** Ping everyone; hang up on any phone that has gone quiet (it then counts as away and can rejoin). */
  private heartbeat() {
    const now = Date.now();
    for (const [peerId, st] of [...this.peers]) {
      if (!st.phoneId) continue;
      if (now - st.lastHeard > HEARTBEAT_TIMEOUT_MS) this.hangUp(peerId);
      else this.send(peerId, { t: 'ping' });
    }
  }

  /** Tells everyone the party is over and hangs up. */
  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    for (const [peerId, st] of this.peers) if (st.phoneId) this.send(peerId, { t: 'bye' });
    this.subs.forEach((off) => off());
    this.subs = [];
    try {
      await this.transport.stopAdvertise();
      await new Promise((r) => setTimeout(r, 400)); // let the goodbyes go out
      await this.transport.disconnect();
    } catch {
      // Already gone.
    }
    for (const st of this.peers.values()) if (st.joinTimer) clearTimeout(st.joinTimer);
    this.peers.clear();
  }

  private send(peerId: string, msg: ToPlayer) {
    for (const text of toWire(msg)) this.transport.sendText(peerId, text).catch(() => {});
  }

  private hangUp(peerId: string) {
    this.transport.disconnect(peerId).catch(() => {});
    this.dropped(peerId);
  }

  private deny(peerId: string, reason: DeniedReason) {
    this.send(peerId, { t: 'denied', reason, v: PARTY_VERSION });
    setTimeout(() => this.hangUp(peerId), 600);
  }

  private handle(peerId: string, m: ToHost) {
    const st = this.peers.get(peerId);
    if (!st || this.stopped) return;

    if (m.t === 'join') {
      if (m.v !== PARTY_VERSION) return this.deny(peerId, 'version');
      if (String(m.code) !== this.host.raw.code) return this.deny(peerId, 'code');
      const phoneId = String(m.phoneId || '').slice(0, 80);
      if (!phoneId) return this.deny(peerId, 'code');
      const res = this.host.addRemote(phoneId, String(m.name ?? ''));
      if (res !== 'ok') return this.deny(peerId, res);
      // The same phone on an older connection: forget that one.
      for (const [otherId, other] of this.peers) {
        if (otherId !== peerId && other.phoneId === phoneId) {
          other.phoneId = null;
          this.transport.disconnect(otherId).catch(() => {});
        }
      }
      if (st.joinTimer) clearTimeout(st.joinTimer);
      st.joinTimer = null;
      st.phoneId = phoneId;
      st.lastView = '';
      st.historySent = 0;
      this.send(peerId, { t: 'welcome' });
      this.sync(peerId);
      return;
    }

    const phoneId = st.phoneId;
    if (!phoneId) return;
    if (m.t === 'act' && m.action && typeof m.action === 'object' && typeof (m.action as { t?: unknown }).t === 'string') {
      this.host.act(phoneId, m.action as PartyAction).catch(() => {});
    } else if (m.t === 'contribute' && m.contribution && typeof m.id === 'string') {
      const c = m.contribution as Contribution;
      const safe: Contribution = {
        notes: Array.isArray(c.notes) ? c.notes.slice(0, 5000) : [],
        mapping: c.mapping && typeof c.mapping === 'object' ? c.mapping : {},
        names: c.names && typeof c.names === 'object' ? c.names : {},
      };
      this.host
        .contribute(phoneId, safe)
        .then((r) => this.send(peerId, { t: 'contributed', id: m.id, ...r }))
        .catch((e) => this.send(peerId, { t: 'contributed', id: m.id, added: 0, skipped: 0, error: e instanceof Error ? e.message : String(e) }));
    } else if (m.t === 'pong') {
      // Still here: noted when it arrived.
    } else if (m.t === 'leave') {
      st.phoneId = null;
      this.host.setAway(phoneId, true).catch(() => {});
      setTimeout(() => this.hangUp(peerId), 300);
    }
  }

  private dropped(peerId: string) {
    const st = this.peers.get(peerId);
    this.peers.delete(peerId);
    this.reassembler.forget(peerId);
    if (st?.joinTimer) clearTimeout(st.joinTimer);
    if (st?.phoneId && !this.stopped) this.host.setAway(st.phoneId, true).catch(() => {});
  }

  private syncAll() {
    for (const peerId of this.peers.keys()) this.sync(peerId);
  }

  /** Sends one player whatever changed in their view: new history first, then the view. */
  private sync(peerId: string) {
    const st = this.peers.get(peerId);
    if (!st?.phoneId || this.stopped) return;
    if (!this.host.hasPlayer(st.phoneId)) {
      // Taken out of the lobby (e.g. by leaving): nothing more to show them.
      return;
    }
    const { history, ...rest } = this.host.view(st.phoneId);
    if (history.length < st.historySent) {
      st.historySent = 0; // Play again: history starts over
      this.send(peerId, { t: 'history', from: 0, items: [] });
    }
    if (history.length > st.historySent) {
      this.send(peerId, { t: 'history', from: st.historySent, items: history.slice(st.historySent) });
      st.historySent = history.length;
    }
    const view: WireView = { ...rest, historyLength: history.length };
    const json = JSON.stringify(view);
    if (json === st.lastView) return;
    st.lastView = json;
    this.send(peerId, { t: 'view', view });
  }
}
