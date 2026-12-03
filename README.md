# GPC Opic Choir

A small local app for managing choir members, Care Tuesday calls and event attendance lists.
Built with Next.js — the same app serves the pages and its own API (`app/api/*`), backed by your local MongoDB.

## Start

Double-click **Start GPC Opic Choir.command** (first time on a Mac: right-click › Open › Open).
Your browser opens at http://127.0.0.1:8765. Close the Terminal window to stop.

Or from a terminal (needs Node 20.19+; `nvm use` picks Node 22 from `.nvmrc`):

```bash
npm install
npm run dev        # development, http://localhost:8765
npm run build && npm start   # production
```

## Data

Stored in local MongoDB (`mongodb://127.0.0.1:27017`, database `choir_care`) — same database the old Python app used, so
existing data carries over. Locally nothing goes online. On an empty database the app loads `seed.json`.

Environment variables (optional, see `.env.example`): `CHOIR_MONGO_URI`, `CHOIR_DB`.

Back up from **Settings › Full backup**; restore from **Settings › Restore from backup**.

## Deploying to Vercel

1. Import the GitHub repo in Vercel (framework: Next.js, no build settings to change).
2. **Storage › Create Database › MongoDB Atlas** (free tier is plenty) and connect it to the project.
   Set its **Custom Prefix** to `MONGODB`, so it adds `MONGODB_URL`. Or create a cluster at mongodb.com/atlas yourself and add `CHOIR_MONGO_URI`.
   Atlas network access must allow `0.0.0.0/0`, since Vercel's addresses change.
3. Add **`CHOIR_PASSCODE`** (Settings › Environment Variables): a long phrase only the admins know.
   Without it the deployed app refuses to serve anything.
4. Deploy, sign in, then move your data over: locally **Settings › Full backup**, then on the live app
   **Settings › Restore from backup**.

Sign out from **Settings › Sign out**. Changing `CHOIR_PASSCODE` signs every device out.

## Using it

- **Care Tuesday**: pick the date › Create draft groups › reshuffle/move until happy › **Save groups for the week** (locks them) › copy each group to WhatsApp, record outcomes and notes.
- **Events**: create with a name, venue and date › click ticks › pick "Tick list" or "Attendance" › Copy for WhatsApp.
- **Rehearsals & check-in**: **Start rehearsal** (Overview or Events) creates today's rehearsal at the rehearsal venue
  (Settings › Choir details) and shows a full-screen QR. Members scan it, find their name and tap once; their phone
  remembers them next time. The QR's link changes every 30 seconds, so screenshots and saved links stop working within a
  minute, and the pass a phone gets after scanning only works on that phone. Someone can check in a friend on their phone;
  those show with a **\*** and a "to review" banner so an admin can Keep or Remove them. People not on the list check in as
  visitors (name + phone); add them to People from the event page. **End check-in** (on the QR screen or event page) stops
  the code and can mark everyone else absent; **Reopen check-in** undoes the stop. Admins can always tick by hand.
- **People**: add choristers/volunteers, set voice part, status, leader/caller, date of birth (Overview lists the next
  30 days of birthdays). Click the round picture at the top of someone's page to add a photo; it's cropped to a square,
  shrunk to a few KB and kept in the database (included in backups).
  Everyone has **labels** (Chorister, AEJ Volunteers, or your own; Settings › Labels). A volunteer who joins the choir keeps
  the AEJ Volunteers label and gets Chorister too.
- **Activity**: every change made in the app is logged (who was added, calls logged, ticks, locks…).
  Status "On hold" or "Inactive" keeps someone off call lists and new events.

## Tips

- Press **⌘K** (or **/**) anywhere to search people, weeks and events, or jump to an action.
- On Care Tuesday, tap an outcome chip to record a call (tap again to clear); the eye icon previews the WhatsApp message.
- Phones get a bottom tab bar; tap a phone number to call.
- Light / dark / system theme: switch at the bottom of the sidebar, in Settings, or the moon button on phones.

## Layout

- `app/api/state` – everything the UI needs in one GET
- `app/api/[...action]` – POST actions (`people/save`, `sessions/create`, `entries/update`, `restore`, …)
- `app/api/export/[kind]`, `app/api/backup` – CSV / JSON downloads
- `lib/server/` – MongoDB access and business logic (randomizer, exports)
- `app/*/page.tsx`, `components/` – the UI (`components/ui.tsx` is the component kit; theme tokens live in `app/globals.css`)

The original Python version is kept in `legacy/`.
