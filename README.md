# People Jars

A small, offline app for keeping the things people say. No account, nothing leaves the phone.

Built with Expo (SDK 58), React Native and TypeScript.

## Test it on your phone with Expo Go

1. Install **Expo Go** from the Play Store (it supports SDK 58).
2. Run `npm run go` (or click **go** under NPM Scripts in VS Code's Explorer).
3. Scan the QR code with Expo Go. The phone and this PC need to be on the same Wi-Fi; if it will not connect, use `npm run go:tunnel`. `npm run go:clear` also clears the bundler cache.

Code changes reload on the phone as you save. Expo Go is a separate app with its own storage: it does not touch the installed People Jars app or its notes, and its jar starts empty (restore a backup into it to test with real data). It only works while the PC is serving the app.

To try it in a browser instead: `npm run web`.

## Build an APK on this PC

```bash
npm run apk
```

Builds a release APK locally (nothing is uploaded) and writes `PeopleJars.apk` in this folder. Copy it to the phone (USB, Drive, Quick Share…), open it, and allow "install unknown apps" if Android asks. It uses the Android SDK and JDK that come with Android Studio. The first build takes a while; later ones are quicker. `npm run apk:clean` regenerates the `android/` folder from scratch if a build gets into a strange state.

**One-time setup: the signing key.** Android only installs an update over the app if it is signed with the same key. The key lives on Expo's servers, so download it once:

```bash
npm run apk:key
```

Pick the **preview** profile, then **credentials.json: Upload/Download credentials between EAS servers and your local json**, then **Download credentials from EAS to credentials.json**. That writes `credentials.json` and `credentials/android/keystore.jks`. Both are git-ignored; keep a copy somewhere safe, because without the key no future build can update the installed app.

Each build bumps `android.versionCode` in `app.json` (Android will not install a lower version code over a higher one). Change `expo.version` in `app.json` yourself for the version name, e.g. 1.2.0.

### Or build in the cloud

`npm run apk:cloud` builds on Expo's servers instead (project `@buffellow/people-jars`, same key, version code from `app.json`). The free queue can take a long time. When it finishes, open the link it prints on the phone; builds are also listed at https://expo.dev/accounts/buffellow/projects/people-jars/builds.

Installing a newer build over an older one keeps your notes. Uninstalling the app deletes them, so take a backup first (Settings → Save backup to a folder).

The app icon is drawn by `scripts/make-icons.js`; run `npm run icons` after editing it.

## What is in it

| Tab | What it does |
| --- | --- |
| **Jar** | Shake the phone (or tap the jar) for a random note. Swipe or use the arrows between jars: the normal jar, an optional **jokes jar** and **facts jar**, and the **explicit jar** (a corked potion with a skull and crossbones, only while unlocked or when no passcode is set). |
| **Log** | Add a **quote**, **joke** or **fact** (see below). Date is "just now", a picked date/time, or none; a date in the future gets a heads-up but is allowed. Lines can be moved up and down. Flags: `[E]` explicit, favourite. Optional "Related to" people. |
| **Party** | **Jar Party**: a guess-who-said-it game. Host a party or join a friend's (phone to phone over Nearby, no internet), add notes from your jar, take turns reading while everyone else guesses. Pretend players can fill in. |
| **Explore** | A Search / Stats switch at the top. Each half keeps its filters while you switch. **Search:** free-text search plus filters: people, day of the week, date range, exact/paraphrase, favourites, `[E]`. Shows how many quotes matched and who said them. **Stats:** quotes per month, who said the most, day of week, time of day, exact vs paraphrase. Scope to all time, a year, or a month (tap a bar). |
| **Profile** | You (once **This is me** is set; tap to open your profile), **People**, **Share with a friend** / **Get from a friend**, and **Settings**. |

**Sharing with a friend** (Profile): phone to phone, no internet. The receiver opens **Get from a friend** (their phone is visible only while that screen is open); the sender opens **Share with a friend** (or **Send their notes** on a person's profile), ticks notes, taps the friend's phone, checks both phones show the same 4-digit code, says which person in the notes is the friend, and sends. The receiver sees everything first: duplicates come unticked, their people are matched to the receiver's (notes about the receiver land on their Me), explicit notes stay hidden until unlocked, and nothing is saved until **Add**. Shared notes say "From Josh" on their page. Both screens need **This is me** set. Phones you've shared with are remembered (Settings → Friends' phones) so matching is automatic next time. It uses Google Nearby Connections: Bluetooth and Wi-Fi between the phones, with no internet and no shared Wi-Fi needed. Both phones need the installed app and Google Play services, and Android asks once for the **Nearby devices** permission (Location on Android 12L and older). Expo Go and the web preview can't do this, so a pretend friend's phone, "Josh", stands in there. See `docs/ROADMAP.md` → "Testing sharing on two phones".

**Jar Party** (Party tab): needs **This is me** set.
- **Host:** host a party. The lobby shows a 6-digit code for friends, and you can add pretend players (Josh, Saz, Thabo), who bring their own notes.
- **Join:** **Join a party** lists parties nearby; pick one and type the code from the host's screen. Your phone only ever gets what you're allowed to see (guessers get the blanked question).
  - If your phone drops out you're marked away, keep your score, and can **Rejoin**.
  - If the reader drops out, they get 30 seconds to come back before their turn passes on (or the host carries on for them).
  - Dots at the top of the game show who's connected. A dropped phone is noticed within about 15 seconds.
  - New players can join mid-game, and anyone can **Add more notes** during the game.
  - If the app closes by accident, the Party tab offers **Resume** (host) or **Rejoin** (player) for 30 minutes.
  - The screen stays on during a party.
  - Sharing is off while you're in one.
- **Expo Go / web preview:** there's no Nearby there, so in development **Join a party** offers a pretend party ("Josh's party", code 123456) hosted on the same phone.
- **Add notes:** tick notes, then match each person in them to a player or "not here". Me → you, and same names and remembered friends are filled in. Explicit notes need the host to allow them.
- **Turns:** everyone takes turns reading (notes per turn and times around are the host's settings). The reader draws a random note, sees the answer, can skip it, picks which line to ask about on multi-person quotes, and taps words to hide them; names start hidden and a preview shows exactly what others see.
- **Guess and score:** the others guess from the list of people. A tap counts straight away, then locks after a 3-second countdown (tap someone else to switch, **Cancel**, or **Lock in now**). It reveals when everyone has locked in, or when the reader taps **Reveal** (guesses still counting down count too). A point for each right guess; Scores and History are on tabs.
- **Versions:** every phone needs the same version of the app. A phone on a different one is told which phone to update.
- **Afterwards:** a final leaderboard (ties share a place), then **Play again** or **Done**.
- **Data:** the party lives in its own SQLite file, deleted when the party ends. If the app closed mid-party, it's kept for 30 minutes so the host can resume, then deleted. Players' phones only remember the party's name and code.

**People** (Profile → People): everyone you have quoted. Tap for a profile with all their quotes; tap a day on their weekday chart to list only what they said on that day. Rename, recolour, merge two people, or delete.

**Settings** (Profile → Settings) is a short menu; each row opens its own page: This is me, Passcode lock, Jars, Hidden from the jars, Export and backup, Import, and Erase everything. The lock button (top right, once a passcode is set) stays in every tab's header.

### This is me (Settings → This is me)

Pick which person in your jar is you, or type your name to add yourself. Your profile then says **Me** at the top, and you're pinned first in the People list and the person pickers.

- **Show me as "Me"** (on by default): notes you said, told or that are about you show "Me" instead of your name (in the jar, cards and search), and lists tag you ("Luke (me)" in Stats and Search). Off: your name everywhere except your own profile.
- **Import:** once Me is set, WhatsApp's "You" (and a name of "Me") goes to you instead of a new person called "You".
- Merging Me into someone moves Me with it; deleting that person clears it. Backup files remember who Me is, and restoring sets it only if it isn't set yet.

### The jars (Settings → Jars)

| Jar | Holds | Full at | Look |
| --- | --- | --- | --- |
| The jar | Quotes, plus jokes and facts if switched on | 200 | Paper notes; lid plain, grooved or screw |
| Jokes jar (optional) | Only jokes | 100 | Notes plus a face on the label that goes through 16 moods, from a frown at 0 to sideways laughing at 100 |
| Facts jar (optional) | Only facts | 75 | Notes plus a light bulb that brightens and throws rays as it fills |
| Explicit jar | Every `[E]` note (jokes and facts too if switched on) | 100 | Potion with liquid that rises; colour purple, green, blue, red or gold |

- **Show jokes / Show facts in the jars:** whether they can come out of the normal jar and the explicit jar. The jokes and facts jars always hold their own kind.
- **Explicit notes in all jars too:** off by default, so `[E]` notes only come out of the explicit jar. On: each jar can also give out `[E]` notes of its own kind.
- **Full jars:** once a jar reaches its "full at" number, every shake pops its lid (or cork) and sends a few notes flying; the drawn note pops up as the lid lands.
- **Jar sizes (unlocks at 300 notes):** a one-time message announces it. Each jar can then be made ×1.5 up to ×50 bigger (never past 10,000), which also slows the jokes face and the facts bulb. The potion bottle shape (shouldered bottle, round flask, labelled potion) is chosen here too. Once unlocked it stays unlocked.
- **Hidden from the jars:** people whose notes never come out of any jar (anything they said, told, or that is about them; being only "related" does not count). They still show in Search, Stats and profiles. With a passcode set, changing the list needs the passcode, and while locked Settings shows only how many people are hidden.
- **Show the date / Show the time:** what the drawn note shows. Hiding the date hides the time too.

### Quotes, jokes and facts

- **Quote:** lines said by real people, each "exact" or 'paraphrased', with optional context and an optional note per line (e.g. "while holding a spoon").
- **Joke:** told by one person. The lines are said by *characters* typed inside the joke ("Her", "the bartender") or are narration; characters never become People. The last line is the punchline unless you mark an earlier line "Punchline starts here", or switch on **No punchline**. The punchline stays hidden everywhere until tapped. Word for word or paraphrased is set once per joke.
- **Fact:** something about one person. Shows on their profile and in search (and in the jars if switched on), but not in Stats.
- **Related to:** any note can list related people; it then also shows on their profiles.

Editing a note lets you change its type. Turning a quote into a joke turns each line's person into a character of the same name, so placeholder people made for old jokes can then be deleted from People (Profile → People).

Notes saved by version 1.0 are read as quotes, so updating keeps everything.

### Locking (passcode)

Mark a note `[E]` and, once a passcode is set in Settings, it is hidden everywhere (lists, stats, the jar) until the passcode is entered. This works the same for quotes, jokes and facts. Everything locks again when the app goes to the background. There is no "forgot passcode" recovery.

### Updating the app

Install a new APK over the old one; don't uninstall first (uninstalling deletes the data). Builds from this project share an app ID and signing key, so Android treats each one as an update and keeps your notes. Take a backup first anyway (Settings → Export and backup → Save backup to a folder).

### Importing

Log → "Import from WhatsApp or a notepad". Paste text, check the preview, fix anything, import. `sample-import.txt` is an example to try.

- WhatsApp copy format is recognised: `[16/11, 21:10] You: ...` (no year = this year), also `[21:10, 16/11/2025]`, 12-hour times, and exported chats (`16/11/2025, 21:10 - You: ...`).
- Inside a message: `Dave: "exact"`, `Dave: 'paraphrase'`, `"exact" - Dave`. Other lines become context. `[E]` marks it explicit.
- Plain notes with no timestamps are split on blank lines (or one per line). A line that is only a date applies to the notes below it.
- Names that do not exist yet are created. Notes already in the jar are detected and unticked.

### Where notes are stored

On the phone, everything lives in a SQLite database inside the app (one row per note and per person), so saving a change writes only that row, however big the jar gets. Version 1.4 copies the older key-value storage into it the first time it runs, in one go that only counts if every note made it across; the old copy is left in place as a fallback. If the database ever cannot be opened, the app keeps using the old storage. The web preview uses the browser's local storage.

While the app runs, all notes are held in memory, so searching, stats and the jars never wait on storage. Tested in the preview with 10,000 quotes, 10,000 jokes, 10,000 facts and 10,000 people: settings changes take well under a tenth of a second and each tab opens in about a tenth of a second.

### Export and backup

Data is stored only on the device, so uninstalling the app (or clearing Expo Go's data) deletes it. Settings → Export and backup has two ways to get it out:

- **CSV (for spreadsheets):** "Share quotes as CSV" opens the share sheet (Drive, email, Files…); on Android "Save CSV to a folder" writes it straight to a folder you pick. One row per quote with columns `Date, Time, Day, Person, Type, Quote, Context, Explicit, Favourite, Note ID, Line, Added`. Lines from the same note share a Note ID. 
- **Backup file (for restoring):** "Share backup file" / "Save backup to a folder" writes a `.json` file holding everything. "Restore from a backup file" merges it back in, keeping what is already there. The CSV cannot be restored; use the backup file for that.

If a passcode is set, exporting asks for it first, because the files include explicit quotes.

## Code map

```
src/app/            screens (Expo Router): (tabs)/ index, log, party, explore, profile
                    people, entry/[id], person/[id], import, share/ send, receive, party/ join, lobby, add, play,
                    settings/ index, me, friends, passcode, jars, hidden, backup
src/components/     SearchView + StatsView (the two halves of Explore), EntryEditor, EntryCard, PersonPicker,
                    NotePicker, PersonMatch, ShareKit, DatePickerModal, Jar, JarArt (potion, faces, bulb),
                    SettingsKit (settings rows, passcode guard), PasscodeModal, FutureTag, charts, ui
src/components/party/ PartyKit (question card, guess list, leaderboard, choice sheet), WordPicker
src/lib/party/      Jar Party: types, words (hiding words), host (the game), db (party.db), bots, session,
                    protocol + link (host phone) + client (player phone), pretendParty (dev); nearby/air.ts
src/lib/            store.tsx (state, split into data / settings / lock / me / actions contexts), me.ts ("Me" names),
                    nearby/ (phone-to-phone connection: transport interface, pretend friend), share.ts (what goes
                    over it), useShareLink.ts,
                    db.ts (SQLite) + db.web.ts + legacyStorage.ts, jars.ts (what goes in each jar),
                    parseImport.ts, query.ts, dates.ts, types.ts, theme.ts
plugins/            with-nearby-permissions.js (Nearby's Android permissions; see the comment in it for why
                    they differ slightly from Google's guide)
scripts/            build-apk.js, make-icons.js, fix-nearby-connections.js (postinstall: adds a file
                    expo-nearby-connections 1.1.1 forgot to publish)
```

Checks: `npx tsc --noEmit` and `npx expo-doctor`.
