/**
 * What goes between a party host and the players' phones.
 *
 * Players send what they do (join, act, add notes, leave). The host answers
 * with each player's own view of the game, so a player's phone only ever gets
 * what that player may see: guessers get the blanked question, only the reader
 * gets the whole note. History is sent as additions, not every time.
 *
 * Any message too big for one Nearby payload is split into chunks and put back
 * together on the other side.
 */
import { MAX_TEXT } from '../nearby/transport';
import { splitIntoParts } from '../share';
import type { Contribution, PartyAction, PartyView } from './types';

/**
 * Put in front of a phone's name while it's in a party. Share uses "share:", so
 * Share never lists party lobbies and the Party never lists sharing phones.
 */
export const PARTY_TAG = 'party:';
/**
 * Raise this whenever what goes between phones changes (messages, actions, the view).
 * A host only lets in phones on the same version, so mismatched apps get a clear
 * "update" message instead of breaking mid-game.
 * 1: first version. 2: heartbeat pings, and guesses that lock after a countdown.
 * 3: notes' dates keep only what is known (`said` instead of `saidAt` + `hasTime`), 1.6.
 * 4: game modes (Finish the Quote: answers, judging, a mode setting), 1.8.
 */
export const PARTY_VERSION = 4;

/** Pings go out this often; a phone not heard from for HEARTBEAT_TIMEOUT_MS counts as gone. */
export const HEARTBEAT_MS = 4_000;
export const HEARTBEAT_TIMEOUT_MS = 15_000;

export type DeniedReason = 'code' | 'started' | 'full' | 'version';

export type ToHost =
  | { t: 'join'; v: number; phoneId: string; name: string; code: string }
  | { t: 'act'; action: PartyAction }
  | { t: 'contribute'; id: string; contribution: Contribution }
  | { t: 'leave' }
  /** Answer to the host's ping: still here. */
  | { t: 'pong' };

/** A player's view, minus the history (sent separately as it grows). */
export type WireView = Omit<PartyView, 'history'> & { historyLength: number };

export type ToPlayer =
  | { t: 'welcome' }
  /** v: the host's PARTY_VERSION, so a refused phone can say which one needs updating (missing before version 2). */
  | { t: 'denied'; reason: DeniedReason; v?: number }
  | { t: 'view'; view: WireView }
  | { t: 'history'; from: number; items: PartyView['history'] }
  | { t: 'contributed'; id: string; added: number; skipped: number; error?: string }
  | { t: 'bye' }
  /** Every few seconds, so both sides notice a dropped phone quickly. */
  | { t: 'ping' };

interface Chunk {
  t: 'chunk';
  id: string;
  i: number;
  n: number;
  data: string;
}

let chunkIds = 0;

/** One message as one or more texts, each small enough for Nearby. */
export function toWire(msg: ToHost | ToPlayer): string[] {
  const json = JSON.stringify(msg);
  if (json.length <= MAX_TEXT) return [json];
  const id = `${Date.now().toString(36)}${(chunkIds++).toString(36)}`;
  const parts = splitIntoParts(json);
  return parts.map((data, i) => JSON.stringify({ t: 'chunk', id, i, n: parts.length, data } satisfies Chunk));
}

/** Puts chunked messages back together, per phone. */
export class Reassembler {
  private boxes = new Map<string, { parts: string[]; got: number; n: number }>();

  /** A whole message when one is complete, otherwise null. Anything that isn't a message is ignored. */
  take(peerId: string, text: string): { t: string } | null {
    let m: unknown;
    try {
      m = JSON.parse(text);
    } catch {
      return null;
    }
    if (!m || typeof m !== 'object' || typeof (m as { t?: unknown }).t !== 'string') return null;
    const msg = m as { t: string };
    if (msg.t !== 'chunk') return msg;

    const c = m as Partial<Chunk>;
    if (typeof c.id !== 'string' || typeof c.data !== 'string') return null;
    if (typeof c.i !== 'number' || typeof c.n !== 'number' || c.n < 1 || c.n > 5000 || c.i < 0 || c.i >= c.n) return null;
    const key = `${peerId}|${c.id}`;
    const box = this.boxes.get(key) ?? { parts: [], got: 0, n: c.n };
    this.boxes.set(key, box);
    if (box.parts[c.i] === undefined) box.got++;
    box.parts[c.i] = c.data;
    if (box.got < box.n) return null;
    this.boxes.delete(key);
    try {
      const whole = JSON.parse(box.parts.join(''));
      return whole && typeof whole === 'object' && typeof whole.t === 'string' ? whole : null;
    } catch {
      return null;
    }
  }

  forget(peerId: string) {
    for (const key of [...this.boxes.keys()]) if (key.startsWith(`${peerId}|`)) this.boxes.delete(key);
  }
}

/** A party's name as phones see it nearby, and back. */
export const lobbyName = (partyName: string) => PARTY_TAG + partyName.slice(0, 40);
export const parseLobbyName = (endpointName: string): string | null =>
  endpointName.startsWith(PARTY_TAG) ? endpointName.slice(PARTY_TAG.length) || 'A party' : null;
