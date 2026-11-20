/**
 * A pretend friend's phone, for building and testing sharing without a second
 * phone (Expo Go, the web preview). Development builds only.
 *
 * - When you look for phones (Share with a friend), "Josh" shows up. Connect and
 *   send, and he says he added everything.
 * - When you make your phone visible (Get from a friend), Josh asks to connect
 *   and sends you five sample notes: his, yours, and Uncle Peter's (one explicit).
 *
 * He speaks the same share protocol as a real phone, through the same message
 * size limit, so the screens cannot tell the difference.
 */
import { decodeMsg, encodeMsg, newNonce, SHARE_TAG, SHARE_VERSION, ShareMsg, SharePackage, splitIntoParts } from '../share';
import { Emitter, MAX_TEXT, Peer, Transport } from './transport';

// Named the way the share screens advertise (see SHARE_TAG), so they list him like a real phone.
const FRIEND: Peer = { peerId: 'pretend-josh', name: `${SHARE_TAG}Josh (pretend phone)` };
const FRIEND_PHONE_ID = 'pretend-phone-josh';
const FRIEND_NAME = 'Josh';

function samplePackage(): SharePackage {
  const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).getTime();
  const base = { punchlineId: null, related: [], starred: false, createdAt: Date.now(), source: 'shared' as const };
  return {
    people: [
      { ref: 'p-josh', name: 'Josh', color: '#3C78A8', role: 'sender' },
      { ref: 'p-you', name: 'Bestie', color: '#C9435B', role: 'receiver' },
      { ref: 'p-peter', name: 'Uncle Peter', color: '#6B7A2A', role: 'other' },
    ],
    notes: [
      {
        ...base,
        id: 'n1',
        type: 'quote',
        ownerId: null,
        lines: [{ id: 'l1', personId: 'p-josh', text: 'I only came for the snacks', kind: 'direct' }],
        context: 'At the braai',
        saidAt: at(2026, 10, 3, 19, 40),
        hasTime: true,
        explicit: false,
      },
      {
        ...base,
        id: 'n2',
        type: 'quote',
        ownerId: null,
        lines: [
          { id: 'l1', personId: 'p-you', text: 'Who put pineapple on this?', kind: 'direct' },
          { id: 'l2', personId: 'p-josh', text: 'Not me. Probably.', kind: 'direct' },
        ],
        context: 'Pizza night',
        saidAt: at(2026, 11, 7, 20, 15),
        hasTime: true,
        explicit: false,
      },
      {
        ...base,
        id: 'n3',
        type: 'joke',
        ownerId: 'p-josh',
        lines: [
          { id: 'l1', personId: null, character: '', text: 'Why do jars never win at hide and seek?', kind: 'direct' },
          { id: 'l2', personId: null, character: '', text: 'Everyone can see right through them.', kind: 'direct' },
        ],
        context: '',
        punchlineId: 'l2',
        saidAt: null,
        hasTime: false,
        explicit: false,
      },
      {
        ...base,
        id: 'n4',
        type: 'fact',
        ownerId: 'p-peter',
        lines: [{ id: 'l1', personId: null, text: 'Has never once lost at Monopoly. Nobody knows how.', kind: 'direct' }],
        context: '',
        saidAt: null,
        hasTime: false,
        explicit: false,
      },
      {
        ...base,
        id: 'n5',
        type: 'quote',
        ownerId: null,
        lines: [{ id: 'l1', personId: 'p-peter', text: "That's what she said.", kind: 'direct' }],
        context: 'Family lunch',
        related: [{ kind: 'person', id: 'p-josh' }],
        saidAt: at(2026, 8, 16, 13, 5),
        hasTime: true,
        explicit: true,
      },
    ],
  };
}

export function createPretendTransport(): Transport {
  const found = new Emitter<Peer>();
  const lost = new Emitter<{ peerId: string }>();
  const invited = new Emitter<Peer>();
  const connectedEv = new Emitter<Peer>();
  const disconnectedEv = new Emitter<{ peerId: string }>();
  const textEv = new Emitter<{ peerId: string; text: string }>();

  let advertising = false;
  let discovering = false;
  let connected = false;
  /** Bumped on every hang-up, so Josh's delayed replies from an old connection never arrive. */
  let session = 0;
  let inbox: { id: string; parts: string[]; expected: number } | null = null;

  const later = (ms: number, fn: () => void) => setTimeout(fn, ms);

  /** Josh sends something, a moment later, if still connected to the same session. */
  const friendSays = (m: ShareMsg, ms = 150) => {
    const s = session;
    later(ms, () => {
      if (connected && s === session) textEv.emit({ peerId: FRIEND.peerId, text: encodeMsg(m) });
    });
  };

  const connect = () => {
    connected = true;
    inbox = null;
    connectedEv.emit(FRIEND);
    friendSays({ t: 'hello', v: SHARE_VERSION, phoneId: FRIEND_PHONE_ID, name: FRIEND_NAME, nonce: newNonce() });
  };

  /** Josh's side of the protocol. `iAmSender`: he connected to you (you made your phone visible). */
  let iAmSender = false;
  const friendHears = (text: string) => {
    const m = decodeMsg(text);
    if (!m) return;
    if (m.t === 'hello' && iAmSender) {
      const parts = splitIntoParts(JSON.stringify(samplePackage()));
      const id = `pkg-${Date.now()}`;
      friendSays({ t: 'offer', id, notes: samplePackage().notes.length, parts: parts.length }, 600);
      parts.forEach((data, i) => friendSays({ t: 'part', id, i, data }, 700 + i * 60));
    } else if (m.t === 'offer') {
      inbox = { id: m.id, parts: [], expected: m.parts };
    } else if (m.t === 'part' && inbox && m.id === inbox.id) {
      inbox.parts[m.i] = m.data;
      if (inbox.parts.filter((p) => p !== undefined).length === inbox.expected) {
        // Pretend Josh looks through them and keeps the lot.
        const pkg = JSON.parse(inbox.parts.join('')) as SharePackage;
        friendSays({ t: 'reply', id: inbox.id, added: pkg.notes.length, skipped: 0 }, 1500);
        inbox = null;
      }
    }
  };

  return {
    kind: 'pretend',
    async prepare() {},
    async startAdvertise() {
      advertising = true;
      iAmSender = true;
      const s = session;
      // Josh notices your phone and asks to send you something.
      later(1500, () => {
        if (advertising && !connected && s === session) invited.emit(FRIEND);
      });
    },
    async stopAdvertise() {
      advertising = false;
    },
    async startDiscovery() {
      discovering = true;
      iAmSender = false;
      later(800, () => {
        if (discovering) found.emit(FRIEND);
      });
    },
    async stopDiscovery() {
      discovering = false;
    },
    async requestConnection(peerId) {
      if (peerId !== FRIEND.peerId) throw new Error('No such phone');
      const s = session;
      later(700, () => {
        if (!connected && s === session) connect();
      });
    },
    async acceptConnection(peerId) {
      if (peerId !== FRIEND.peerId) throw new Error('No such phone');
      const s = session;
      later(300, () => {
        if (!connected && s === session) connect();
      });
    },
    async rejectConnection() {
      session++;
    },
    async disconnect() {
      connected = false;
      inbox = null;
      session++;
    },
    async sendText(peerId, text) {
      if (!connected || peerId !== FRIEND.peerId) throw new Error('Not connected');
      if (text.length > MAX_TEXT) throw new Error(`Message too big (${text.length} > ${MAX_TEXT})`);
      later(80, () => friendHears(text));
    },
    onPeerFound: (cb) => found.on(cb),
    onPeerLost: (cb) => lost.on(cb),
    onInvitationReceived: (cb) => invited.on(cb),
    onConnected: (cb) => connectedEv.on(cb),
    onDisconnected: (cb) => disconnectedEv.on(cb),
    onTextReceived: (cb) => textEv.on(cb),
  };
}
