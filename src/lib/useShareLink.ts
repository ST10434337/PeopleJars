import { useCallback, useEffect, useRef, useState } from 'react';

import { getTransport, Peer } from './nearby';
import { decodeMsg, encodeMsg, newNonce, pairCode, SHARE_TAG, SHARE_VERSION, ShareMsg } from './share';

/** How long to wait for a phone to connect before giving up. The library never says when the other side says no. */
const CONNECT_TIMEOUT_MS = 30_000;

/** Peers named with the share tag, tag removed; anything else (a party lobby) is not for us. */
const asSharePeer = (p: Peer): Peer | null =>
  p.name.startsWith(SHARE_TAG) ? { peerId: p.peerId, name: p.name.slice(SHARE_TAG.length) || 'A phone' } : null;

export interface Link {
  peer: Peer;
  /** Filled in once their hello arrives. */
  friend: { phoneId: string; name: string } | null;
  /** The 4 digits both phones show, once both hellos are in. */
  code: string | null;
}

/**
 * One phone-to-phone link for sharing: finding phones (or being found),
 * connecting, swapping hellos and the 4-digit code, then passing every other
 * message to `onMessage`. Everything stops and hangs up when the screen closes.
 */
export function useShareLink({
  myName,
  myPhoneId,
  onMessage,
  onLost,
  onWrongVersion,
}: {
  myName: string;
  myPhoneId: string;
  onMessage: (m: ShareMsg) => void;
  /** The other phone went away (or hung up) while connected. */
  onLost: () => void;
  /** The other phone runs a different share version, so this one hung up. `why` says which phone to update. */
  onWrongVersion: (why: string) => void;
}) {
  const transport = getTransport();
  const [peers, setPeers] = useState<Peer[]>([]);
  const [invitation, setInvitation] = useState<Peer | null>(null);
  const [link, setLink] = useState<Link | null>(null);

  const linkRef = useRef<Link | null>(null);
  const connectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nonceRef = useRef('');
  const me = useRef({ myName, myPhoneId });
  const handlers = useRef({ onMessage, onLost, onWrongVersion });
  useEffect(() => {
    me.current = { myName, myPhoneId };
    handlers.current = { onMessage, onLost, onWrongVersion };
  });

  const update = (next: Link | null) => {
    linkRef.current = next;
    setLink(next);
  };

  useEffect(() => {
    if (!transport) return;
    const subs = [
      transport.onPeerFound((found) => {
        const p = asSharePeer(found);
        if (p) setPeers((list) => (list.some((x) => x.peerId === p.peerId) ? list : [...list, p]));
      }),
      transport.onPeerLost(({ peerId }) => setPeers((list) => list.filter((x) => x.peerId !== peerId))),
      transport.onInvitationReceived((invited) => {
        const p = asSharePeer(invited);
        if (p) setInvitation(p);
        else transport.rejectConnection(invited.peerId).catch(() => {});
      }),
      transport.onConnected((connected) => {
        if (connectTimer.current) clearTimeout(connectTimer.current);
        connectTimer.current = null;
        const peer = asSharePeer(connected) ?? connected;
        nonceRef.current = newNonce();
        update({ peer, friend: null, code: null });
        setInvitation(null);
        const hello: ShareMsg = {
          t: 'hello',
          v: SHARE_VERSION,
          phoneId: me.current.myPhoneId,
          name: me.current.myName,
          nonce: nonceRef.current,
        };
        transport.sendText(peer.peerId, encodeMsg(hello)).catch(() => handlers.current.onLost());
      }),
      transport.onTextReceived(({ peerId, text }) => {
        const current = linkRef.current;
        if (!current || current.peer.peerId !== peerId) return;
        const m = decodeMsg(text);
        if (!m) return;
        if (m.t === 'hello') {
          if (m.v !== SHARE_VERSION) {
            // A different version may not read the notes the same way, so stop before any are sent.
            // Phones from before version 2 don't check, so the newer phone always does it.
            const why =
              typeof m.v === 'number' && m.v > SHARE_VERSION
                ? 'This phone’s People Jars is older than your friend’s. Install the latest version on this phone, then try again. Nothing was shared.'
                : 'Your friend’s People Jars is older than this one. Install the latest version on their phone, then try again. Nothing was shared.';
            update(null);
            transport.disconnect().catch(() => {});
            handlers.current.onWrongVersion(why);
            return;
          }
          update({
            ...current,
            friend: { phoneId: String(m.phoneId), name: String(m.name).slice(0, 80) || current.peer.name },
            code: pairCode(nonceRef.current, String(m.nonce)),
          });
        } else {
          handlers.current.onMessage(m);
        }
      }),
      transport.onDisconnected(({ peerId }) => {
        if (linkRef.current?.peer.peerId !== peerId) return;
        update(null);
        handlers.current.onLost();
      }),
    ];
    return () => {
      if (connectTimer.current) clearTimeout(connectTimer.current);
      subs.forEach((off) => off());
      transport.stopAdvertise().catch(() => {});
      transport.stopDiscovery().catch(() => {});
      transport.disconnect().catch(() => {});
    };
  }, [transport]);

  /** Be visible to friends who are sending (Get from a friend). */
  const advertise = useCallback(async () => {
    if (!transport) return;
    await transport.prepare();
    await transport.startAdvertise(SHARE_TAG + me.current.myName);
  }, [transport]);

  /** Look for friends who are visible (Share with a friend). */
  const discover = useCallback(async () => {
    if (!transport) return;
    await transport.prepare();
    await transport.startDiscovery(SHARE_TAG + me.current.myName);
  }, [transport]);

  /** Give up on a connection that never happens (refused, or the phone went away). */
  const startConnectTimer = useCallback(() => {
    if (connectTimer.current) clearTimeout(connectTimer.current);
    connectTimer.current = setTimeout(() => {
      connectTimer.current = null;
      if (linkRef.current) return;
      transport?.disconnect().catch(() => {});
      handlers.current.onLost();
    }, CONNECT_TIMEOUT_MS);
  }, [transport]);

  const connectTo = useCallback(
    async (peer: Peer) => {
      await transport?.stopDiscovery();
      startConnectTimer();
      await transport?.requestConnection(peer.peerId);
    },
    [transport, startConnectTimer],
  );

  const accept = useCallback(async () => {
    if (!invitation) return;
    await transport?.stopAdvertise();
    startConnectTimer();
    await transport?.acceptConnection(invitation.peerId);
  }, [transport, invitation, startConnectTimer]);

  const reject = useCallback(async () => {
    if (!invitation) return;
    setInvitation(null);
    await transport?.rejectConnection(invitation.peerId);
  }, [transport, invitation]);

  const send = useCallback(
    async (m: ShareMsg) => {
      const current = linkRef.current;
      if (!transport || !current) throw new Error('Not connected');
      await transport.sendText(current.peer.peerId, encodeMsg(m));
    },
    [transport],
  );

  /** Hang up and stop looking or being visible. Never throws: there is nothing left to do if it fails. */
  const hangUp = useCallback(async () => {
    if (connectTimer.current) clearTimeout(connectTimer.current);
    connectTimer.current = null;
    update(null);
    setInvitation(null);
    setPeers([]);
    try {
      await transport?.stopAdvertise();
      await transport?.stopDiscovery();
      await transport?.disconnect();
    } catch {
      // Already gone.
    }
  }, [transport]);

  return { transport, peers, invitation, link, advertise, discover, connectTo, accept, reject, send, hangUp };
}
