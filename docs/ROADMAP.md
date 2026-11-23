# People Jars: what's next

The master plan for the next version, kept in one file so any chat can pick it up.

**Status:** steps 1–6 shipped in 1.5.0. Version 1.6 ([partial dates](#16-partial-dates), the [smaller changes](#16-smaller-changes), [secrets](#16-secrets) and the [1.6.1 fix](#161-fixes)) is merged into `master`. [Version 1.7.0](#version-17) is merged into `master` too: the [note viewer](#17-note-viewer), [sharing a note as a picture](#17-share-a-note-as-a-picture) and [Find duplicates](#17-find-duplicates). It goes out with [UPDATING.md](UPDATING.md), the guide for people on 1.5 or 1.6. [Version 1.8](#version-18) is under way on `feature/1.8`: [Finish the Quote](#18-finish-the-quote) is built and played in the web preview, not yet on phones. Don't implement a section until it has been approved in chat.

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

## 1.6: Partial dates

**What:** a note keeps only the part of the date you know: a year, a month, a day, or a day and time. Missing parts are never filled in, so a quote from "2024" isn't on 1 January and isn't in January.

**Updating:** [UPDATING.md](UPDATING.md) is the guide to hand people on an older version (it was `UPDATING-TO-1.6.md` until 1.7). It covers backing up, installing over the top, what happens to their notes and backups, and what to do if something goes wrong. Give it a new "What's new" section for each release, and keep the older ones for people who skip a version.

**Saved as** `Entry.said`, ISO 8601 with reduced precision, in wall-clock time (`src/lib/said.ts`):

| You know | Saved as | Shown as |
| --- | --- | --- |
| Year | `2024` | 2024 |
| Month and year | `2024-03` | March 2024 |
| The day | `2024-03-14` | Thu, 14 Mar 2024 |
| Day and time | `2024-03-14T13:50` | Thu, 14 Mar 2024 · 13:50 |
| Nothing | `null` | Date unknown |

- **Sorting:** the text sorts as it is. Newest first, "2024" comes after everything dated within 2024, and "March 2024" after everything dated within March.
- **Replaces** `saidAt` (epoch ms) and `hasTime`. `normalizeEntry` still reads those, so old backups and shared notes convert on the way in.
- **Moving existing notes:** the first time 1.6 opens, `db.ts` rewrites every note in one transaction and records `datesAsText` in the `kv` table. If it fails, notes convert as they load and it tries again next start. Every old note becomes a day, or a day and time.

**Picking:** the editor keeps **Just now · Pick a date · No date**. The picker has a **Day · Month · Year** switch.
- Day mode: the calendar, with Include time.
- Month mode: 12 months, with arrows to change the year.
- Year mode: 12 years at a time.
- **The Today button** becomes This month or This year in the other modes. In Day mode with a time switched on, it fills in the time now too.
- **Switching modes never guesses a part:** going from Year to Month says "Pick a month." until you do.
- **Search's From / To pickers** stay day-only.

**What each place counts:**

| | Year | Month | Day | Day and time |
| --- | --- | --- | --- | --- |
| Stats: All time and a year's totals | ✓ | ✓ | ✓ | ✓ |
| Stats: a month's totals, the per-month chart | – | ✓ | ✓ | ✓ |
| Stats: day of the week, busiest day; weekday filters | – | – | ✓ | ✓ |
| Stats: time of day | – | – | – | ✓ |

- **Stats captions:** under the per-month and weekday charts, a line says how many notes aren't in that chart ("Not in this chart: 1 note from 2024 with no month").
- **Search date range:** a note only matches if its whole period fits inside the range. "2024" matches all of 2024, but not March 2024 or 1 January 2024.
- **CSV:** Date is `2024`, `2024-03` or `2024-03-14`. Time and Day are blank unless known. Spreadsheets may show `2024-03` as "Mar-24"; the file itself is right.
- **Other phones:** `PARTY_VERSION` is 3 and `SHARE_VERSION` is 2, so 1.5 phones can't play or share with 1.6 ones.

**Tested (web preview, 2026-11-22):**
- **The helpers:** 50 checks covering valid dates, building, display, sorting, ranges and the future tag.
- **The CSV export.**
- **The editor:** a year-only note and a month-only note saved through it.
- **Old notes:** old-style notes converted on load and were rewritten on save.
- **Explore:** sort order, and a 1 January 2024 search that left out the "2024" note.
- **Stats:** the per-month, weekday and time charts, and their captions.
- **Share with the pretend friend:** a year-only joke received as "2025".
- **Version check:** a pretend version-1 friend refused with "One phone needs updating".

**Not tried yet:**
- The database move on a real phone (the web preview uses local storage, not SQLite).
- A party with a partial-date note.
- Sharing between two real phones on 1.6.

---

## 1.6: Smaller changes

Built 2026-11-22 on `feature/partial-dates`, which holds all of 1.6 until it goes in as one pull request.

**Copy the party code:** a **Copy code** button under the code in the lobby copies the 6 digits (`expo-clipboard`) and says "Copied" for 2 seconds.

**Tapping a jar no longer draws a note.**
- **What draws a note:** shaking the phone, or the **Shake the jar** button. Taps on the jar are kept free for Easter eggs.
- **Since [1.6.1](#161-fixes), a tap still wobbles the jar,** with a light buzz, the same wobble as a shake.
- **The hint** says "Shake your phone, or tap the button", or "Tap the button for a random note" on the web or with shaking off.
- **Setting:** Settings → Jars → **Drawing a note** → **Shake the phone to draw** (`Settings.jarShake`, on by default). Off stops listening to the accelerometer; the button still works.

**Note picker** (`NotePicker.tsx`, used by Share and the Party):
- **The header** is the search box, a **Filters** button (showing how many are on), Tick all and Untick all.
- **The Filters panel:** type, **Only from**, **Leave out**, **Favourites**, **Explicit only** (only when explicit notes are on offer), and **Random 10 / 25 / 50** from what's shown.
- **With the panel closed,** a line says what's filtered ("Filtered: Quotes · Not Peter") with **Clear**.
- **Locked notes:** when explicit notes can be picked but the jar is locked, it says "2 locked notes aren't shown. Unlock to add explicit notes." with an **Unlock** button.
  - The Party only shows this when the host allows explicit notes (`explicitAllowed`).
  - This was why explicit notes never seemed to show up in a game: the picker only offers notes you can see right now.

**Only these people** (Settings → **Who's in the jars**, which was "Hidden from the jars"):
- **The list:** pick people, and only notes they said, told, or that are about them come out of the jars (`Settings.jarOnly`, `onlyInJar` in `model.ts`).
- **Hidden people stay out either way.**
- **Changing it** needs no passcode: it can only hide more, never show someone hidden.
- **The Settings row** sums it up: "Everyone", "Only 2 people · 1 hidden".
- **Merging or deleting a person** updates the list, as it does the hidden list.
- **The Party's picker** still only leaves out hidden people; Only is for the jars.

**Tested in the web preview:**
- Tapping the jar does nothing, and the button still draws.
- With Sam as the only person, the jar showed only Sam's 5 notes and the explicit jar only Sam's explicit one.
- In the picker: Explicit only, Leave out Peter, the closed-panel summary, and the locked hint and Unlock in Share and in the Party (and no hint when the party doesn't allow explicit notes).
- Copy code said "Copied".
- The shaking switch saved.

**Not tried:**
- Shaking with the setting off (the web has no accelerometer).
- Pasting the copied code (the preview can't read the clipboard back).

---

## 1.6: Secrets

The groundwork for Easter eggs, badges and quests (see [Secrets in the inbox](#secrets-easter-eggs-badges-and-quests)), plus the first two Easter eggs. Built 2026-11-22.

**The list:** `SECRETS` in `src/lib/secrets.ts`.
- **Each secret has:** an id, a shelf (`egg` or `badge`), a name, an icon, and how it was found.
- **Adding one:** add it to the end of the list, then trigger it with `useSecrets().find(id, delayMs)`.
- **Never rename or reuse an id:** saved marks are made from it.

**How found secrets are saved: scrambled "marks".**
- **What a mark is:** a token made from the secret's id and when it was found, a dot, then the time in base 36, e.g. `13ryqm2538y.mws3rxb8`. They're kept in `Settings.marks` and in backups (`marks`).
- **A backup never names a secret,** found or not.
- **An edited or made-up mark matches nothing and is ignored,** so you can't tick secrets off by editing a backup.
- **Marks from a newer app are kept but not shown,** so they survive a restore into an older version and back.
- **Restoring a backup** only adds secrets. A secret already found here keeps this phone's date.
- **Erase everything** clears them.
- **This hides secrets; it doesn't secure them.** The scramble is a 53-bit hash with a fixed "pepper", so someone reading the app's code could still make marks.

**The secret cabinet** (`src/app/secrets.tsx`, Profile → **Secret cabinet**):
- **The Profile row** only appears once something has been found, with "1 of 2 found".
- **Shelves:** Easter eggs and Badges. Badges is empty for now ("Nothing on this shelf yet").
- **A found secret** shows its icon, name, how it was found and the date.
- **The rest** show a padlock and "???".

**"Secret found" pop-up** (`SecretFound.tsx`, mounted once at the root):
- **When:** the first time each secret is found, wherever you are, after the egg has played out.
- **What it shows:** the secret's name and **Open the secret cabinet**.
- **The very first secret ever** also says the cabinet has appeared on Profile.
- **Finding one again** plays the egg but no pop-up.

**The two Easter eggs:**

| Name | Trigger | What happens |
| --- | --- | --- |
| Hello? | Tap any jar 7 times, each tap within 1.5 seconds of the last (`HELLO_TAPS`, `TAP_GAP_MS` in the Jar tab) | A "Hello?" bubble rises out of the jar, then two fainter echoes ("hello?", "…hello?"). The jar wobbles slightly, with a light buzz. (`Echo.tsx`) |
| Who's There? | Save a joke on the Log tab with "knock knock" anywhere in it, however it's punctuated (`KNOCK_KNOCK`) | A small jar pops up over the form, knocks twice (wobble and buzz), asks "Who's there?", and goes. (`KnockKnock.tsx`) |

No sounds yet; those come with the sound design.

**Tested in the web preview:**
- **The marks:** 11 checks, including no secret name inside a mark, and edited or made-up marks rejected.
- **Hello?:** 7 taps on the jar played the echo, then the first-secret pop-up appeared. Its button opened the cabinet showing "1 of 2 found", and the Profile row appeared.
- **What's saved:** only the scrambled mark, with no "hello" anywhere in the settings.
- **Who's There?:** a knock-knock joke played the small jar. The "Who's there?" bubble was on screen for about 2 seconds, and the pop-up said "It's in your secret cabinet now".
- **Finding one again** played the egg without a pop-up.

**Not tried:**
- A backup and restore carrying marks, end to end. The merge logic is covered by the mark checks.
- The buzzes (the web has no haptics).

---

## 1.6.1: Fixes

On `fix/1.6.1`, started 2026-11-22.

**Tapping a jar wobbles it again.**
- **The bug:** in 1.6.0 a tap did nothing visible, because the wobble had gone along with the note.
- **The fix:** a tap now plays the same wobble as a shake (`swingJar` in the Jar tab), with a light buzz, and the potion's liquid sloshes too. It still doesn't draw a note.
- **While a shake is drawing a note,** taps don't add a second wobble.
- **Seven quick taps** still bring up Hello?.
- **Tested in the web preview:** one tap tilted the jar about ±9° and settled back, with no note opening. Seven taps still played the echo.

**Version:** `app.json` says 1.6.1. `versionCode` is raised by `npm run apk` (23 was 1.6.0 on the developer's phone).

---

## 1.7: Note viewer

Read a note without opening the editor, and move through notes like stories. Built 2026-11-23 on `feature/1.7`.

**Opening it:** tapping a note card in Explore or on a person's page, and **Open** on the jar's pop-up. All of them used to go straight to editing; now editing is the pencil in the viewer.

**The screen** (`src/app/note/[id].tsx`):
- **The note:** a straight card on its own paper colour, centred. It's square for most notes, grows taller for long ones, and scrolls only past the space there is. Each note always gets the same colour (`paperColor` in `src/lib/reading.ts`), and explicit notes use the potion's paper. The jar's pop-up now uses the same colours.
- **Changed after the first phone test:** the card used to fill the whole screen, which left a lot of empty colour.
- **Top bar:** close, where you are, favourite star, and edit.
- **Under the note:** previous and next arrows, with the **Reveal** button between them.

**Moving through notes:**
- **Tap** the right half for the next note and the left half for the previous one. Taps in the space around the card count too.
- **Swipe** left for the next note and right for the previous one.
- **Previous and next arrows** under the note do the same, for screen readers too.
- **One move per gesture,** so a swipe never also counts as a tap.
- **At either end,** the note gives a little bump.
- **The hint** "Tap the left or right side…" shows until next or previous has been used once (`Settings.viewerNavUsed`).

**Which notes come next** (`ViewerDeck`):
- **From Explore or a person's page:** that list, in its order. The top bar says "3 of 48".
- **From the jar:** next draws another random note from the same jar, and previous goes back through the ones already seen. The top bar names the jar.
- **Locked notes** drop out until you unlock.
- **A note that's been deleted** shows "That note isn't here" with Close.

**Reveal and Settings → Reading notes** (`src/app/settings/reading.tsx`):
- **Settings:** switches for what shows straight away: **Who said it** (`readShowWho`, on), **The date** (`jarShowDate`, on), **The time** (`jarShowTime`, on) and **The context** (`readShowContext`, off). The context includes related people.
- **Anything off** waits for **Reveal**, whose label says what it will show ("Reveal who said it and the context"). After Reveal it becomes **Hide again**.
- **Where the context goes:** the general context at the top, above the quote or joke; each line's own note under that line; related people at the bottom. All three count as "the context", so they show and hide together. (Changed after the first phone test: the context and related people used to sit together at the bottom, and line notes always showed.)
- **Moving to another note** hides everything again.
- **These apply to the jar's pop-up too.** So the pop-up now hides the context until Reveal by default; before, it always showed.
- **Hidden names** show as "???", for guessing first. Joke characters still show.
- **A joke's punchline** keeps its own tap-to-reveal inside the note.
- **Date and time moved** here from Settings → Jars. The Settings list has a **Reading notes** row ("The context waits for Reveal").

**Shared pieces:**
- `NotePaper` and `RevealPartsButton` (`src/components/NotePaper.tsx`) draw a note on paper for both the jar's pop-up and the viewer.
- `NoteBody` gained `hideNames` and `hideContext`.
- `openNote(id, ids)` in `EntryCard.tsx` opens the viewer.

**Tested in the web preview (phone size):**
- **From Explore:** "2 of 5". Reveal showed the context, and moving on hid it again.
- **Moving:** tap right, tap left, swipe left and swipe right all went the right way. The punchline button revealed the punchline without moving on.
- **From the jar:** Open showed the viewer naming the jar. Next drew two random notes, and previous went back.
- **Who said it off:** names showed "???" until "Reveal who said it and the context".
- **Edit:** the pencil opened the editor, and back returned to the viewer.

**Not tried yet:** on a real phone (swipes and haptics). In the browser, dragging the mouse over the words selects them instead of swiping; touch doesn't.

---

## 1.7: Share a note as a picture

Turn a note into a picture for a WhatsApp status or a chat. Built 2026-11-23 on `feature/1.7`.

**Where:** the share icon in the note viewer's top bar, which opens **Share as a picture** (`src/app/picture/[id].tsx`). Explicit notes have no share icon, and the screen refuses them if reached another way.

**The screen:**
- **A live preview,** then the options.
- **Look:** three presets that set everything at once, as a starting point.
  - **Paper:** the default. The note on its own paper colour, on the app's cream.
  - **Bold:** full colour with big text.
  - **Clean:** white, with serif italics and an orange rule.
- **Size:** Story (tall, 9:16) or Square.
- **Colour:** white, cream and the seven note colours. With Paper it colours the note; with Bold or Clean, the background.
- **Text:**
  - **Font:** Plain or Serif.
  - **Bold:** for a quote with several people, a **Bold Luke** / **Bold Josh** chip for each person. Otherwise one **Bold** chip.
  - **Italics.**
- **Show:**
  - **The date:** on by default.
  - **Context:** off by default. When it's on, the context can be edited **for this picture only**; the note itself never changes.
- **Share:**
  1. Captures the picture 1080 pixels wide as a PNG (`react-native-view-shot` 6.1.1, `captureRef`).
  2. Opens Android's share sheet (`expo-sharing`, `shareAsync`).
  3. Where sharing isn't available (the web preview), it says so instead.

**The picture** (`ShareCard.tsx`):
- **Top:** the app's icon and PEOPLE JARS.
- **Middle:** the words.
- **Bottom:** "— Sam · 3 Oct 2026", and the context if chosen.
- **Always real names,** never "Me": friends don't know who Me is.
- **Quotes with several people** keep the script layout ("Luke: …", "Josh: …").
- **Paraphrases** keep their ‘single quotes’.
- **Jokes** show in full, punchline included (you can't tap a picture), "told by" their teller.
- **Facts** start with "A FACT ABOUT SAM".
- **Text size** shrinks with longer notes (`fitFontSize`).
- **How it's drawn:** at 360×640 (or 360×360) and shrunk for the preview, so the saved picture stays sharp.

**Presets and options:** `src/lib/sharePicture.ts` (`applyLook`, `PICTURE_COLORS`, `isBoldLine`).

**Tested in the web preview (phone size):**
- **Paper:** green paper and "— Sam" with Sam set as Me.
- **Bold and Clean** both drew as designed.
- **Square with context:** edited the context for the picture, and the note kept its own.
- **Per-person bold:** Luke's line bold and Josh's not.
- **Share in the browser:** showed "Sharing isn't available here".

**Not tried yet:** capturing and sharing on a real phone (needs a new APK; the library is new), and how the picture looks in WhatsApp.

**Ideas for later:** unlockable backgrounds as secret rewards, a pick of fonts, and Save to photos (needs `expo-media-library`).

---

## 1.7: Find duplicates

Settings → **Find duplicates** (`src/app/settings/duplicates.tsx`): notes that look the same, grouped, to tidy up. Built 2026-11-23 on `feature/1.7`.

**What counts as the same** (`src/lib/duplicates.ts`):
- **Same words** (the default): the same type, and the same words once capitals, punctuation and spacing are ignored, whatever the dates. A shared copy can have a different date.
- **Nearly the same** (a tap away): also catches typos and small changes.
  - **The rule:** about one change in every 8 letters.
  - **How:** it only compares notes that share a longer word, so it stays quick. 3,000 notes take about 0.2 s on a PC. It shows "Checking…" while it works.
- **Same words, different people,** like two people both saying "That's what she said": the group still shows, with a warning, and nothing in it is ticked.

**Each group:**
- **What's listed:** the notes stacked together, each with its date, where it came from (shared or imported), a star, context and related people, so the copies can be told apart.
- **Ticks:** every copy but one is ticked to delete, and the one left is marked **Keep**. That's the one with the most detail: a star, context, related people, line notes, the most exact date, then the oldest.
- **The ticks can be changed.** Ticking every copy deletes them all, and the confirmation says so.
- **Not duplicates** hides a group from later checks (`Settings.dupIgnored`, the group's note ids). A link shows them again.
- **Locked explicit notes** aren't checked while you're locked; it says so and offers **Unlock**.

**Deleting** (`removeDuplicates` in the store):
- **Confirming:** "Delete 3 notes? They can't be brought back…", then "3 notes deleted".
- **Nothing is lost:** the kept note picks up anything only the deleted copies had. That's a star, the context, related people, line notes, and a more exact date that fits its own ("2026" becomes "3 Oct 2026 · 19:40"), or any date if it had none.

**Tested:**
- **The finding,** on sample notes:
  - "Same words" grouped three copies of a quote, and flagged two people saying the same line.
  - Short exact copies ("Ok", "ok.") were grouped.
  - A joke and a quote with the same words weren't.
  - "Nearly the same" also caught a typo.
- **The screen, in the web preview (phone size):**
  - The ticks and Keep pick were right.
  - Deleting 2 kept the starred copy, and it picked up the exact date, the context and the related person.
  - "Nearly the same" found the typo.
  - "Not duplicates" hid a group, and the link brought it back.

**Not tried yet:** on a real phone, and how long "Nearly the same" takes on a very big jar there.

---

## 1.8: Finish the Quote

A second party game, picked in the lobby. The reader hides part of a note, everyone writes what they think fills the gap, and the reader picks the best. Built 2026-11-23 on `feature/1.8`.

**Choosing the game** (`src/app/party/lobby.tsx`): a **Game** row at the top of the lobby's settings. The host switches between **Who Said That?** (the default) and **Finish the Quote**; everyone else sees which one it is and what it's about (`PARTY_MODES` in `src/lib/party/types.ts`, `PartySettings.mode`). Games saved before 1.8 have no mode and play as Who Said That?.

**The reader hides words** (`PrepareFinish` in `src/components/party/FinishKit.tsx`):
- **Any words,** like Cards Against Humanity. The end of the note is hidden to start with (`finishDefaultMasks` in `src/lib/party/words.ts`): a joke's punchline, otherwise the last 40% of the last line's words, at least one word, and never the whole line unless it's one word.
- **Names too.** Names are shown unless the reader hides them, so "Sarah" or "Sam" can be the gap (`WordPicker` with `finish`).
- **One blank per gap.** Hidden words next to each other become one blank, so its length gives nothing away. Punctuation stays: "Five more (1)\_\_\_\_\_, then (2)\_\_\_\_\_." Several gaps are numbered.
- **Show the context** (on to start with, and only offered if the note has any): the note's context and the notes on each line.
- **Buttons:** **Hide the end** puts the default back, **Show every word** clears it, **Skip** draws another note, and **Lock it in** needs at least one blank.
- **The question card** says FINISH THE QUOTE, and for a joke or a fact, whose it is ("JOKE · TOLD BY JOSH", "A FACT ABOUT SAZ").

**Everyone else answers** (`Answering`):
- **A box per blank,** up to 140 characters each (`MAX_ANSWER`). Every blank needs filling.
- **Locking in works like a guess:** **Send** starts the 3-second countdown, with **Lock in now** and **Cancel**. Cancel takes the answer back and keeps the text to rewrite. The host locks it anyway 4 seconds after the last change, in case the phone drops out.
- **The reader** sees "2 of 3 answered", who's still deciding, and **Judge the answers now** to stop waiting.

**The reader judges** (`Judge`):
- **No names:** the answers come in a random order (`FinishRound.order`), with the real words at the top in blue.
- **Tap the best first** (gold, with a star), **then any that were very close** (green). Tapping the best again unpicks it. **Show everyone** needs a best.
- **Everyone else** sees "Josh is picking the best…".

**The reveal** (`FinishReveal`): the real words in blue, then everyone's answers with names: the best first, then the close ones, then the rest. History keeps each note with the real words, your answer, and whether it was picked.

**Points:** 1 for the best answer and 1 for each very close one. The reader doesn't score on their own note.

**When things go wrong:**
- **Nobody answered:** straight to the reveal, which says "Nobody answered."
- **The reader drops out** while people answer or while judging: everyone sees the real words, nobody scores, and the game carries on.

**How it's sent** (`src/lib/party/types.ts`, `host.ts`):
- **Blanks** travel in the note's text as `[[1]]`, `[[2]]`… (`maskFinish`). Other players only get the note with blanks; the hidden words reach them at the reveal, as in Who Said That?.
- **New actions:** `answer`, `lockAnswer`, `unanswer`, `closeAnswers` and `judge`. `judge` sends positions in the shuffled order, so the reader's phone never learns who wrote what. `lockIn` gains `showContext`.
- **New stage:** `judging`, between `guessing` and `revealed`.
- **`PARTY_VERSION` is 4.** A 1.7 phone can't join a 1.8 party, or the other way round; it gets the "update" message.
- **Pretend players** answer with silly endings, and a pretend reader picks a random best and sometimes a close one.

**Tested in the web preview** (as the host, with pretend players Josh and Saz):
- Picking the game in the lobby.
- Answering a joke with its punchline hidden as one blank; the countdown, Cancel (text kept) and Lock in now.
- A pretend reader judging, and the reveal colours.
- My own turn as reader: the end hidden to start with, then also hiding "minutes", which made 2 blanks.
- Judging without names, picking a best and a close one, and the reveal with names.
- Scores (Josh 4, Luke 3, Saz 1), History, End game ("Josh wins!") and Done.

**Not tried yet:** on real phones (it changes the party messages, so it needs two phones both on 1.8), someone joining mid-game in Finish the Quote, and a reader dropping out while judging.

**Ideas for later:** keep a great answer as a note ([Save from the party to your jar](#party-adding-notes)), and letting players vote instead of the reader.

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
  - **Raise `SHARE_VERSION` (`share.ts`) whenever share messages or the shape of a note change.** Since 1.6 both phones check each other's hello and hang up on a different version ("One phone needs updating"). Phones on 1.5 or older don't check, so the newer phone does it for them.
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
- **More modes:** fuller versions of these, plus more, are in the inbox under [Party modes](#party-modes).
  - ~~**Finish the Quote:** hide the ending; the reader picks the best guess.~~ → built, see [1.8: Finish the Quote](#18-finish-the-quote).
  - **Story Time:** guess what was happening; the person who added it tells the story.
- **Practice on your own:** the app hides the names and you guess from your own jar.
- **Stats:** your own stats on Profile, and stats for a search in Explore.
- **Small additions:**
  - Send a single note from its card.
  - Hide several words at once by dragging across them.

---

## To confirm

- ~~**Search + Stats tab name:** "Explore"?~~ Yes, it stays Explore (2026-11-22).

---

## Ideas inbox

New ideas go here, one line each. They get sorted into the plan before anything is built.

- ~~The person page says Me at the top; a setting chooses between "Me" and your name everywhere else (passing the phone around: "Who's Me?" "Luke!")~~ → sorted into [step 1](#1-me).

**Brain dump for version 1.6 and later (2026-11-22).** Everything here still needs a chat about how it should work before anything is built. Nothing goes out on Expo (no `eas update`, no store build) until the user says they're happy. The user commits by hand; Claude says when to commit and on which branch.

### Version 1.6

Agreed 2026-11-22: these six are 1.6. They're all built on `feature/partial-dates` and go in as one pull request. Then the version becomes 1.6.0 and the update goes out, with [UPDATING.md](UPDATING.md) for people on 1.5.

1. ~~**[Partial dates](#dates-and-logging)** and a **Now** button in the date picker.~~ → built, see [1.6: Partial dates](#16-partial-dates).
2. ~~**Copy the party code** to the clipboard from the lobby.~~ → built, see [1.6: Smaller changes](#16-smaller-changes).
3. ~~**[Tapping a jar no longer draws a note](#the-jar-tab),** plus a **Turn off shaking** setting.~~ → built, see [1.6: Smaller changes](#16-smaller-changes).
4. ~~**[Party note picker fixes](#party-adding-notes):** an Explicit filter, and the random picks moved into a filters section.~~ → built, see [1.6: Smaller changes](#16-smaller-changes).
5. ~~**[Show only in jars](#the-jar-tab),** the opposite of Hidden from jars.~~ → built, see [1.6: Smaller changes](#16-smaller-changes).
6. ~~**[Secrets groundwork](#secrets-easter-eggs-badges-and-quests)** and two Easter eggs: "Hello?" (tap the jar 7 times) and "Who's There?" (save a knock-knock joke).~~ → built, see [1.6: Secrets](#16-secrets).

### Version 1.7

Agreed 2026-11-22, on `feature/1.7`, one pull request at the end. Each one is designed in chat before it's built.

1. ~~**[Note viewer](#viewing-notes):** read a note without opening the editor, and tap through notes like stories.~~ → built, see [1.7: Note viewer](#17-note-viewer).
2. ~~**[Share a note as a picture](#sharing-and-social),** from the viewer.~~ → built, see [1.7: Share a note as a picture](#17-share-a-note-as-a-picture).
3. ~~**[Duplicate checker](#people-and-organising)** in Settings.~~ → built, see [1.7: Find duplicates](#17-find-duplicates).

**Not in 1.7:**
- **[Finish the Quote](#party-modes)** is for 1.8. Party changes raise `PARTY_VERSION`, so every phone has to update before they can play together. Keeping them in their own release means 1.7 can go out without that.
- **Handing over hosting** can wait (it's in [Later](#later)).
- **The untested Share cases** ([step 4](#4-share-with-a-friend)) and a party with 3+ phones are tests for the next APK, not code.

Nothing goes to Expo (no `eas update`, no cloud build). Test builds are `npm run apk` on this PC, installed over USB.

### Version 1.8

Started 2026-11-23 on `feature/1.8`. It changes the party messages (`PARTY_VERSION` 4), so every phone needs 1.8 to play together.

1. ~~**[Finish the Quote](#party-modes)** as a second party game.~~ → built, see [1.8: Finish the Quote](#18-finish-the-quote).

### Dates and logging

- ~~**Partial dates:** a note dated by year, month, day, or day and time, without making up the missing parts. Picked with a Day · Month · Year switch, plus a Now button.~~ → built, see [1.6: Partial dates](#16-partial-dates).

### The jar tab

- ~~**Tapping a jar no longer draws a note,** and a setting to turn off shaking.~~ → built, see [1.6: Smaller changes](#16-smaller-changes).
- ~~**Show only in jars:** the opposite of Hidden from jars.~~ → built, see [1.6: Smaller changes](#16-smaller-changes).
- **Surprise filters:** an optional "What are you in the mood for?" with Something old, Something recent and Favourites. Shaking stays fully random.
  - Now and then a little helper (a small robot, say) pops up: "Fancy a surprise?"
- **Shelf view:** jars sit on a shelf. Tap one to zoom in, then shake it or go back. It could be an option next to today's swipe view, and it's needed for [The Last Jar](#a-quest-the-last-jar).
- **A person's own little jar** on their page: a tiny animated jar holding only their notes, reusing the jar code.

### Viewing notes

- ~~**A note viewer,** with Reveal and Reading notes settings.~~ → built, see [1.7: Note viewer](#17-note-viewer).
- **Ideas for later:** a paper-flip animation between notes, and long-press the note to copy its text.

### People and organising

- **Avatars:** pick from about 16 cute icons instead of the two-letter circle. Low priority.
  - A photo is the alternative, saved as a local file or as bytes in the database, but icons are simpler.
- **Groups of people:** church, family, varsity friends. A person can be in several groups.
  - Filter by group in the jars, Explore, the Party picker and Share. Send a group's notes to a friend.
- **Collections of notes:** playlists of moments, like "Christmas 2025", "Road trip" or "Best of university". A note can be in several.
- ~~**Duplicate checker** (Settings).~~ → built, see [1.7: Find duplicates](#17-find-duplicates). Duplicates are still allowed when sharing, because two people can say the same thing.
- **Better filters everywhere:** Explore's search is good but needs more. A proper filters section with person, group, type, explicit, favourites, date and "everyone except…".

### Party: adding notes

- ~~**Explicit notes are hard to add,** and **Random 10 / 25 / 50** clutter the picker.~~ → built: a Filters panel with Explicit only, and an Unlock hint. See [1.6: Smaller changes](#16-smaller-changes).
- **Save from the party to your jar:** after Finish the Quote or Fact or Fiction, keep a great moment as a note or put it in a collection.

### Party modes

Today's game becomes one mode of several.

- **Who Said That?** Today's game: the reader reads, everyone picks the person, and it's tallied automatically. This is the default.
- **Who Said That? Speed edition:** Kahoot style. Correct answers score more the faster they're locked in, e.g. 5, 4, 3… Exact points to decide. Extends [Later](#later) → Speed points.
- ~~**Finish the Quote** (high on the list): the reader hides the ending, or any part. Players type what comes next, and the reader picks the best or funniest. Judged, not tallied.~~ → built, see [1.8: Finish the Quote](#18-finish-the-quote).
- **What's the Story?** (Later's "Story Time"): players see the quote with no context and write what they think was happening. Then the real context is revealed.
  - **Judging, either:** the reader judges, **or**
  - **Swap judging:** each player gets someone else's answer at random, without knowing whose, and marks it right or wrong.
- **Fact or Fiction:** real notes are mixed with made-up ones that players type during the game, credited to a person in the game. Players vote real or made up. The answer is set when the note is added. Only real ones reveal who said it.
- **Joke Battle:** everyone submits or reads a joke, and players vote for the funniest.
- **Handing over hosting** is already in [Later](#later). Reconnecting after a drop already works.

### Sharing and social

- ~~**Share a note as a picture,** for WhatsApp statuses and chats.~~ → built, see [1.7: Share a note as a picture](#17-share-a-note-as-a-picture).
  - **Still to come:** unlockable backgrounds for the picture, as secret rewards.

### Recaps and looking back

- **Year (or quarter, or month) recap,** told as a story you tap through, like Spotify Wrapped or a WhatsApp status rather than another bar chart.
  - **What's in it:** how many notes, who came up most, favourites, and a few random memories.
- **Time machine** in Explore: travel back through the years and find old notes. Could tie in with the recap. Not worked out yet.

### Look and sound

The fun features come first. Looks matter, but less.

- **Sounds for the moments that matter:**

  | Moment | Sound |
  | --- | --- |
  | Shaking the jar | gentle glass rattle, paper moving |
  | A note comes out | little pop and paper rustle |
  | A jar is full | cork pop, sparkle |
  | The facts jar reveals something | soft magical chime |
  | A punchline is revealed | small comic pop |
  | A player locks in a guess | satisfying click |
  | The answer is revealed | soft reveal chime |
  | The winner is announced | little fanfare |

  Some sounds and celebrations could be unlocked by secrets.
- **Dark mode,** once things are polished.
  - Make colours and contrast consistent across all components first.
  - Jars sit on a darker shelf with glowing liquids. Different from light mode, but not a whole separate theme.
- **Themes and note styles** to unlock and choose in Settings: parchment, a heart sticky note, a vintage note, and so on.
- **More animations** generally.

### Secrets: Easter eggs, badges and quests

**Four kinds:**

- **Easter eggs:** odd things that happen unexpectedly. The jar misbehaves, or the app makes fun of you. No reward needed.
- **Secret achievements (badges):** do something unusual and earn a badge, sometimes with a reward.
- **Milestone rewards:** real customisation. The only one today: 300 notes unlocks jar sizes and two more potion shapes (Settings → Jars).
  - A reward has to feel like a proper "oh, that's cool".
- **Quests:** multi-step secrets you have to go looking for, like a Call of Duty Easter egg.

**Red herrings:** now and then, tapping something says "You've discovered absolutely nothing. Congratulations."

**The secret cabinet** on Profile:

- It isn't there until you find your first secret.
- Two shelves: **Badges**, and **Easter eggs** (the egg journal).
- Tap a found one to see its name and how you got it.
- Ones you haven't found show a padlock and "???", with a count: "3 of 25 found".

Secrets need somewhere to live: what's been found and when, plus counters (taps, shakes, games). Design to decide.

#### Easter eggs from what you save

| Trigger | Name | What happens |
| --- | --- | --- |
| A joke with "knock knock" | Who's There? | Two knocks from inside the jar, then a tiny "Who's there?" |
| A note that's just "moo" | Udder Nonsense | The screen shakes and a cow moos |
| A quote that's just "jar" | Jarception | A tiny jar pops out of your jar |
| A quote of just "I don't know" (trigger to check in the ChatGPT chat) | Very Informative | "Thank you for this valuable contribution." |
| A quote with "I'm Batman" | Suspiciously Specific | The screen darkens with a dramatic sting, or a little bat figure peeks in, looks left and right, and leaves. Our own drawing, not the real logo. |
| A joke with no punchline | The Anticlimax | "Wait, where's the joke?" |
| A quote of 30+ words | The Yapper | A comically long scroll of paper falls out of the jar, maybe one you can scroll |
| A one-word quote | Man of Few Words | "Powerful stuff." |
| A fact with "secret" or "classified" | Classified | A CONFIDENTIAL stamp slams on briefly |
| Exactly "open sesame" | open sesame | An ancient magic jar appears, or the jar floats off dramatically |

#### Easter eggs from tapping around

| Trigger | Name | What happens |
| --- | --- | --- |
| Tap the jar 7 times | Hello? | An echo from inside the jar (needs the tap change in 1.6) |
| Shake for about a minute without opening any notes | Motion Sickness | The jar looks dizzy: arms hold its head, stars circle. Its face shows feeling while staying simple. |
| Tap the jar lid 5 times | Let Me Out | Knocking from inside, and a "Let me out!" speech bubble |
| Long-press the facts jar's light bulb | bright idea | The bulb flashes and lights up the whole screen (best in dark mode) |
| Tap the joke jar's face again and again | Stop Tickling Me | Its face scrunches, then turns annoyed, then goes back to normal after a few seconds |
| Long-press the explicit potion | Unstable Potion | Bubbles rise and the bottle changes colour, then settles back |
| Star and unstar the same note 5 times | Make Up Your Mind | A confused-looking star |
| Pick and unpick someone in This is me 7 times within an hour | Identity Crisis | "Are you absolutely sure that's you?" |
| Long-press the Stats heading | Statistically Speaking | A deliberately useless stat: "100% of your notes are in a jar." |

#### Easter eggs in a party

| Trigger | Name | What happens |
| --- | --- | --- |
| A player taps their score 10 times | Recount (or Stop the Count) | A magnifying glass checks it: "No errors detected. Better luck next time." |
| 5 right in a row | Lucky Guess | A tiny jar (or crown) next to their name for the rest of the game |
| Wrong on 5+ notes | Professional Guesser | An iconic participation badge |
| Every guesser gets the same note wrong | Collective Brain Cell | Everyone sees "The brain cell was not present for this question." Maybe a badge for all of them. |
| Explicit notes allowed and one comes up (sometimes) | Too Hot to Handle | "Content may be hotter than expected." |

#### Easter eggs at certain times

| When | Name | What happens |
| --- | --- | --- |
| Open a jar at exactly midnight | The Witching Hour | The lid opens and a little ghost escapes |
| Open the joke jar on 1 April | (April Fools) | The lid opens, nothing comes out, it closes, then the note flies out |
| Open a jar on Friday the 13th | Unlucky Dip | A black cat walks across the screen |
| Open the app a year after installing it on this phone | Jarversary | A birthday animation |
| Shake on New Year's Day | Another Year, Another Jar | A little recap of last year's notes |

#### Secret badges

| Badge | How | Reward |
| --- | --- | --- |
| The Historian | Notes from 3 different years | Antique parchment note style |
| Social Butterfly | 25 people | Badge |
| Certified Comedian | 50 jokes | A special face for the joke jar |
| Big Brain | 75 facts | Golden light bulb on the facts jar |
| Sentimental Fool | 50 favourites | Heart sticky-note style |
| Party Animal | 10 party games | Confetti on your next win |
| The Underdog | Win after being last earlier in the game, in any mode | Badge |
| Jar Dealer | Share 25 notes with nearby phones | A special sharing animation, e.g. a rocket flying around while it looks for phones |
| Time Traveller | Open a note from at least 2 years ago | Vintage note effect |
| Ghostwriter | Save a note with no date | Badge |
| The Hoarder | 1,000 notes | A shelf decoration (needs the shelf view) |
| Mad Scientist | See all three potion shapes | Potion sparkle effect |

#### A quest: The Last Jar

1. **The hidden knock:** tap an empty jar several times. A mysterious note appears: "What is sealed may be opened." (Only possible while a jar is empty, e.g. a new facts jar.)
2. **The librarian's clue:** long-press the total notes figure in Explore. "The oldest memories know the way."
3. **The oldest memory:** open your oldest note, from a person's page or a timeline. A tiny key sits in its corner.
4. **The hidden compartment:** back on the Jar tab, a keyhole has appeared on the shelf. Tap it to open a secret compartment.

**Reward:** a special antique bottle style, a badge, and a funny message from the jar's previous owner. Needs the shelf view.
