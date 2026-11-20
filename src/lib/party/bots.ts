/**
 * Pretend players, for trying a Jar Party on one phone (step 5 in
 * docs/ROADMAP.md). Each brings a few notes about themselves, you, the other
 * pretend players and someone who isn't here, and plays its turns by itself.
 * Some notes name another player in the text, which is what the automatic
 * word hiding is for.
 */
import type { Entry, QuoteLine } from '../types';
import type { Contribution, Player } from './types';

export const BOT_NAMES = ['Josh', 'Saz', 'Thabo'];

/** Someone each pretend player knows who isn't at the party. */
const ABSENT: Record<string, string> = { Josh: 'Uncle Peter', Saz: 'Gran', Thabo: 'Coach' };

let n = 0;
const id = () => `b${Date.now().toString(36)}${(n++).toString(36)}`;

function quote(context: string, lines: [string, string][], explicit = false): Entry {
  return {
    id: id(),
    type: 'quote',
    ownerId: null,
    lines: lines.map(([who, text]): QuoteLine => ({ id: id(), personId: who, text, kind: 'direct' })),
    context,
    punchlineId: null,
    related: [],
    saidAt: null,
    hasTime: false,
    explicit,
    starred: false,
    createdAt: Date.now(),
    source: 'manual',
  };
}

function fact(about: string, text: string): Entry {
  return { ...quote('', [[about, text]]), type: 'fact', ownerId: about, lines: [{ id: id(), personId: null, text, kind: 'direct' }] };
}

function joke(teller: string, setup: string, punchline: string): Entry {
  const punch: QuoteLine = { id: id(), personId: null, character: '', text: punchline, kind: 'direct' };
  return {
    ...quote('', []),
    type: 'joke',
    ownerId: teller,
    lines: [{ id: id(), personId: null, character: '', text: setup, kind: 'direct' }, punch],
    punchlineId: punch.id,
  };
}

/**
 * A pretend player's notes. Person ids inside are "me" (the bot), "host" (you),
 * "other" (another player) and "absent" (someone not here), mapped in the
 * returned contribution.
 */
export function botContribution(bot: Player, players: Player[]): Contribution {
  const host = players.find((p) => p.isHost) ?? players[0];
  const other = players.find((p) => p.id !== bot.id && p.id !== host.id) ?? host;
  const absent = ABSENT[bot.name] ?? 'Gran';
  const otherName = other.name;

  const byBot: Record<string, Entry[]> = {
    Josh: [
      quote('At the braai', [['me', 'I only came for the snacks.']]),
      quote('Leaving any party, ever', [['host', 'Five more minutes, then we really leave.']]),
      fact('absent', 'Has never once lost at Monopoly. Nobody knows how.'),
      joke('me', 'Why do jars never win at hide and seek?', 'Everyone can see right through them.'),
      quote('Pizza night', [
        ['other', 'Who put pineapple on this?'],
        ['me', 'Not me. Probably.'],
      ]),
    ],
    Saz: [
      quote('Road trip, hour three', [['me', "I'm not lost, I'm exploring."]]),
      quote('Every family lunch', [['absent', 'In my day we walked to school. Uphill. Both ways.']]),
      fact('host', "Can't fall asleep without socks on."),
      quote('Watching the game', [['me', `${otherName}, you're such a know-it-all when it comes to rugby.`]]),
    ],
    Thabo: [
      quote('Stage 6', [['me', 'Load shedding is just a free candlelit dinner.']]),
      quote('Training', [['absent', 'Run it again. Properly this time.']]),
      quote('Sunday night', [['host', "I'll start the diet on Monday."]]),
      quote('Group chat', [
        ['me', `Has anyone seen ${otherName}'s charger?`],
        ['other', 'Which one? I have four.'],
      ]),
    ],
  };

  return {
    notes: byBot[bot.name] ?? byBot.Josh,
    mapping: {
      me: { kind: 'player', id: bot.id },
      host: { kind: 'player', id: host.id },
      other: { kind: 'player', id: other.id },
      absent: { kind: 'newNotHere', name: absent },
    },
    names: { me: bot.name, host: host.name, other: otherName, absent },
  };
}
