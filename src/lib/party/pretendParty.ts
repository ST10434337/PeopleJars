/**
 * The pretend party: Josh's party, hosted by pretend players inside this app
 * and joined through the in-memory air with the real join protocol. Lets you
 * test joining someone else's party on one phone (Expo Go, the web preview).
 * Development builds only, and only where real Nearby isn't available.
 */
import { Air } from '../nearby/air';
import type { Transport } from '../nearby/transport';
import { PRETEND_PARTY_DB } from './db';
import { PartyHost } from './host';
import { PartyHostLink } from './link';

export const PRETEND_CODE = '123456';
const HOST_PHONE = 'pretend-josh-phone';

let air: Air | null = null;
let pretend: { host: PartyHost; link: PartyHostLink } | null = null;
let starting: Promise<void> | null = null;

function ensureHost(): Promise<void> {
  if (pretend) return Promise.resolve();
  starting ??= (async () => {
    const host = await PartyHost.create(
      "Josh's party",
      { id: HOST_PHONE, name: 'Josh' },
      { hostIsBot: true, code: PRETEND_CODE, dbName: PRETEND_PARTY_DB },
    );
    host.addBot();
    host.addBot();
    const link = new PartyHostLink(host, air!.transport(HOST_PHONE));
    await link.start();
    pretend = { host, link };
  })().finally(() => {
    starting = null;
  });
  return starting;
}

/** Your phone's end of the air. Looking for parties wakes the pretend party up. */
export function pretendJoinTransport(): Transport {
  air ??= new Air();
  const mine = air.transport('this-phone');
  return {
    ...mine,
    startDiscovery: async (name) => {
      await ensureHost();
      await mine.startDiscovery(name);
    },
  };
}

/** Ends the pretend party (when you leave it), so the next one starts fresh. */
export async function stopPretendParty(): Promise<void> {
  const p = pretend;
  pretend = null;
  if (!p) return;
  await p.link.stop();
  await p.host.destroy();
}
