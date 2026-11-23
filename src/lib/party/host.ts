/**
 * The host's side of a Jar Party: owns the game, the party database and the
 * pretend players. Every player (you, pretend players, and in step 6 friends'
 * phones) acts through act() / contribute() and sees view(playerId).
 *
 * Actions run one at a time, in order, so pretend players acting at the same
 * moment can't trip over each other.
 */
import { mapPeople } from '../model';
import { personColors } from '../theme';
import type { Entry } from '../types';
import { BOT_NAMES, botContribution } from './bots';
import { openPartyDb, PartyDb } from './db';
import type {
  Contribution,
  FinishAnswer,
  FinishRound,
  GuessOption,
  NotHere,
  PartyAction,
  PartySettings,
  PartyState,
  PartyView,
  Player,
  PoolNote,
} from './types';
import { DEFAULT_PARTY_SETTINGS, MAX_ANSWER, MAX_PLAYERS, MIN_PLAYERS } from './types';
import { answerOf, autoMasks, defaultAskLine, finishDefaultMasks, isAskable, maskFinish, maskQuestion } from './words';

/** What party.db keeps so a host can resume after the app closes. */
export interface Snapshot {
  v: 1;
  savedAt: number;
  state: PartyState;
  refs: [string, string[]][];
  picks: [string, string[]][];
  played: string[];
}

/**
 * Guesses: the guesser's phone counts down 3 seconds before locking. The host locks a
 * guess 4 seconds after its last change anyway, in case the lock never arrives.
 */
const GUESS_AUTO_LOCK_MS = 4_000;

/** How long a reader whose phone dropped out has to come back before their turn passes on. */
const READER_GRACE_MS = 30_000;

let counter = 0;
const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
const sixDigits = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');

/** Silly endings for pretend players in Finish the Quote. */
const BOT_ENDINGS = [
  'a llama',
  'the free Wi-Fi',
  'snacks, obviously',
  'my mother-in-law',
  'absolutely nothing',
  'a very small horse',
  'tomato sauce',
  'the group chat',
  'that one Tuesday',
  'Uncle Peter’s braai tongs',
];

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Everyone reads once per lap, in a fresh order each lap, never twice in a row. */
function readingOrder(playerIds: string[], laps: number): string[] {
  const order: string[] = [];
  for (let lap = 0; lap < laps; lap++) {
    let next = shuffle(playerIds);
    if (order.length && next.length > 1 && next[0] === order[order.length - 1]) next = [...next.slice(1), next[0]];
    order.push(...next);
  }
  return order;
}

export class PartyHost {
  private state: PartyState;
  private version = 0;
  private listeners = new Set<() => void>();
  private views = new Map<string, { version: number; view: PartyView }>();
  private queue: Promise<void> = Promise.resolve();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private destroyed = false;
  /** Session ids each contributor's notes mention (to drop unused not-here people at the start). */
  private refs = new Map<string, Set<string>>();
  /** Each player's last picks (their own note ids) and which of them were played, for Play again. */
  private picks = new Map<string, string[]>();
  private played = new Set<string>();

  private constructor(
    private db: PartyDb,
    name: string,
    host: { id: string; name: string },
    opts: { hostIsBot?: boolean; code?: string },
  ) {
    this.state = {
      name,
      code: opts.code ?? sixDigits(),
      hostId: host.id,
      settings: { ...DEFAULT_PARTY_SETTINGS },
      players: [
        {
          id: host.id,
          name: host.name,
          isHost: true,
          isBot: !!opts.hostIsBot,
          away: false,
          ready: false,
          notes: 0,
          score: 0,
          color: personColors[0],
        },
      ],
      notHere: [],
      phase: 'lobby',
      order: [],
      turn: 0,
      inTurn: 0,
      stage: 'draw',
      question: null,
      history: [],
      poolLeft: 0,
      poolTotal: 0,
    };
  }

  /** hostIsBot: the host is a pretend player too (the pretend party you can join). */
  static async create(
    name: string,
    host: { id: string; name: string },
    opts: { hostIsBot?: boolean; code?: string; dbName?: string } = {},
  ): Promise<PartyHost> {
    return new PartyHost(await openPartyDb(opts.dbName), name, host, opts);
  }

  /**
   * Picks up a game this phone was hosting when the app closed (saved in party.db on
   * every change). Everyone else counts as away until their phone rejoins. Null when
   * there's nothing to resume.
   */
  static async resume(): Promise<PartyHost | null> {
    const db = await openPartyDb(undefined, { keep: true });
    let snap: Snapshot | null = null;
    try {
      const raw = await db.loadState();
      snap = raw ? (JSON.parse(raw) as Snapshot) : null;
    } catch {
      snap = null;
    }
    const st = snap?.state;
    const hostPlayer = st?.players?.find((p) => p.id === st.hostId);
    if (!snap || !st || !hostPlayer || st.phase === 'ended') {
      await db.destroy();
      return null;
    }
    const h = new PartyHost(db, st.name, { id: hostPlayer.id, name: hostPlayer.name }, { code: st.code });
    h.state = { ...st, players: st.players.map((p) => (p.isHost || p.isBot ? p : { ...p, away: true })) };
    h.refs = new Map((snap.refs ?? []).map(([k, v]) => [k, new Set(v)]));
    h.picks = new Map(snap.picks ?? []);
    h.played = new Set(snap.played ?? []);
    h.changed(); // saves, refreshes screens and wakes pretend players up
    // Everyone else is away until their phone rejoins. If it's one of them reading, they get the
    // same grace as a dropped reader before their turn passes on.
    const reader = h.reader();
    if (h.state.phase === 'playing' && reader?.away && (h.state.stage === 'draw' || h.state.stage === 'preparing')) {
      h.passTurnLater(reader.id);
    }
    // Finish the Quote: a reader who isn't back can't judge, so everyone sees the real ending instead.
    if (h.state.phase === 'playing' && reader?.away && h.state.stage === 'judging') {
      h.revealNow();
      h.changed();
    }
    return h;
  }

  /** Everything needed to resume: the game, plus the bookkeeping for Play again and the people in the notes. */
  private snapshot(): string {
    const snap: Snapshot = {
      v: 1,
      savedAt: Date.now(),
      state: this.state,
      refs: [...this.refs].map(([k, v]) => [k, [...v]]),
      picks: [...this.picks],
      played: [...this.played],
    };
    return JSON.stringify(snap);
  }

  // ---------------------------------------------------------------- plumbing

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  get raw(): PartyState {
    return this.state;
  }

  /** Tell screens to look again (something outside the game changed, e.g. Nearby started). */
  touch() {
    this.version++;
    for (const fn of [...this.listeners]) fn();
  }

  private changed() {
    this.version++;
    this.db.saveState(this.snapshot()).catch(() => {});
    for (const fn of [...this.listeners]) fn();
    this.runBots();
  }

  /** Runs a step after the ones already waiting. Errors are reported, not thrown at the caller's later steps. */
  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(() => (this.destroyed ? Promise.reject(new Error('The party has ended')) : job()));
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async destroy() {
    this.destroyed = true;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    this.listeners.clear();
    await this.db.destroy();
  }

  // ---------------------------------------------------------------- lookups

  private player(id: string) {
    return this.state.players.find((p) => p.id === id);
  }

  private nameOf = (sessionId: string): string => {
    const p = this.player(sessionId);
    if (p) return p.name;
    const nh = this.state.notHere.find((x) => x.id === sessionId);
    if (!nh) return 'Someone';
    const twin = this.state.notHere.some((x) => x.id !== nh.id && x.name.toLowerCase() === nh.name.toLowerCase());
    return twin ? `${nh.name} (${this.player(nh.addedBy)?.name ?? '?'})` : nh.name;
  };

  private option(sessionId: string): GuessOption {
    const p = this.player(sessionId);
    if (p) return { id: p.id, name: p.name, color: p.color, isPlayer: true };
    const nh = this.state.notHere.find((x) => x.id === sessionId);
    return { id: sessionId, name: this.nameOf(sessionId), color: nh?.color ?? '#7A6F80', isPlayer: false };
  }

  private allNames(extra: Record<string, string>): string[] {
    return [...this.state.players.map((p) => p.name), ...this.state.notHere.map((x) => x.name), ...Object.values(extra)];
  }

  /** Finish the Quote or Who Said That? (games saved before 1.8 have no mode). */
  private get finishMode(): boolean {
    return this.state.settings.mode === 'finish';
  }

  /** Has this player answered (Finish the Quote) or guessed (Who Said That?) this note? */
  private hasAnswered(playerId: string): boolean {
    const q = this.state.question;
    if (!q) return false;
    return q.finish ? !!q.finish.answers[playerId] : !!q.guesses[playerId];
  }

  private reader(): Player | undefined {
    return this.player(this.state.order[this.state.turn]);
  }

  // ---------------------------------------------------------------- lobby

  addBot(): void {
    const s = this.state;
    if (s.phase !== 'lobby' || s.players.length >= MAX_PLAYERS) return;
    const taken = new Set(s.players.map((p) => p.name));
    const name = BOT_NAMES.find((b) => !taken.has(b)) ?? `Friend ${s.players.length}`;
    s.players = [
      ...s.players,
      {
        id: newId('bot-'),
        name,
        isHost: false,
        isBot: true,
        away: false,
        ready: false,
        notes: 0,
        score: 0,
        color: personColors[s.players.length % personColors.length],
      },
    ];
    this.changed();
  }

  removeBot(id: string): Promise<void> {
    return this.player(id)?.isBot ? this.removePlayer(id) : Promise.resolve();
  }

  /** Takes a player and their notes out (lobby only; in a game, see setAway). */
  removePlayer(id: string): Promise<void> {
    return this.enqueue(async () => {
      const p = this.player(id);
      if (!p || p.isHost || this.state.phase !== 'lobby') return;
      await this.db.removeContributor(id);
      this.refs.delete(id);
      this.state.players = this.state.players.filter((x) => x.id !== id);
      this.state.notHere = this.state.notHere.filter((x) => x.addedBy !== id);
      this.changed();
    });
  }

  hasPlayer(id: string): boolean {
    return !!this.player(id);
  }

  /**
   * A friend's phone joining. New players can only join in the lobby; someone
   * already in the game (same phone id) can always come back. Names are made
   * unique ("Sam 2").
   */
  addRemote(id: string, name: string): 'ok' | 'started' | 'full' {
    const s = this.state;
    const known = this.player(id);
    if (known) {
      if (known.away) this.setAwayNow(id, false);
      return 'ok';
    }
    // New players can join until the game is over. Mid-game they guess from the next note
    // and get one reading turn, at the end.
    if (s.phase === 'ended') return 'started';
    if (s.players.length >= MAX_PLAYERS) return 'full';
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 40) || 'Friend';
    const taken = new Set(s.players.map((p) => p.name.toLowerCase()));
    let unique = clean;
    for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${clean} ${n}`;
    s.players = [
      ...s.players,
      {
        id,
        name: unique,
        isHost: false,
        isBot: false,
        away: false,
        ready: s.phase === 'playing',
        notes: 0,
        score: 0,
        color: personColors[s.players.length % personColors.length],
      },
    ];
    if (s.phase === 'playing') s.order = [...s.order, id];
    this.changed();
    return 'ok';
  }

  /** A friend's phone dropped out (or came back). */
  setAway(id: string, away: boolean): Promise<void> {
    return this.enqueue(async () => {
      if (this.state.phase === 'lobby' && away) {
        // In the lobby, leaving just means leaving: their notes go with them.
        const p = this.player(id);
        if (!p || p.isHost) return;
        await this.db.removeContributor(id);
        this.refs.delete(id);
        this.state.players = this.state.players.filter((x) => x.id !== id);
        this.state.notHere = this.state.notHere.filter((x) => x.addedBy !== id);
        this.changed();
        return;
      }
      this.setAwayNow(id, away);
    });
  }

  private setAwayNow(id: string, away: boolean) {
    const s = this.state;
    if (!this.player(id)) return;
    s.players = s.players.map((p) => (p.id === id ? { ...p, away } : p));
    if (away && s.phase === 'playing') {
      const reader = this.reader();
      const q = s.question;
      if (reader?.id === id && (s.stage === 'draw' || s.stage === 'preparing')) {
        this.passTurnLater(id);
      } else if (reader?.id === id && (s.stage === 'guessing' || s.stage === 'judging')) {
        this.revealNow(); // everyone sees the answer (no picks in Finish the Quote); the host carries on from there
      } else if (q && s.stage === 'guessing' && this.allGuessed()) {
        this.afterAnswers();
      }
    }
    this.changed();
  }

  /**
   * The reader's phone dropped out while choosing a note: give them a little while
   * to come back (a blip, or everyone rejoining after the host resumed), then pass
   * their turn to the next reader. A note they were preparing goes back in the pool.
   */
  private passTurnLater(id: string) {
    const turn = this.state.turn;
    this.later(`pass:${id}:${turn}`, READER_GRACE_MS, () => {
      this.enqueue(async () => {
        const s = this.state;
        const reader = this.reader();
        if (s.phase !== 'playing' || s.turn !== turn || reader?.id !== id || !reader.away) return;
        if (s.stage !== 'draw' && s.stage !== 'preparing') return;
        s.question = null;
        s.stage = 'draw';
        s.turn++;
        s.inTurn = 0;
        if (s.turn >= s.order.length || s.poolLeft <= 0) s.phase = 'ended';
        this.changed();
      }).catch(() => {});
    });
  }

  /** Everyone who should guess or answer (not the reader, not away) has, and it's locked. */
  private allGuessed(): boolean {
    const q = this.state.question;
    const reader = this.reader();
    if (!q) return false;
    return this.state.players
      .filter((p) => p.id !== reader?.id && !p.away)
      .every((p) => this.hasAnswered(p.id) && q.locked?.[p.id]);
  }

  /** Everyone's in: reveal (Who Said That?) or start judging (Finish the Quote). */
  private afterAnswers() {
    if (this.state.question?.finish) this.toJudging();
    else this.revealNow();
  }

  /** Finish the Quote: the reader picks from the answers, shown without names in a random order. */
  private toJudging() {
    const s = this.state;
    const fin = s.question?.finish;
    if (!fin) return;
    fin.order = shuffle(Object.keys(fin.answers));
    if (!fin.order.length) {
      this.revealNow(); // nobody answered: straight to the real ending
      return;
    }
    s.stage = 'judging';
  }

  /**
   * A guess counts from the first tap but stays changeable for a moment. The guesser's
   * phone locks it after its 3-second countdown; this locks it anyway shortly after the
   * last change, in case that message never comes (the phone dropped out).
   */
  private autoLockLater(poolId: string, playerId: string, changedAt: number) {
    this.later(`autolock:${poolId}:${playerId}:${changedAt}`, GUESS_AUTO_LOCK_MS, () => {
      this.enqueue(async () => {
        const q = this.state.question;
        if (!q || q.poolId !== poolId || this.state.stage !== 'guessing') return;
        if (q.changedAt?.[playerId] !== changedAt || !this.hasAnswered(playerId) || q.locked?.[playerId]) return;
        q.locked = { ...q.locked, [playerId]: true };
        if (this.allGuessed()) this.afterAnswers();
        this.changed();
      }).catch(() => {});
    });
  }

  /** This player's previous picks that haven't been played, for pre-ticking (Play again). */
  lastPicks(playerId: string): string[] {
    return (this.picks.get(playerId) ?? []).filter((sourceId) => !this.played.has(`${playerId}|${sourceId}`));
  }

  /**
   * Puts a player's notes in the pool (replacing any they added before) and
   * marks them ready. Notes nobody could be the answer to are left out.
   */
  contribute(playerId: string, c: Contribution): Promise<{ added: number; skipped: number }> {
    return this.enqueue(async () => {
      const s = this.state;
      const me = this.player(playerId);
      const inGame = s.phase === 'playing';
      if (!me || (s.phase !== 'lobby' && !inGame)) throw new Error('The game is over, so notes can’t be added.');

      // In the lobby, adding notes replaces what you added before. Mid-game it only adds:
      // notes already in the pool (or already played) stay as they are.
      if (!inGame) await this.db.removeContributor(playerId);

      // Their people → session ids. New not-here people are reused if this player added that name before.
      const target: Record<string, string> = {};
      for (const [localId, t] of Object.entries(c.mapping)) {
        if (t.kind === 'player') {
          if (this.player(t.id)) target[localId] = t.id;
        } else if (t.kind === 'notHere') {
          if (s.notHere.some((x) => x.id === t.id)) target[localId] = t.id;
        } else {
          const name = t.name.trim().replace(/\s+/g, ' ').slice(0, 60) || 'Someone';
          let nh = s.notHere.find((x) => x.addedBy === playerId && x.name.toLowerCase() === name.toLowerCase());
          if (!nh) {
            nh = {
              id: newId('nh:'),
              name,
              addedBy: playerId,
              color: personColors[(s.players.length + s.notHere.length + 3) % personColors.length],
            } satisfies NotHere;
            s.notHere = [...s.notHere, nh];
          }
          target[localId] = nh.id;
        }
      }

      const rows: PoolNote[] = [];
      const used = new Set<string>();
      let skipped = 0;
      for (const raw of c.notes) {
        const note: Entry = mapPeople(raw, (localId) => target[localId] ?? null);
        if (!isAskable(note) || (note.explicit && !s.settings.allowExplicit) || (inGame && this.played.has(`${playerId}|${raw.id}`))) {
          skipped++;
          continue;
        }
        const localNames: Record<string, string> = {};
        for (const [localId, sessionId] of Object.entries(target)) {
          const mentioned =
            note.ownerId === sessionId || note.lines.some((l) => l.personId === sessionId) || note.related.some((r) => r.id === sessionId);
          if (mentioned && c.names[localId]) {
            localNames[sessionId] = c.names[localId];
            used.add(sessionId);
          }
        }
        rows.push({ id: `${playerId}|${raw.id}`, contributor: playerId, sourceId: raw.id, note: { ...note, starred: false }, localNames });
      }
      await this.db.addNotes(rows, { keepExisting: inGame });
      if (inGame) {
        this.refs.set(playerId, new Set([...(this.refs.get(playerId) ?? []), ...used]));
        this.picks.set(playerId, [...new Set([...(this.picks.get(playerId) ?? []), ...c.notes.map((n) => n.id)])]);
        const counts = await this.db.counts();
        s.poolLeft = counts.left;
        s.poolTotal = counts.total;
        s.players = s.players.map((p) => (p.id === playerId ? { ...p, notes: counts.byPlayer[playerId] ?? 0, ready: true } : p));
      } else {
        this.refs.set(playerId, used);
        this.picks.set(
          playerId,
          c.notes.map((n) => n.id),
        );
        s.players = s.players.map((p) => (p.id === playerId ? { ...p, notes: rows.length, ready: true } : p));
      }
      this.changed();
      return { added: rows.length, skipped };
    });
  }

  // ---------------------------------------------------------------- actions

  act(playerId: string, a: PartyAction): Promise<void> {
    return this.enqueue(() => this.apply(playerId, a));
  }

  private async apply(playerId: string, a: PartyAction): Promise<void> {
    const s = this.state;
    const me = this.player(playerId);
    if (!me) return;
    const isHost = playerId === s.hostId;
    const isReader = s.phase === 'playing' && this.reader()?.id === playerId;
    // When the reader's phone has dropped out, the host carries on for them (reveal, next).
    const canRead = isReader || (isHost && s.phase === 'playing' && !!this.reader()?.away);

    switch (a.t) {
      case 'settings': {
        if (!isHost || s.phase !== 'lobby') return;
        const next: PartySettings = { ...s.settings, ...a.settings };
        s.settings = {
          mode: next.mode === 'finish' ? 'finish' : 'who',
          perRound: clamp(next.perRound, 1, 5),
          laps: clamp(next.laps, 1, 3),
          allowExplicit: !!next.allowExplicit,
        };
        break;
      }
      case 'ready': {
        if (s.phase !== 'lobby') return;
        s.players = s.players.map((p) => (p.id === playerId ? { ...p, ready: true } : p));
        break;
      }
      case 'unready': {
        if (s.phase !== 'lobby') return;
        await this.db.removeContributor(playerId);
        this.refs.delete(playerId);
        s.players = s.players.map((p) => (p.id === playerId ? { ...p, ready: false, notes: 0 } : p));
        break;
      }
      case 'start': {
        if (!isHost || s.phase !== 'lobby') return;
        if (s.players.length < MIN_PLAYERS || s.players.some((p) => !p.ready)) return;
        const counts = await this.db.counts();
        if (counts.total === 0) return;
        // Not-here people nobody's notes mention would only clutter the guesses.
        const mentioned = new Set([...this.refs.values()].flatMap((set) => [...set]));
        s.notHere = s.notHere.filter((x) => mentioned.has(x.id));
        s.order = readingOrder(
          s.players.map((p) => p.id),
          s.settings.laps,
        );
        s.turn = 0;
        s.inTurn = 0;
        s.stage = 'draw';
        s.question = null;
        s.history = [];
        s.players = s.players.map((p) => ({ ...p, score: 0 }));
        s.poolTotal = counts.total;
        s.poolLeft = counts.left;
        s.phase = 'playing';
        break;
      }
      case 'draw': {
        if (!isReader || s.stage !== 'draw') return;
        let pick: PoolNote | null = null;
        for (let tries = 0; tries < 50; tries++) {
          pick = await this.db.drawRandom();
          if (!pick || !pick.note.explicit || s.settings.allowExplicit) break;
          await this.db.markUsed(pick.id); // explicit, but the host has since switched explicit notes off
          s.poolLeft = Math.max(0, s.poolLeft - 1);
          pick = null;
        }
        if (!pick) {
          s.phase = 'ended';
          break;
        }
        const askLineId = defaultAskLine(pick.note);
        const answer = answerOf(pick.note, askLineId);
        if (!answer) {
          await this.db.markUsed(pick.id);
          s.poolLeft = Math.max(0, s.poolLeft - 1);
          break;
        }
        s.question = {
          poolId: pick.id,
          note: pick.note,
          contributor: pick.contributor,
          localNames: pick.localNames,
          askLineId,
          answer,
          // Finish the Quote starts with the end hidden; Who Said That? with names that would give it away.
          masks: this.finishMode ? finishDefaultMasks(pick.note) : autoMasks(pick.note, this.allNames(pick.localNames)),
          guesses: {},
        };
        s.stage = 'preparing';
        break;
      }
      case 'skip': {
        if (!isReader || s.stage !== 'preparing' || !s.question) return;
        await this.markPlayed(s.question);
        s.question = null;
        s.stage = 'draw';
        break;
      }
      case 'lockIn': {
        const q = s.question;
        if (!isReader || s.stage !== 'preparing' || !q) return;
        const ask = q.note.type === 'quote' ? q.note.lines.find((l) => l.id === a.askLineId && l.personId)?.id : null;
        const askLineId = ask ?? q.askLineId;
        const answer = answerOf(q.note, askLineId);
        if (!answer) return;
        const masks = Array.isArray(a.masks) ? a.masks.filter((k) => typeof k === 'string').slice(0, 2000) : q.masks;
        if (this.finishMode) {
          const showContext = a.showContext !== false;
          const { real } = maskFinish(q.note, masks, showContext, this.nameOf);
          if (!real.length) return; // nothing hidden, nothing to finish
          q.finish = { showContext, real, answers: {}, order: [], best: null, close: [] };
        }
        q.askLineId = askLineId;
        q.answer = answer;
        q.masks = masks;
        q.guesses = {};
        q.locked = {};
        q.changedAt = {};
        await this.markPlayed(q);
        s.stage = 'guessing';
        break;
      }
      case 'answer': {
        const q = s.question;
        const fin = q?.finish;
        if (!q || !fin || s.stage !== 'guessing' || isReader || q.locked?.[playerId]) return;
        if (!Array.isArray(a.texts)) return;
        const texts = fin.real.map((_r, i) => String(a.texts[i] ?? '').trim().slice(0, MAX_ANSWER));
        if (texts.some((t) => !t)) return; // every blank needs filling
        // Changeable until locked, exactly like a guess: the phone's countdown (or this host's auto-lock) ends it.
        const now = Date.now();
        fin.answers = { ...fin.answers, [playerId]: texts };
        q.changedAt = { ...q.changedAt, [playerId]: now };
        if (a.lock) q.locked = { ...q.locked, [playerId]: true };
        else this.autoLockLater(q.poolId, playerId, now);
        if (this.allGuessed()) this.afterAnswers();
        break;
      }
      case 'lockAnswer': {
        const q = s.question;
        if (!q?.finish || s.stage !== 'guessing' || !q.finish.answers[playerId] || q.locked?.[playerId]) return;
        q.locked = { ...q.locked, [playerId]: true };
        if (this.allGuessed()) this.afterAnswers();
        break;
      }
      case 'unanswer': {
        const q = s.question;
        if (!q?.finish || s.stage !== 'guessing' || !q.finish.answers[playerId] || q.locked?.[playerId]) return;
        const { [playerId]: _taken, ...rest } = q.finish.answers;
        q.finish.answers = rest;
        break;
      }
      case 'closeAnswers': {
        if (!canRead || s.stage !== 'guessing' || !s.question?.finish) return;
        this.toJudging();
        break;
      }
      case 'judge': {
        const fin = s.question?.finish;
        if (!canRead || s.stage !== 'judging' || !fin) return;
        const at = (i: unknown) => (typeof i === 'number' && Number.isInteger(i) ? fin.order[i] : undefined);
        const best = at(a.best) ?? null;
        const close = Array.isArray(a.close) ? [...new Set(a.close.map(at).filter((id): id is string => !!id && id !== best))] : [];
        fin.best = best;
        fin.close = close;
        this.revealNow();
        break;
      }
      case 'guess': {
        const q = s.question;
        if (!q || q.finish || s.stage !== 'guessing' || isReader || q.locked?.[playerId]) return;
        const valid = this.player(a.personId) || s.notHere.some((x) => x.id === a.personId);
        if (!valid) return;
        // Changeable until locked: the phone's 3-second countdown (or this host's auto-lock) ends it.
        const now = Date.now();
        q.guesses = { ...q.guesses, [playerId]: a.personId };
        q.changedAt = { ...q.changedAt, [playerId]: now };
        if (a.lock) q.locked = { ...q.locked, [playerId]: true };
        else this.autoLockLater(q.poolId, playerId, now);
        if (this.allGuessed()) this.revealNow();
        break;
      }
      case 'lockGuess': {
        const q = s.question;
        if (!q || q.finish || s.stage !== 'guessing' || !q.guesses[playerId] || q.locked?.[playerId]) return;
        q.locked = { ...q.locked, [playerId]: true };
        if (this.allGuessed()) this.revealNow();
        break;
      }
      case 'unguess': {
        const q = s.question;
        if (!q || s.stage !== 'guessing' || !q.guesses[playerId] || q.locked?.[playerId]) return;
        const { [playerId]: _taken, ...rest } = q.guesses;
        q.guesses = rest;
        break;
      }
      case 'reveal': {
        if (!canRead || s.stage !== 'guessing') return;
        this.afterAnswers(); // Finish the Quote goes to judging first
        break;
      }
      case 'next': {
        if (!canRead || s.stage !== 'revealed') return;
        s.inTurn++;
        if (s.inTurn >= s.settings.perRound) {
          s.turn++;
          s.inTurn = 0;
        }
        s.question = null;
        s.stage = 'draw';
        if (s.turn >= s.order.length || s.poolLeft <= 0) s.phase = 'ended';
        break;
      }
      case 'end': {
        if (!isHost || s.phase !== 'playing') return;
        s.phase = 'ended';
        break;
      }
      case 'playAgain': {
        if (!isHost || s.phase !== 'ended') return;
        await this.db.clearPool();
        this.refs.clear();
        // Anyone who left (or whose phone dropped out) isn't carried into the new lobby; they can join it again.
        s.players = s.players.filter((p) => !p.away).map((p) => ({ ...p, ready: false, notes: 0, score: 0 }));
        s.notHere = [];
        s.order = [];
        s.turn = 0;
        s.inTurn = 0;
        s.stage = 'draw';
        s.question = null;
        s.history = [];
        s.poolLeft = 0;
        s.poolTotal = 0;
        s.phase = 'lobby';
        break;
      }
    }
    this.changed();
  }

  private async markPlayed(q: NonNullable<PartyState['question']>) {
    await this.db.markUsed(q.poolId);
    this.state.poolLeft = Math.max(0, this.state.poolLeft - 1);
    const sourceId = q.poolId.slice(q.contributor.length + 1);
    this.played.add(`${q.contributor}|${sourceId}`);
  }

  private revealNow() {
    const s = this.state;
    const q = s.question;
    const reader = this.reader();
    if (!q || !reader) return;
    const fin = q.finish;
    if (fin) {
      // A point for the best answer, and one for each that was very close.
      const scored = new Set([...(fin.best ? [fin.best] : []), ...fin.close]);
      s.players = s.players.map((p) => (scored.has(p.id) ? { ...p, score: p.score + 1 } : p));
    } else {
      s.players = s.players.map((p) => (q.guesses[p.id] === q.answer ? { ...p, score: p.score + 1 } : p));
    }
    s.history = [
      ...s.history,
      {
        n: s.history.length + 1,
        readerId: reader.id,
        note: q.note,
        askLineId: q.askLineId,
        answer: q.answer,
        contributor: q.contributor,
        localNames: q.localNames,
        guesses: q.guesses,
        ...(fin ? { finish: { ...fin, question: maskFinish(q.note, q.masks, fin.showContext, this.nameOf).question } } : {}),
      },
    ];
    s.stage = 'revealed';
  }

  // ---------------------------------------------------------------- pretend players

  /** Something a pretend player will do shortly, once per key. */
  private later(key: string, ms: number, fn: () => void) {
    if (this.timers.has(key) || this.destroyed) return;
    this.timers.set(
      key,
      setTimeout(() => {
        this.timers.delete(key);
        if (!this.destroyed) fn();
      }, ms),
    );
  }

  private runBots() {
    const s = this.state;
    const bots = s.players.filter((p) => p.isBot);
    if (!bots.length) return;

    if (s.phase === 'lobby') {
      // A pretend host (the pretend party) starts once a real player has joined and everyone is ready.
      const host = this.player(s.hostId);
      const total = s.players.reduce((n, p) => n + p.notes, 0);
      const someoneReal = s.players.some((p) => !p.isBot);
      if (host?.isBot && someoneReal && s.players.length >= MIN_PLAYERS && s.players.every((p) => p.ready) && total > 0) {
        this.later(`start:${s.players.length}:${total}`, 2500, () => this.act(host.id, { t: 'start' }).catch(() => {}));
      }
      for (const bot of bots) {
        if (!bot.ready) {
          this.later(`add:${bot.id}`, 500 + Math.random() * 700, () => {
            const fresh = this.player(bot.id);
            if (fresh && !fresh.ready && this.state.phase === 'lobby') {
              this.contribute(bot.id, botContribution(fresh, this.state.players)).catch(() => {});
            }
          });
        }
      }
      return;
    }
    if (s.phase !== 'playing') return;

    const reader = this.reader();
    const step = `${s.turn}:${s.inTurn}:${s.history.length}`;
    if (reader?.isBot) {
      if (s.stage === 'draw') this.later(`draw:${step}:${s.poolLeft}`, 1300, () => this.act(reader.id, { t: 'draw' }).catch(() => {}));
      if (s.stage === 'preparing' && s.question) {
        const q = s.question;
        this.later(`lock:${q.poolId}`, 2000, () =>
          this.act(reader.id, { t: 'lockIn', askLineId: q.askLineId, masks: q.masks, showContext: true }).catch(() => {}),
        );
      }
      // Finish the Quote: a pretend reader picks a random best, and now and then one that was close.
      if (s.stage === 'judging' && s.question?.finish) {
        const n = s.question.finish.order.length;
        this.later(`judge:${s.question.poolId}`, 2500, () => {
          const best = Math.floor(Math.random() * n);
          const close = n > 1 && Math.random() < 0.5 ? [(best + 1) % n] : [];
          this.act(reader.id, { t: 'judge', best, close }).catch(() => {});
        });
      }
      // Long enough to read the reveal (and laugh) before a pretend reader moves on.
      if (s.stage === 'revealed') this.later(`next:${step}`, 7000, () => this.act(reader.id, { t: 'next' }).catch(() => {}));
    }

    if (s.stage === 'guessing' && s.question?.finish) {
      const q = s.question;
      const fin = s.question.finish;
      for (const bot of bots) {
        if (bot.id === reader?.id || fin.answers[bot.id]) continue;
        this.later(`answer:${q.poolId}:${bot.id}`, 2000 + Math.random() * 4000, () => {
          const texts = fin.real.map(() => BOT_ENDINGS[Math.floor(Math.random() * BOT_ENDINGS.length)]);
          this.act(bot.id, { t: 'answer', texts, lock: true }).catch(() => {});
        });
      }
    } else if (s.stage === 'guessing' && s.question) {
      const q = s.question;
      const options = [...s.players.map((p) => p.id), ...s.notHere.map((x) => x.id)];
      for (const bot of bots) {
        if (bot.id === reader?.id || q.guesses[bot.id]) continue;
        this.later(`guess:${q.poolId}:${bot.id}`, 1500 + Math.random() * 3500, () => {
          // About half the time a pretend player knows; otherwise a wild guess.
          const right = Math.random() < 0.45;
          const wrong = options.filter((o) => o !== q.answer);
          const pick = right || !wrong.length ? q.answer : wrong[Math.floor(Math.random() * wrong.length)];
          this.act(bot.id, { t: 'guess', personId: pick, lock: true }).catch(() => {});
        });
      }
    }
  }

  // ---------------------------------------------------------------- views

  view(playerId: string): PartyView {
    const cached = this.views.get(playerId);
    if (cached && cached.version === this.version) return cached.view;
    const view = this.buildView(playerId);
    this.views.set(playerId, { version: this.version, view });
    return view;
  }

  private buildView(me: string): PartyView {
    const s = this.state;
    const reader = s.phase === 'playing' ? this.reader() : undefined;
    const iAmReader = reader?.id === me;
    const q = s.question;
    const people: GuessOption[] = [
      ...s.players.map((p) => this.option(p.id)),
      ...s.notHere.map((x) => this.option(x.id)).sort((a, b) => a.name.localeCompare(b.name)),
    ];
    const mentioned = new Set([...this.refs.values()].flatMap((set) => [...set]));
    const guessers = reader ? s.players.filter((p) => p.id !== reader.id && !p.away) : [];
    const showQuestion = q && (s.stage === 'guessing' || s.stage === 'judging' || s.stage === 'revealed');
    const fin = q?.finish;
    const has = (id: string) => this.hasAnswered(id);
    const finishAnswers = (f: FinishRound): FinishAnswer[] =>
      // Best first, then the close ones, then the rest in judging order.
      [...f.order]
        .sort((a, b) => Number(b === f.best) - Number(a === f.best) || Number(f.close.includes(b)) - Number(f.close.includes(a)))
        .map((id) => ({
          name: this.player(id)?.name ?? 'Someone',
          color: this.player(id)?.color ?? personColors[0],
          texts: f.answers[id] ?? [],
          best: id === f.best,
          close: f.close.includes(id),
          mine: id === me,
        }));

    return {
      me,
      isHost: me === s.hostId,
      name: s.name,
      code: s.code,
      settings: s.settings,
      phase: s.phase,
      players: s.players,
      people,
      summary: {
        notes: s.players.reduce((n, p) => n + p.notes, 0),
        people: mentioned.size,
        ready: s.players.filter((p) => p.ready).length,
        players: s.players.length,
      },
      turn: reader
        ? {
            readerId: reader.id,
            readerName: reader.name,
            iAmReader,
            note: s.inTurn + 1,
            of: s.settings.perRound,
            turn: s.turn + 1,
            turns: s.order.length,
          }
        : null,
      stage: s.stage,
      draft:
        iAmReader && q && s.stage === 'preparing'
          ? {
              note: q.note,
              answer: this.option(q.answer),
              answerLocalName: q.localNames[q.answer] ?? null,
              contributorName: this.player(q.contributor)?.name ?? 'Someone',
              localNames: q.localNames,
              askLineId: q.askLineId,
              masks: q.masks,
            }
          : null,
      question: showQuestion
        ? fin
          ? maskFinish(q.note, q.masks, fin.showContext, this.nameOf).question
          : maskQuestion(q.note, q.askLineId, q.answer, q.masks, this.nameOf)
        : null,
      myGuess: q?.guesses[me] ? this.option(q.guesses[me]) : null,
      guessed: q ? guessers.filter((p) => has(p.id)).length : 0,
      myGuessLocked: !!q?.locked?.[me],
      choosing: q && s.stage === 'guessing' ? guessers.filter((p) => has(p.id) && !q.locked?.[p.id]).map((p) => p.name) : [],
      guessers: guessers.length,
      waitingFor: q && s.stage === 'guessing' ? guessers.filter((p) => !has(p.id)).map((p) => p.name) : [],
      myAnswer: fin?.answers[me] ?? null,
      judging:
        iAmReader && fin && s.stage === 'judging'
          ? { answers: fin.order.map((id, index) => ({ index, texts: fin.answers[id] ?? [] })), real: fin.real }
          : null,
      reveal:
        q && s.stage === 'revealed'
          ? {
              note: q.note,
              askLineId: q.askLineId,
              answer: this.option(q.answer),
              rightNames: s.players.filter((p) => q.guesses[p.id] === q.answer).map((p) => p.name),
              myGuess: q.guesses[me] ? this.option(q.guesses[me]) : null,
              contributorName: this.player(q.contributor)?.name ?? 'Someone',
              ...(fin ? { finish: { real: fin.real, answers: finishAnswers(fin) } } : {}),
            }
          : null,
      history: s.history.map((h) => ({
        n: h.n,
        readerName: this.player(h.readerId)?.name ?? 'Someone',
        note: h.note,
        askLineId: h.askLineId,
        answer: this.option(h.answer),
        myGuess: h.guesses[me] ? this.option(h.guesses[me]) : null,
        right: h.finish
          ? h.readerId === me
            ? null
            : h.finish.best === me || h.finish.close.includes(me)
          : h.readerId === me
            ? null
            : h.guesses[me] === h.answer,
        ...(h.finish
          ? {
              finish: {
                question: h.finish.question,
                real: h.finish.real,
                mine: h.finish.answers[me] ?? null,
                best: h.finish.best === me,
                close: h.finish.close.includes(me),
                bestName: h.finish.best ? (this.player(h.finish.best)?.name ?? 'Someone') : null,
              },
            }
          : {}),
      })),
      poolLeft: s.poolLeft,
      myPicks: this.lastPicks(me),
    };
  }

  /** Session ids → display names and colours, for drawing a full note. */
  personFor = (sessionId: string | null) => {
    if (!sessionId) return undefined;
    const o = this.option(sessionId);
    return { id: o.id, name: o.name, color: o.color, createdAt: 0 };
  };
}
