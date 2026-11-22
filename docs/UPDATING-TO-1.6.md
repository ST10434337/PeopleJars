# Updating People Jars from 1.5 to 1.6

**In short:** make a backup, then install the new app over the one you already have. All your notes stay. **Don't uninstall the old app first.**

---

## What's new in 1.6

- **Dates you only half remember.** When you pick a date, a **Day · Month · Year** switch at the top lets you save just the year ("2024") or the month ("March 2024"). A quote from 2024 stays "2024"; it isn't put on 1 January.
- **Tapping the jar doesn't open a note any more.** Shake your phone or tap **Shake the jar**. Don't like shaking? Turn it off in **Settings** → **Jars** → **Shake the phone to draw**.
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
5. **Open People Jars.** The first time, it quietly updates how your notes' dates are stored. You won't see anything different.

> **Don't uninstall the old app first.** On Android, uninstalling deletes everything saved in it. Updating over the top keeps it all.

---

## After updating: a quick check

- **Explore** shows the same number of notes as before.
- A few of your notes still show the same date (and time) as before.
- **To see which version you have:** on your phone, open **Settings** → **Apps** → **People Jars**. The version is near the bottom and should say **1.6.0**.

---

## Sharing and parties

**Everyone needs 1.6.** A phone on 1.6 and a phone on 1.5 can't share notes or play a party together.

- **A 1.6 phone** says **"One phone needs updating"** and which one.
- **A 1.5 phone** may only say it lost the connection, or that the versions are different.

Install 1.6 on the older phone and try again.

---

## What happens to your notes and backups

- **Your notes are all kept.** The first time 1.6 opens, each note's date is rewritten in the new format, once:
  - A note with a time keeps its time.
  - A note with only a day stays day-only.
  - A note without a date stays without one.
- **Nothing else is touched:** people, favourites, locked notes, jokes, facts and settings stay as they are.
- **If that first step gets interrupted** (the phone dies, or the app is closed), nothing is lost. The app still reads the old dates, and finishes the job next time it opens.
- **Backups made in 1.5 restore fine in 1.6.**
- **Backups made in 1.6 are for 1.6 and later.** Don't go back to 1.5.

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

### Sharing or a party says a phone needs updating

Install 1.6 on the phone it names.

### You had to uninstall after all

1. Install 1.6.
2. Go to **Profile** → **Settings** → **Export and backup** → **Restore from a backup file**, and pick your backup.

Your notes, people, who "Me" is, and any secrets you've found come back. A few settings aren't in the backup, so set them again:

- the passcode lock,
- how your jars look,
- who's in the jars (hidden people, and "Only these people"),
- whether shaking the phone draws a note,
- friends' phones.

### Never

Don't install 1.5 again on top of 1.6. Android won't allow it without uninstalling, and uninstalling deletes your notes.

---

## For the person sending out the update

Read this part before you send 1.6 to anyone.

**Checklist:**

1. **`app.json` says `"version": "1.6.0"`,** so phones show the right version.
2. **Build with `npm run apk`.**
   - It signs with the app's real key and raises `versionCode`, which is what lets Android install it as an update.
   - It refuses to finish if the key doesn't match the last `PeopleJars.apk`.
   - Send **`PeopleJars.apk`**, never `PeopleJars-debugkey.apk`: that one can't install over anyone's app.
3. **Try it on your own phone first:**
   1. Make a backup.
   2. Install 1.6 over 1.5.
   3. Check the note count in Explore and a few dates.
   4. Share a few notes between two of your own phones on 1.6.
4. **Keep a copy of the exact APK you send,** so you can send the same file again if someone asks.
5. **Send it to everyone around the same time,** because sharing and parties need everyone on 1.6. Point people to the "Before you update" section.

**Useful when someone reports a problem:**

- **"App not installed" or "conflicts with an existing package":** almost always a different signing key, or a `versionCode` not higher than theirs. Rebuild with `npm run apk`; don't tell them to uninstall.
- **Notes missing:**
  - Ask whether they're unlocked, and how many notes Explore shows.
  - Then ask them to restore their pre-update backup. Restoring is safe to repeat: it only adds what's missing.
- **How dates are stored, and the one-time move:** see [ROADMAP.md → 1.6: Partial dates](ROADMAP.md#16-partial-dates).
  - The move is marked done with `datesAsText` in the `kv` table of `peoplejars.db`.
  - If it fails, the app logs "could not rewrite note dates yet", converts dates as notes load, and tries the move again next start.
- **Live logs on a test phone:** `npx expo run:android` with the phone plugged in. That's a debug build signed with a different key, so use a phone that doesn't have the release app on it.
- **Version checks between phones:** `SHARE_VERSION` is 2 (`src/lib/share.ts`) and `PARTY_VERSION` is 3 (`src/lib/party/protocol.ts`).
- **Found secrets** are saved as scrambled "marks" in settings and backups (`src/lib/secrets.ts`).
  - **Someone asking how to see what's in the cabinet:** it only appears on Profile after their first find.
  - **Marks can't be read or edited by hand.** A changed mark is ignored rather than breaking anything.
