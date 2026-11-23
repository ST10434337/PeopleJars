# Updating People Jars to 1.7

**In short:** make a backup, then install the new app over the one you already have. All your notes stay. **Don't uninstall the old app first.**

**Which version do you have now?** On your phone, open **Settings** → **Apps** → **People Jars**. The version is near the bottom.

- **On 1.6:** just install. Nothing about your notes changes.
- **On 1.5:** you get 1.6's changes too (see [Coming from 1.5](#coming-from-15-also-new-from-16)), including a one-time update to how dates are stored. Follow every step below.

---

## What's new in 1.7

- **Read a note without editing it.** Tapping a note (in Explore, on a person's page, or **Open** on a note from the jar) now opens it to read.
  - **Moving through notes:** tap or swipe the right side for the next note, and the left side for the previous one.
  - **From the jar,** next draws another random note.
  - **Editing** is the pencil at the top.
- **Reveal.** The context stays hidden until you tap **Reveal**, so you can remember the moment first. That's what was going on, notes on each line, and who else it's related to. This applies to notes from the jar too.
  - **To change it:** **Settings** → **Reading notes** sets what shows straight away: who said it, the date, the time and the context.
  - **Guessing first:** turn off "Who said it" and names show as ??? until you reveal them.
  - **Date and time moved here** from Settings → Jars.
- **Share a note as a picture.** In a note, tap the share icon to make a picture for your WhatsApp status or a chat.
  - **Looks:** pick Paper, Bold or Clean, tall or square, then change the colour, font, bold or italics.
  - **Context:** you can add it, and even shorten it just for the picture.
  - **Explicit notes** can't be shared this way.
- **Find duplicates.** **Settings** → **Find duplicates** lists notes that look the same.
  - **Ticks:** the extra copies are ticked for you, and the one you keep picks up any star, context or more exact date the others had.
  - **"Not duplicates"** hides a group if two people really did say the same thing.

---

## Coming from 1.5: also new from 1.6

- **Dates you only half remember.** When you pick a date, a **Day · Month · Year** switch at the top lets you save just the year ("2024") or the month ("March 2024"). A quote from 2024 stays "2024"; it isn't put on 1 January.
- **Tapping the jar doesn't open a note any more.** It wobbles. Shake your phone or tap **Shake the jar** to draw a note. Don't like shaking? Turn it off in **Settings** → **Jars** → **Shake the phone to draw**.
- **Only these people.** **Settings** → **Who's in the jars** (it used to be "Hidden from the jars") lets you pick people, and only their notes come out of the jars.
- **Copy the party code.** The party lobby has a **Copy code** button, to paste the code into a message.
- **Easier note picking** when you share or add notes to a party. A **Filters** button has Only from, Leave out, Favourites, **Explicit only**, and Random 10 / 25 / 50. If explicit notes are allowed but your jar is locked, it tells you and offers **Unlock**.
- **Clearer version messages.** If two phones on different versions try to share notes, the app says which phone needs updating, instead of failing part way.
- **Some things only happen if you go looking.** That's all we're saying.

---

## Before you update (2 minutes)

1. **Finish or end any party** you're in.
2. **Make a backup:**
   1. Open People Jars → **Profile** → **Settings** → **Export and backup**.
   2. Tap **Share backup file** and send it somewhere safe: email it to yourself, save it to Google Drive, or send it to yourself on WhatsApp.
   3. If you use the passcode lock, it asks for your passcode first, because the backup includes locked notes.

   The file is called something like `people-jars-backup-2026-11-23.json`. That's the one that matters. The CSV export is for spreadsheets and can't be restored.
3. **Optional:** note how many notes you have. Open **Explore** → **Search** with nothing typed; the number is at the top. Locked notes only count while you're unlocked.

---

## Updating

1. Open the new **`PeopleJars.apk`** you were sent, from WhatsApp, email, Drive or your Files app.
2. Tap **Update** (some phones say **Install**).
3. **If Android asks to allow installing from that app** (WhatsApp, Files, Chrome…), allow it, then go back and tap Update again.
4. **If Play Protect warns** that it doesn't recognise the app, that's because it isn't from the Play Store. Tap **More details** → **Install anyway**. It's the same app you already have.
5. **Open People Jars.** Coming from 1.5, the first time it quietly updates how your notes' dates are stored. You won't see anything different.

> **Don't uninstall the old app first.** On Android, uninstalling deletes everything saved in it. Updating over the top keeps it all.

---

## After updating: a quick check

- **Explore** shows the same number of notes as before.
- A few of your notes still show the same date (and time) as before.
- **The version** (Settings → Apps → People Jars) says **1.7.0**.

---

## Sharing and parties

**1.6 and 1.7 work together.** Phones on either can share notes and play a party with each other.

**1.5 can't join in.** A phone on 1.5 can't share with, or play a party with, a phone on 1.6 or 1.7.

- **The newer phone** says **"One phone needs updating"** and which one.
- **The 1.5 phone** may only say it lost the connection, or that the versions are different.

Install 1.7 on the 1.5 phone and try again.

---

## What happens to your notes and backups

- **Your notes are all kept.** 1.7 doesn't change any of them.
- **Coming from 1.5,** the first time the app opens, each note's date is rewritten in the newer format, once:
  - A note with a time keeps its time.
  - A note with only a day stays day-only.
  - A note without a date stays without one.

  People, favourites, locked notes, jokes, facts and settings aren't touched. If that step gets interrupted (the phone dies, or the app is closed), nothing is lost: the app still reads the old dates and finishes the job next time it opens.
- **Backups from 1.5, 1.6 or 1.7 restore fine in 1.7.**
- **Backups made in 1.6 or 1.7 are for 1.6 and later.** Don't go back to 1.5.

---

## If something goes wrong

### "App not installed", "conflicts with an existing package" or "package appears to be invalid"

**Don't uninstall.** Your notes are still safe in the app you already have. Send a screenshot to whoever sent you the update; usually the file needs rebuilding, and they'll send a new one.

### Android won't let you install it

Open your phone's **Settings** → **Apps** → the app you opened the file from (Files, WhatsApp, Chrome…) → **Install unknown apps** → **Allow**. The exact wording differs between phones.

### Notes are missing, or dates look wrong, after updating

1. **Close People Jars completely:** swipe it away from your recent apps, then open it again.
2. **Check you're unlocked** if you use the passcode. Locked notes are hidden until you unlock.
3. **Still missing?** Go to **Profile** → **Settings** → **Export and backup** → **Restore from a backup file**, and pick the backup you made before updating.
   - Restoring only adds notes that are missing. It never deletes anything, and notes you already have aren't doubled up.
4. **Tell whoever sent you the update** what you see. A screenshot helps.

### The context or the date isn't showing on a note

That's Reveal: tap **Reveal** under the note. To always see them straight away, go to **Settings** → **Reading notes**.

### Sharing or a party says a phone needs updating

Install 1.7 on the phone it names.

### You had to uninstall after all

1. Install 1.7.
2. Go to **Profile** → **Settings** → **Export and backup** → **Restore from a backup file**, and pick your backup.

Your notes, people, who "Me" is, and any secrets you've found come back. A few settings aren't in the backup, so set them again:

- the passcode lock,
- how your jars look,
- who's in the jars (hidden people, and "Only these people"),
- whether shaking the phone draws a note,
- Reading notes (what shows before Reveal),
- friends' phones.

### Never

Don't install an older version on top of a newer one. Android won't allow it without uninstalling, and uninstalling deletes your notes.

---

## For the person sending out the update

Read this part before you send 1.7 to anyone.

**Checklist:**

1. **`app.json` says `"version": "1.7.0"`,** so phones show the right version.
2. **Build with `npm run apk`,** from an up-to-date `master` (`git pull` after the pull request is merged).
   - It signs with the app's real key and raises `versionCode` in `app.json` by one, which is what lets Android install it as an update.
   - **Commit `app.json` after every build, test builds too.** The next build counts up from the number in `app.json`. If that number falls behind one already installed on a phone, Android refuses the update.
   - It refuses to finish if the key doesn't match the last `PeopleJars.apk`.
   - Send **`PeopleJars.apk`**, never `PeopleJars-debugkey.apk`: that one can't install over anyone's app.
3. **Try it on your own phone first:**
   1. Make a backup.
   2. Install 1.7 over the version you have.
   3. Check the note count in Explore and a few dates.
   4. Share a note as a picture.
   5. Share a few notes with a phone on 1.6 or 1.7.
4. **Keep a copy of the exact APK you send,** so you can send the same file again if someone asks.
5. **Anyone still on 1.5** needs this update before they can share or play with you. Point them to [Before you update](#before-you-update-2-minutes).

**Useful when someone reports a problem:**

- **"App not installed" or "conflicts with an existing package":** almost always a different signing key, or a `versionCode` not higher than theirs. Rebuild with `npm run apk`; don't tell them to uninstall.
- **Notes missing:**
  - Ask whether they're unlocked, and how many notes Explore shows.
  - Then ask them to restore their pre-update backup. Restoring is safe to repeat: it only adds what's missing.
- **"My context disappeared":** it's hidden until Reveal (1.7). Settings → Reading notes → The context shows it straight away.
- **How dates are stored, and the one-time move from 1.5:** see [ROADMAP.md → 1.6: Partial dates](ROADMAP.md#16-partial-dates).
  - The move is marked done with `datesAsText` in the `kv` table of `peoplejars.db`.
  - If it fails, the app logs "could not rewrite note dates yet", converts dates as notes load, and tries the move again next start.
- **Live logs on a test phone:** `npx expo run:android` with the phone plugged in. That's a debug build signed with a different key, so use a phone that doesn't have the release app on it.
- **Version checks between phones:** `SHARE_VERSION` is 2 (`src/lib/share.ts`) and `PARTY_VERSION` is 3 (`src/lib/party/protocol.ts`). 1.7 didn't change either, so 1.6 and 1.7 work together.
- **Found secrets** are saved as scrambled "marks" in settings and backups (`src/lib/secrets.ts`).
  - **Someone asking how to see what's in the cabinet:** it only appears on Profile after their first find.
  - **Marks can't be read or edited by hand.** A changed mark is ignored rather than breaking anything.
