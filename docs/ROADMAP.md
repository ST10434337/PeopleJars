# People Jars: what's next

The master plan for the next version, kept in one file so any chat can pick it up.

**Status:** planning. Nothing here is built yet. Don't implement a section until it has been approved in chat.

How to use this file:

- **New idea?** Add it to [Ideas inbox](#ideas-inbox) at the bottom. It gets sorted into the plan before anything is built.
- **Building something?** Follow [Build order](#build-order) top to bottom, tick the box when a step is done, and update [Decisions](#decisions) if anything changes on the way.
- The rules in `AGENTS.md` still apply: check the Expo SDK 58 docs before touching any Expo API, and run lint and typecheck before calling anything done.

---

## Words we use

| Word | Means |
| --- | --- |
| Note | Anything in the jar: a quote, joke or fact. |
| Person / people | Someone a note is by or about. Always "person", never "speaker". |
| Me | The person in your People who is you. |
| Player | A phone in a party. |
| Host | The player who opened the party. Their phone keeps the game's state. |
| Reader | The player reading out notes this round. They can't guess during their round. (Called "game master" in early talks.) |
| Not here | A person in the party's notes who isn't playing, e.g. Uncle Peter. |
| Round | One reader reads a few notes. |
| Pool | Every note added to the party that hasn't been played or skipped yet. |

---

## Decisions

- **Offline only.** No accounts, no server, no internet. Phones talk to each other directly.
- **Connection:** Google Nearby Connections, which uses Bluetooth and Wi-Fi without needing a shared Wi-Fi network. No NFC.
- **Build order:** Me → tab bar → Share with a friend → Jar Party → polish.
- **Host and reader are separate roles.** The host is fixed; the reader changes every round.
- **Reader order is shuffled,** and everyone reads once before anyone reads twice. The reader can't score in their round, so this keeps it fair.
- **No bias toward who added a note.** Any note can come up for any reader, and whoever added it can still guess.
- **Players play under their Me name.** The host can't rename players. If the name is already taken in the lobby, the joiner picks another.
- **Guessing means picking a person from a list,** so scoring is automatic. No typed answers and no judging.
- **Scoring:** 1 point per correct guess.
- **Skip** takes the note out for the rest of the game.
- **Defaults:** 3 notes per round, everyone reads once. The host can change it to 1–5 notes per round and 1–3 times around.
- **Players:** 2 to 8. New players can join mid-game (guess from the next note, read once at the end). Changed from "no joining after the start" after testing.
- **Explicit notes:** off by default. The host can allow them, and you can only add them while unlocked.
- **Quotes with several people:** the reader taps the line to ask about (the first line by default).
- **Hidden words** show as a fixed-length blank (`_____`), so the word's length gives nothing away.
- **Party data** lives in its own SQLite file, which is deleted when the game ends (and on app start if one was left behind).
- **Shared notes:** nothing saves until the receiver has seen the preview and tapped Add.
- **Me** is marked with a "Me" tag, not a star. The star already means favourite.
- **The pairing code is the app's own.** `expo-nearby-connections` doesn't expose Nearby's authentication digits, so each phone sends a random number in its hello, and both phones show 4 digits made from the two.
- **Which connection runs where:** the installed Android app (an APK from `npm run apk`, or `npx expo run:android`) uses real Nearby. Expo Go and the web preview have no native code for it, so in development they get the pretend friend, Josh. Nothing else gets sharing.
- **Share and Party stay apart:** every People Jars phone uses the same Nearby service, so share screens advertise as `share:<name>` and only list phones named that way. The Party will use its own tag.
- **Permissions:** declared in `plugins/with-nearby-permissions.js`, mostly as Google's Nearby guide does: Bluetooth scanning and Nearby Wi-Fi are marked "never for location", and location only applies on Android 12L and older. They're asked for with React Native's own `PermissionsAndroid` the first time you share; no extra permissions library.
  - **One difference from the guide:** the Wi-Fi state and old Bluetooth permissions are declared on every version.
  - **Why:** Play services refused to advertise on a Galaxy A35 (Android API 37), logging "does not have required permission android.permission.ACCESS_WIFI_STATE". It still checks those permissions for apps built with Nearby 19.3.0.
  - **No cost to users:** they're normal permissions, so there's no prompt.
- **Connecting gives up after 30 seconds.** The library never tells the connecting phone that the other one said no.

---

## Build order

| | Step | Testable in Expo Go? |
| --- | --- | --- |
| [x] | 1. [Me](#1-me) | Yes |
| [x] | 2. [Tab bar and Profile](#2-tab-bar-and-profile) | Yes |
| [x] | 3. [Shared pieces](#3-shared-pieces) and [Share with a friend](#4-share-with-a-friend), on the pretend connection | Yes |
| [x] | 4. Development build and the real Nearby connection: Share works between two phones. **Tested on a phone and a tablet (Galaxy A35, Android API 37), 2026-11-20** ([how](#testing-sharing-on-two-phones)) | No, needs the installed app |
| [x] | 5. [Jar Party](#5-jar-party) on one phone with pretend players, to prove it's fun. **Built; a full game played in the web preview** | Yes |
| [x] | 6. Jar Party over Nearby on real phones. **Played on a phone and a tablet, 2026-11-20: games, leaving, rejoining, resuming, joining mid-game, guess locking, version check** ([how](#testing-a-party-on-real-devices)). Three or more phones at once not tried yet | No, needs the installed app |
| [ ] | 7. Polish: see [Later](#later) | Mixed |

---

## 1. Me

**What:** Settings → **This is me**. Pick one of your people, or type a name to create one ("My name is Luke"). You can change or clear it any time.

**Where it shows:**

- **Always:** your person page says **Me** at the top, whatever the setting below. (So will the Profile tab, once it exists.)
- **Setting: Show me as "Me"** (on by default). It's fun when the phone gets passed around: "Who's Me?" "Luke!"
  - **On:** where a note credits you, it says **Me**. That covers the jar pop-up, note cards and search results: Me said it, a joke told by Me, a fact about Me. Where people are listed (the People list, pickers and Stats), your name shows with a small **Me** tag.
  - **Off:** your name everywhere, with no Me tag. Only your person page still says Me.
- **The People list and the person pickers** pin you at the top either way.

**Also:**

- **Import:** when "use the sender" is on, WhatsApp's "You" becomes your Me person instead of a new person called "You".
- **Merging:** merging Me into another person moves Me to that person. Deleting Me clears the setting.
- **Backups** carry who Me is. Restoring sets Me only if it isn't set already.
- **Later uses:** the Party uses your Me name as your player name, and Share uses it to recognise notes about you.

**Data:** `Settings.meId: string | null`, `Settings.showMeAsMe: boolean`.

**Done when:** you can set Me in Settings; the jar pop-up says "Me" on your notes (or your name, with the setting off); your person page says Me; and the People list shows you pinned at the top.

---

## 2. Tab bar and Profile

**Jar · Log · Party · Explore · Profile**, with Party in the middle.

- **Explore** is Search and Stats in one tab, with a Search | Stats switch at the top. Each half keeps its state while you switch. Later, Stats can show the stats for whatever you searched.
- **Profile** holds:
  - **You:** your Me name. Tap it to open your profile; **Change** goes to This is me. If Me isn't set, a "Who are you?" row goes there instead.
  - **People**: the people list (now its own page with a back button), then a person's page.
  - **Share with a friend** and **Get from a friend**, greyed out as "Coming soon" until step 3.
  - **Settings**, moved here from the header cog. The lock button stays in the header.
  - Later: your own stats.
- **Party** shows a "coming soon" placeholder until step 5.

**Done when:** all five tabs work, nothing from the old tabs is lost, and the person and settings pages still open from everywhere they did before.

---

## 3. Shared pieces

Built once, used by both Share and Party. **Built in step 3**, with these files:

| Piece | Where |
| --- | --- |
| Phone ID, remembered friends | `Settings.phoneId`, `Settings.friends`, store actions `rememberFriend` / `forgetFriend`; Settings → Friends' phones |
| Connection layer | `src/lib/nearby/transport.ts` (the interface, mirrors `expo-nearby-connections`), `pretend.ts` (Josh), `index.ts` (`getTransport()`) |
| Share protocol | `src/lib/share.ts`: hello/offer/part/reply messages, packing and checking notes, the pairing code, `acceptPackage` |
| One phone-to-phone link | `src/lib/useShareLink.ts`: find or be found, connect, swap hellos and the code |
| Person matching | `src/components/PersonMatch.tsx` |
| Note picker | `src/components/NotePicker.tsx` |

The Pretend friend, "Josh", sends you five sample notes (his, yours, Uncle Peter's, one explicit) when you open Get from a friend, and accepts whatever you send him. He goes through the same message size limit as a real phone, which already caught one bug (parts measured before escaping).

- **Phone ID:** a random ID made once per install (`expo-crypto`, already installed). It lets phones recognise each other next time.
- **Remembered friends:** a local list of phone ID, the name they go by, and which of your people they are. It's saved whenever you match someone during a share or a party, so the next match is automatic. Settings → **Friends' phones** lists them and lets you forget one.
- **Connection layer:** one small interface (show yourself nearby, look for nearby phones, connect, confirm the code, send, receive, disconnect) with two versions:
  - **Nearby:** the real one.
  - **Pretend:** in-memory, so screens run in Expo Go and pretend players can join a party.
- **Person matching:** one component, "this person → that person", with suggestions filled in.
- **Note picker:** tick notes; filter by person and by type; "all from Sam"; "a random 40 of them". It reuses the import preview and the Search filters.

---

## 4. Share with a friend

Sends notes from your jar into a friend's jar, for keeps.

**Flow:**

1. **Receiver:** Profile → Get from a friend. Their phone is visible nearby, but only while this screen is open.
2. **Sender:** Profile → Share with a friend, or a person's page → **Send their notes**, which starts the picker filtered to that person. Pick notes → **Send nearby** → tap the friend's phone.
3. **Both phones** show the same short code. Both people confirm it.
4. **Sender checks the people.** Each person in the notes goes across as one of:
   - **the sender**: your Me.
   - **the receiver**: which of your people is this friend? This is automatic if they're a remembered friend.
   - **someone else**: goes with your name for them.
5. **Receiver sees a preview,** like the import one:
   - Duplicates come unticked.
   - "The receiver" becomes their Me. If they haven't set Me, they're asked to set it now.
   - "The sender" becomes the remembered friend if there is one; otherwise they pick or create the person.
   - Everyone else is suggested by name, or becomes a new person.
   - Explicit notes only show once the receiver unlocks, but they can still be accepted without being seen.
6. **Add.** Notes are saved with `source: 'shared'` and `sharedBy` (the sender's name). The note's page shows "From Josh".

**Rules:**

- **Nothing saves until Add,** and either side can cancel at any point.
- **To send notes back, swap roles.**
- **Picking explicit notes needs the sender to be unlocked,** the same as everywhere else.

**Data:** `Entry.source` gains `'shared'`; new optional field `Entry.sharedBy?: string`.

**Done when:** two phones can share 1 note and 500 notes, the people land on the right people, duplicates are skipped, and cancelling saves nothing.

**Status:** works end to end against the pretend friend (5 notes in, 508 notes out, duplicates skipped, people matched, Josh remembered) and between a real phone and tablet over Nearby (step 4).

**Not tried yet:**
- Explicit notes while locked.
- The "Who are you?" gate.
- **No thanks** on an invitation (the 30-second give-up).
- Losing the connection part way.

### Testing sharing on two phones

1. `npm run apk`, then install `PeopleJars.apk` on both phones (over the existing app, as usual).
2. Set **This is me** on both.
3. Phone A: Profile → **Get from a friend**. Allow **Nearby devices** when asked (older phones ask for Location instead).
4. Phone B: Profile → **Share with a friend**, tick a few notes, **Next**, allow Nearby devices, tap phone A.
5. Phone A: **Connect**. Check both show the same code. Phone B: answer "Is … in these notes?", then **Send**.
6. Phone A: check Who's who, then **Add**. Phone B should say "… added N notes".

Also worth trying:
- A big send (Tick all).
- **No thanks** on the invitation: phone B should give up after 30 seconds.
- Walking away mid-send.
- Bluetooth switched off: you should get a "Couldn't start Nearby" message, not a crash.

For live logs while testing, `npx expo run:android` with one phone plugged in builds a debug app that loads from this PC.

---

## 5. Jar Party

A temporary offline game: everyone adds notes, a reader reads them out, and everyone guesses who said it.

### Lobby

- **Host:** Party → **Host a party** → name it (default "Luke's party") → gets a 6-digit code to read out.
- **Players:** Party → **Join** → see nearby parties → tap one → enter the code. They play under their Me name and are asked for a name once if they haven't set Me.
- **The lobby shows** the players and whether each is ready, plus the settings, which only the host can change: notes per round, times around, and allow explicit notes.
- **2–8 players.**

### Adding notes

Each player taps **Add notes**, which opens the note picker.

**Left out by default:** people hidden from the jars, and explicit notes (unless the host allows them and you're unlocked).

**Matching people.** Every person in your picked notes is matched to someone in this game, either:

- a **player** (Saz), or
- **Not here**, with a name. You can pick a not-here person someone else already added, or add a new one.

Matches fill themselves in where possible, so you only fix what's wrong:

- Me → you.
- A remembered friend → their player.
- The same name → suggested.
- Anyone else → Not here, under your name for them.

Not-here people with the same name never merge on their own, because your Mom isn't Josh's Mom. Duplicates show as "Mom (Luke)".

**Example: one friend, three names.**

| Who | Has her saved as | In the game |
| --- | --- | --- |
| Saz herself | (her own Me) | joins as **Saz** |
| Luke | Sarah | his "Sarah" → **Saz** |
| Josh | Bestie | his "Bestie" → **Saz** |

Everyone guesses **Saz**. On the reader's screen, the answer also shows the contributor's name for her: "Saz (Luke: Sarah)".

**Ready up** sends your notes to the host. Un-ready to change them.

**Lobby summary:** "142 notes · 9 people · 4 of 5 ready". The host taps Start once everyone is ready. The app warns if the pool is smaller than the game needs.

### A round

The reader is the next one in the shuffled order.

**Reader's screen:**

1. **Draw:** a random note from the pool, with the answer ("Saz (Luke: Sarah)") and who added it.
2. **Use it** or **Skip**. Skipped notes are out for the rest of the game.
3. **Quote with several people:** tap the line to ask about.
4. **Hide words:** tap a word to hide it, tap again to show it.
   - This works on the note's text, its context and the notes on each line.
   - The names of everyone in the game start hidden. That catches "Sam, you're such a know-it-all".
   - Punctuation stays visible: "Sam," becomes "_____,".
   - A live preview shows exactly what players will see, and **Clear** shows every word again.
5. **Lock it in.** Players' phones show the masked note while the reader reads it out.

**The question depends on the note type:**

- Quote: "Who said this?"
- Joke: "Who told this joke?" The punchline stays hidden until tapped, like in the jar.
- Fact: "Who is this about?"

**Never shown in the question:** the date, related people, who added the note, or the person on the line being asked about. All of these show at the reveal.

**Players** pick a person from the list: players first, then not-here people, with a search box. They can pick themselves. A guess counts straight away but stays changeable for 3 seconds (see "Locking in a guess" below).

**Reveal** happens when everyone has locked in a guess or the reader taps **Reveal**. It shows the full note, the answer, the date, and who got it right. Then the next note comes up.

### Players' screens

- **The current note** and the guess list.
- **The scoreboard.**
- **History:** for each note, who read it, the revealed note, the answer, and your own guess ✓/✗. Other players' guesses aren't shown.

### End

- **Final leaderboard.** Ties share a place.
- **Then the party data is deleted on every phone.**
- **Play again** goes back to the lobby with the same players. Your earlier picks come pre-ticked, minus notes already played. The picks were only ever on your own phone.

### When things go wrong (first version)

- **A player drops out:** they can rejoin, recognised by their phone ID, and keep their score. If it was their turn to read, the turn passes to the next reader. Their notes stay in the pool.
- **A player taps Leave:** their notes leave the pool with them.
- **The host drops out or leaves:** the game ends for everyone and all party data is deleted. Resuming comes later.
- **The app is killed mid-game:** leftover party data is deleted next time it opens.
- **The screen stays awake during a party,** because a phone that locks may drop the connection.

### What lives where

- **Host's party database:** players, the people in the game, the pool (and which notes are used or skipped), rounds, guesses and scores.
- **Everyone else:** only the notes already revealed (for history) and their own guesses.

**Done when:**

- **Step 5:** a full game runs on one phone against pretend players, from lobby to final leaderboard.
  - **Status:** done. Played through in the web preview with two pretend players (lobby, adding and matching notes, 9 notes over 3 turns, drawing, skipping, choosing the line, hiding words, guessing right and wrong, reveals, a tied leaderboard, Play again, ending the party). Not yet played on a phone.
- **Step 6:** three or more real phones finish a game with internet switched off.
  - **Status:** done (version 1.5.0). Played on a phone and a tablet (Galaxy A35, Android API 37): whole games, Play again, leaving, dropping out and rejoining, the host resuming after the app closed, joining mid-game, adding notes mid-game, guess locking, and an older app being refused. Not yet tried with three or more phones at once.
  - **Tested in the web preview through the pretend party** (a pretend host and two pretend players on this phone, joined over the in-memory air with the real join protocol and message limits):
    - A wrong code refused; joining with the right one.
    - Adding 50 notes, sent in parts.
    - "Play without adding notes".
    - The pretend host starting the game.
    - Guessing as a remote player, and a whole reading turn as a remote reader.
    - All 12 notes, final scores and history, then Leave.
    - Hosting still works.

**How step 5 is built:**

| Piece | Where |
| --- | --- |
| Game data and actions | `src/lib/party/types.ts` |
| Word hiding, the masked question, answers | `src/lib/party/words.ts` |
| The host: rules, turns, scoring, pretend players | `src/lib/party/host.ts` |
| Party database (SQLite file `party.db`; memory on the web) | `src/lib/party/db.ts`, `db.web.ts` |
| Pretend players and their notes | `src/lib/party/bots.ts` |
| The one party this phone is in, and hooks for screens | `src/lib/party/session.ts` |
| Screens | `src/app/(tabs)/party.tsx`, `src/app/party/lobby.tsx`, `add.tsx`, `play.tsx` |
| Pieces | `src/components/party/PartyKit.tsx` (question card, guess list, leaderboard, choice sheet, connection banner), `WordPicker.tsx` |
| **Step 6:** messages, splitting big ones | `src/lib/party/protocol.ts` |
| **Step 6:** the host phone's side (lobby visible, code check, per-player views) | `src/lib/party/link.ts` |
| **Step 6:** a player's phone (find, join, rejoin) | `src/lib/party/client.ts` |
| **Step 6:** host or player, one interface for screens | `src/lib/party/session.ts` |
| **Step 6:** the pretend party to join, and the in-memory air | `src/lib/party/pretendParty.ts`, `src/lib/nearby/air.ts` |
| **Step 6:** Join screen | `src/app/party/join.tsx` |

**Decisions made in step 6:**

- **The host owns the game.** The host phone runs the game and every other phone is a screen. Players send what they do (`join`, `act`, `contribute`, `leave`), and the host sends each player only their own view: guessers get the blanked question, and only the reader gets the whole note. History is sent as additions, not every time. Any message over 7,000 characters is split into parts.
- **Joining:** the lobby shows up nearby as `party:<name>` (Share uses `share:`, so the two never mix). The host accepts any party connection, but only lets a phone in with the right code and app version. Players join with their Me name; a name already taken gets a number ("Sam 2"), instead of asking for another name as first planned.
- **Dropping out:**
  - **In the lobby,** leaving takes your notes with you.
  - **In a game,** a dropped phone is marked "away": it keeps its score, and guesses don't wait for it.
  - **If the reader drops out** while choosing, they get 30 seconds to come back. After that their turn passes on, and the note goes back in the pool. If they drop out mid-question, it reveals, and the host gets "Carry on for …".
  - **Rejoining** from the same phone puts the player straight back in, and players see "Lost the connection" with a Rejoin button.
  - **Heartbeat:** the host pings every 4 seconds, and a phone silent for 15 seconds counts as dropped on both sides. Without this, Android can take much longer to notice.
  - **Connection dots** at the top of the game screen show who's connected (green) or away (grey), with no pop-ups.

**Added after the first two-device test (2026-11-20):**

- **Play again** drops anyone who's away (left or dropped). Before, they blocked Start as "Adding notes…" forever.
- **Start says who it's waiting for:** "Waiting for Tab to add notes (or tap Play without adding notes)".
- **Joining mid-game:** a new player starts on 0 points, guesses from the next note, and gets one reading turn at the end of the order. Anyone can **Add more notes** mid-game: those only add to the pool, without replacing notes that are already in it or have been played.
- **Nearby restarts cleanly:** it stops any advertising or discovery left from before starting again, and "already advertising / discovering" counts as fine. Likely cause of "Couldn't start Nearby" after reopening the app (not confirmed from a log).
- **Getting back in after the app closes,** within **30 minutes** (`RESUME_WINDOW_MS` in `session.ts`):
  - **Host:** the game is saved to `party.db` on every change (state, plus the bookkeeping for Play again and the people in the notes). At app start the Party tab offers **Resume "…"** or **Discard**. Resuming reloads it and makes the party visible again, and every other phone counts as away until it rejoins. Older than 30 minutes, finished, or discarded: deleted, quotes included.
  - **Player:** the phone remembers only the party's name and code (AsyncStorage, `pj:lastParty`). The Party tab offers **Rejoin "…"**, which finds the party and joins with the saved code; the host recognises the phone and keeps its score. Leaving on purpose forgets it.
- **Data kept:** quotes and notes stay only while there's a game to come back to. Done, Leave or End deletes them at once; otherwise they're gone after 30 minutes.
- **The host ending the party** sends everyone "The host ended the party".
- **The screen stays awake for the whole party** (`expo-keep-awake`), switched on when you host or join and off when the party ends. It isn't done per screen: on the web, per-screen keep-awake threw when the lobby changed to the game.
- **Share is unavailable during a party.** Both use the same Nearby radio, and Share hanging up would cut the party off, so the share screens don't touch Nearby while a party is on.
- **The pretend party** ("Josh's party", code 123456) is in development builds without Nearby (Expo Go, the web preview). Its pretend host waits for a real player before starting. It has its own database file, `pretend-party.db`.

**Locking in a guess (added 2026-11-20):** it's a tally game, so everyone answers and speed doesn't score.

- **Tapping a person sends the guess straight away,** then a 3-second countdown ("Locking in Josh… 3") runs with **Lock in now** and **Cancel**. Tapping someone else switches the guess and restarts the count. When it reaches 0 the guess is locked.
- **An impatient reader can't lose a guess:** **Reveal** counts every guess the host has, locked or still counting down.
- **The host backs this up:** a guess it hasn't heard locked is locked anyway 4 seconds after the last change, in case the lock message is lost (`GUESS_AUTO_LOCK_MS` in `host.ts`; the 3 seconds is `COUNTDOWN_MS` in `play.tsx`).
- **No time limit on changing.** The first version also refused changes 10 seconds after the first pick. Cancel didn't reset that clock, so after Cancel and a think, every new tap was silently refused: Lock in now looked like Cancel, and the right person couldn't be picked. Removed; Cancel already lets anyone wait as long as they like, and the reader's **Reveal** is the limit.
- **If the host never confirms a lock** (4 seconds, `CONFIRM_MS` in `play.tsx`), the guesser sees "That guess didn't reach the host. Tap a person to try again." instead of a guess the host doesn't have.
- **Revealing by itself** waits until every guesser who's here has locked in.
- **The reader's screen** says who is still choosing.
- **Pretend players** lock in at once.
- **Tested in the web preview:**
  - **On screen (Josh's party):** the countdown; switching people mid-count; the lock at 0; Lock in now ("You guessed Saz. Waiting for the others…"); tap, Cancel, wait 12 seconds, tap someone else (counted); a guess dropped on the way ("didn't reach the host", then tapping again counted).
  - **On the host itself:** reveal waits for a lock, the 4-second lock, Reveal counting a guess still counting down, Cancel, Lock in now.

**Party version (added 2026-11-20):** an older app on the tablet joined a newer phone's party and then broke, because `PARTY_VERSION` was never raised when the messages changed.

- **Now version 2** (heartbeat pings, and guesses that lock). A host only lets in phones on the same version, so a mismatch is refused at once.
- **The refusal says which phone to update.** The host sends its version with it: "This phone's People Jars is older than the host's. Install the latest version on this phone" or "The host's People Jars is older than this one…". Version-1 apps show their old "different version" message.
- **"Couldn't reach that party"** now also says to check both phones have the latest version.
- **Tested in the web preview:** joining Josh's party while pretending to be an older app, with the host claiming a newer and an older version.

### Testing a party on real devices

1. `npm run apk`, then install `PeopleJars.apk` on every device. Set **This is me** on each.
2. **Host (phone A):** Party → **Host a party**. Allow Nearby devices. The lobby shows a 6-digit code. Add notes (or "Play without adding notes"); add pretend players too if you like.
3. **Player (phone B, C…):** Party → **Join a party**. Allow Nearby devices, tap the host's party, type the code. Add notes or play without.
4. **Host:** **Start the game** once everyone is ready. Play a few turns, including one where a player's phone is the reader.

Also worth trying:
- Switching one player's screen off for a minute, then **Rejoin**.
- The host tapping **End the party** mid-game.
- A wrong code.

**Decisions made while building it:**

- **Players only act through the host.** Every player, pretend or not, goes through `host.act()` / `host.contribute()` and sees `host.view(playerId)`. Step 6 turns those into Nearby messages: no game rules move.
- **Hidden words never leave the reader.** The reader's word choices stay on their phone until **Lock it in**. Guessers only ever receive the blanked question (`maskQuestion`), never the hidden words.
- **Lines said by the answer person are always unnamed**, not just the asked line, because someone saying two lines would give it away.
- **Pretend players are in every build for now**, because there's no other way to play until step 6. They're clearly tagged "pretend".
- **Pretend players' timing:** they guess right about half the time, after 1.5–5 seconds. As readers, they wait 7 seconds on a reveal before moving on.
- **Party data on disk:** the pool is one SQLite row per note, and the rest of the game is one small JSON row. The file is deleted when the party ends. If the app closed mid-party, it's kept for 30 minutes so the host can resume, then deleted.

**Still to do (step 6 or polish):**

- ~~Keep the screen awake during a party.~~ Done in step 6.
- Same-name "not here" people from different players are never merged automatically, but nothing yet asks whether they're the same person.

---

## Tech notes

- **Expo SDK 58.** Check the versioned docs before using any Expo API (see `AGENTS.md`).
- **Nearby:** the candidate is `expo-nearby-connections`:
  - v1.1.1, updated August 2026.
  - On Android it wraps Google Nearby Connections.
  - Needs `react-native-nitro-modules` and the New Architecture, plus its config plugin and a prebuild.
  - Doesn't ask for permissions itself. Its README lists: location (coarse and fine), Bluetooth advertise, connect and scan, and Nearby Wi-Fi devices.
  - Text messages only (`sendText`): no files or streams, no size limit documented, and no authentication digits.
  - Strategies: `P2P_STAR` (default, one host with spokes: right for the Party), `P2P_CLUSTER`, `P2P_POINT_TO_POINT`.

  Step 4 writes `src/lib/nearby/nearby.ts` implementing `Transport` on top of it and makes `getTransport()` prefer it. Check that it handles one host with several players before relying on it for the Party. Fallback: a small local Expo module (Kotlin) around Nearby Connections.
- **Message size:** one message stays under 7,000 characters (`MAX_TEXT`), comfortably inside Nearby's 32 KB byte payloads. Packages are split into parts measured after escaping.
- **Builds:** Expo Go can't run Nearby, so real sharing needs the installed app:
  - `npm run apk`: a release build, for both phones.
  - `npx expo run:android`: a debug build that loads the code from this PC.

  `expo-dev-client` isn't needed. Everything else keeps working in Expo Go, with Josh standing in.
- **Installed:** `expo-nearby-connections` 1.1.1 and `react-native-nitro-modules` 0.37.2. The real transport is `src/lib/nearby/nearby.ts`.
- **Library bug, worked around:** 1.1.1's npm package is missing `android/fix-prefab.gradle`, so Android builds fail without it. `scripts/fix-nearby-connections.js` runs after every `npm install` (postinstall) and copies Nitro's identical helper in. When a fixed version comes out, delete the script and the postinstall entry. (Worth reporting upstream.)
- **Permissions:** Android's "Nearby devices" (Bluetooth scan, advertise and connect; Nearby Wi-Fi devices on Android 13+; location on older versions). Make sure `blockedPermissions` in `app.json` doesn't block them.
- **Shape of the connection:** the Party is a star (the host in the middle, players around it). Share is one-to-one.
- **Messages:**
  - Small JSON messages; notes go across in batches.
  - The host checks every action (ready, guess, skip…) and sends the new state out.
  - **Raise `PARTY_VERSION` (`protocol.ts`) whenever party messages, actions or the view change.** Phones on different versions are refused with an "update" message; without the bump they get in and then break.
- **Party database:**
  - A separate SQLite file (e.g. `party.db`), never tables in the jar's database.
  - Deleting the file ends the party, and it can never touch the jar.
  - Thousands of notes are no problem.
- **Keep awake:** `expo-keep-awake` while a party is open.
- **Android only for now,** since the app ships as an APK.

---

## Later

- **Screenshot blocking for explicit notes:**
  - `expo-screen-capture` (SDK 58) blocks screenshots and screen recording on Android and blanks the recent-apps preview.
  - A custom "silly billy, that's private" picture there isn't supported; blank is what you get.
  - It could cover explicit notes everywhere in the app, not only in the Party.
- ~~**Resume a party** if the host's app restarts.~~ Done (30-minute window).
- ~~**Join mid-game.**~~ Done.
- **Hand over hosting** (suggested next).
  - **How:** the host picks someone, and the saved game (the same snapshot used for resume, plus the pool) goes to that phone over Nearby, in parts. The new host makes the party visible under the same name and code, and every phone rejoins it with the existing Rejoin flow. The old host stays on as a player, or leaves.
  - **Not automatic:** taking over without the host would need a second phone holding a copy of everyone's notes all the time, so it isn't planned.
- **Quotes with several people:** today the reader picks one line and everyone guesses that one person. Later: ask about each line ("Who said each line?"), with a point per line.
- **Change your mind after locking in:** today a guess is final once its 3-second countdown ends. Let a guesser tap **Change** and pick again until the reveal. Auto-reveal would then wait for them again, and the host's own auto-lock would need to allow it too.
- **Speed points** (Kahoot style) and an optional timer.
- **More modes:**
  - **Finish the Quote:** hide the ending; the reader picks the best guess.
  - **Story Time:** guess what was happening; the person who added it tells the story.
- **Practice on your own:** the app hides the names and you guess from your own jar.
- **Stats:** your own stats on Profile, and stats for a search in Explore.
- **Small additions:**
  - Send a single note from its card.
  - Hide several words at once by dragging across them.

---

## To confirm

- **Search + Stats tab name:** "Explore"?

---

## Ideas inbox

New ideas go here, one line each. They get sorted into the plan before anything is built.

- ~~The person page says Me at the top; a setting chooses between "Me" and your name everywhere else (passing the phone around: "Who's Me?" "Luke!")~~ → sorted into [step 1](#1-me).
-
