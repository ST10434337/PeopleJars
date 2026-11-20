import { useCallback, useEffect, useRef, useState } from 'react';

import { getTransport, Peer } from './nearby';
import { decodeMsg, encodeMsg, newNonce, pairCode, SHARE_VERSION, ShareMsg } from './share';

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
}: {
  myName: string;
  myPhoneId: string;
  onMessage: (m: ShareMsg) => void;
  /** The other phone went away (or hung up) while connected. */
  onLost: () => void;
}) {
  const transport = getTransport();
  const [peers, setPeers] = useState<Peer[]>([]);
  const [invitation, setInvitation] = useState<Peer | null>(null);
  const [link, setLink] = useState<Link | null>(null);

  const linkRef = useRef<Link | null>(null);
  const nonceRef = useRef('');
  const me = useRef({ myName, myPhoneId });
  const handlers = useRef({ onMessage, onLost });
  useEffect(() => {
    me.current = { myName, myPhoneId };
    handlers.current = { onMessage, onLost };
  });

  const update = (next: Link | null) => {
    linkRef.current = next;
    setLink(next);
  };

  useEffect(() => {
    if (!transport) return;
    const subs = [
      transport.onPeerFound((p) => setPeers((list) => (list.some((x) => x.peerId === p.peerId) ? list : [...list, p]))),
      transport.onPeerLost(({ peerId }) => setPeers((list) => list.filter((x) => x.peerId !== peerId))),
      transport.onInvitationReceived((p) => setInvitation(p)),
      transport.onConnected((peer) => {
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
      subs.forEach((off) => off());
      transport.stopAdvertise().catch(() => {});
      transport.stopDiscovery().catch(() => {});
      transport.disconnect().catch(() => {});
    };
  }, [transport]);

  /** Be visible to friends who are sending (Get from a friend). */
  const advertise = useCallback(async () => {
    await transport?.startAdvertise(me.current.myName);
  }, [transport]);

  /** Look for friends who are visible (Share with a friend). */
  const discover = useCallback(async () => {
    await transport?.startDiscovery(me.current.myName);
  }, [transport]);

  const connectTo = useCallback(
    async (peer: Peer) => {
      await transport?.stopDiscovery();
      await transport?.requestConnection(peer.peerId);
    },
    [transport],
  );

  const accept = useCallback(async () => {
    if (!invitation) return;
    await transport?.stopAdvertise();
    await transport?.acceptConnection(invitation.peerId);
  }, [transport, invitation]);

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
