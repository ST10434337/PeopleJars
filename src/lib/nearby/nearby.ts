/**
 * The real connection: Google Nearby Connections through expo-nearby-connections
 * (Bluetooth and Wi-Fi, no internet, no shared Wi-Fi needed). Android only.
 *
 * Notes on how the library behaves (read from its source, v1.1.1):
 * - The phone that connects accepts automatically; the visible phone gets
 *   onInvitationReceived and must accept. If it says no, or the connection fails,
 *   the connecting phone hears nothing, so callers need their own timeout.
 * - Every People Jars phone uses the same service id (the app's package name).
 * - Messages are byte payloads (Nearby caps these at 32 KB); see MAX_TEXT.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Permission, PermissionsAndroid, Platform } from 'react-native';

import { NearbyError, Transport } from './transport';

type Lib = typeof import('expo-nearby-connections');

/**
 * The native library, or null where it can't run: the web, iPhones (not set up
 * yet: iPhones can't talk to Android phones anyway), and Expo Go, which has no
 * native code for it. Its import creates the native object straight away, so it
 * is only loaded here, behind these checks.
 */
function loadLibrary(): Lib | null {
  if (Platform.OS !== 'android') return null;
  // Expo Go. (A development build made with expo-dev-client reports the same; this app doesn't use one.)
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-nearby-connections') as Lib;
  } catch {
    return null;
  }
}

/** Runtime permissions Nearby needs on this Android version (Google's list). */
function neededPermissions(): Permission[] {
  const api = typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version);
  const P = PermissionsAndroid.PERMISSIONS;
  const list: Permission[] = [];
  if (api >= 31) list.push(P.BLUETOOTH_SCAN, P.BLUETOOTH_ADVERTISE, P.BLUETOOTH_CONNECT);
  if (api >= 33) list.push(P.NEARBY_WIFI_DEVICES);
  if (api <= 32) list.push(P.ACCESS_FINE_LOCATION, P.ACCESS_COARSE_LOCATION);
  return list;
}

async function askPermissions(): Promise<void> {
  const wanted = neededPermissions();
  if (!wanted.length) return;
  const answers = await PermissionsAndroid.requestMultiple(wanted);
  const results = wanted.map((p) => answers[p]);
  if (results.every((r) => r === PermissionsAndroid.RESULTS.GRANTED)) return;
  if (results.some((r) => r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)) throw new NearbyError('permission-blocked');
  throw new NearbyError('permission-denied');
}

const detail = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function createNearbyTransport(): Transport | null {
  const lib = loadLibrary();
  if (!lib) return null;
  const strategy = lib.Strategy.P2P_STAR;

  return {
    kind: 'nearby',
    async prepare() {
      let playServices = false;
      try {
        playServices = await lib.isPlayServicesAvailable();
      } catch {
        playServices = false;
      }
      if (!playServices) throw new NearbyError('no-play-services');
      await askPermissions();
    },
    // Nearby can still be advertising or looking from before (the app was reopened, or a screen
    // was left without tidying up), and then refuses to start again. So stop first, and treat
    // "already advertising" (8001) / "already discovering" (8002) as fine.
    async startAdvertise(name) {
      await lib.stopAdvertise().catch(() => {});
      try {
        await lib.startAdvertise(name, strategy);
      } catch (e) {
        if (/8001|ALREADY_ADVERTISING/i.test(detail(e))) return;
        throw new NearbyError('cannot-start', detail(e));
      }
    },
    stopAdvertise: () => lib.stopAdvertise(),
    async startDiscovery(name) {
      await lib.stopDiscovery().catch(() => {});
      try {
        await lib.startDiscovery(name, strategy);
      } catch (e) {
        if (/8002|ALREADY_DISCOVERING/i.test(detail(e))) return;
        throw new NearbyError('cannot-start', detail(e));
      }
    },
    stopDiscovery: () => lib.stopDiscovery(),
    requestConnection: (peerId) => lib.requestConnection(peerId),
    acceptConnection: (peerId) => lib.acceptConnection(peerId),
    rejectConnection: (peerId) => lib.rejectConnection(peerId),
    disconnect: (peerId) => lib.disconnect(peerId),
    sendText: (peerId, text) => lib.sendText(peerId, text),
    onPeerFound: (cb) => lib.onPeerFound(cb),
    onPeerLost: (cb) => lib.onPeerLost(cb),
    onInvitationReceived: (cb) => lib.onInvitationReceived(cb),
    onConnected: (cb) => lib.onConnected(cb),
    onDisconnected: (cb) => lib.onDisconnected(cb),
    onTextReceived: (cb) => lib.onTextReceived(cb),
  };
}
