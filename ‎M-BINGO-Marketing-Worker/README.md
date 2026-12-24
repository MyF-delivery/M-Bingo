# M-BINGO Telegram Marketing Worker

A separate Node.js worker for scheduled M-BINGO promotions using an authorized personal Telegram account. It shares PostgreSQL with M-BINGO but creates only `marketing_*` tables. It does not modify the game, wallet, registration, or bot tables.

## Safety defaults

- Marketing starts **paused** (`marketing_settings.enabled=false`).
- Group/channel discovery does not approve destinations.
- Only destinations manually approved and enabled in `marketing_destinations` can receive posts.
- No automatic group joining, contact invitations, or unsolicited direct messages.
- No repeated retry loop after Telegram errors.
- Default schedule: 09:00, 15:00, 21:00 Africa/Addis_Ababa.
- Default global cap: 20 successful posts per day; per-destination cooldown: 6 hours.
- Telegram posting rights and each destination's rules still apply. Approve only places where you are authorized to post and promotion is permitted.

## 1. Apply database migration

Run `migrations/001_marketing.sql` against the same PostgreSQL database used by M-BINGO. It creates only separate marketing tables.

## 2. Deploy as a separate Render Background Worker

Create a new **Web Service** (do not replace the existing web service or bot service). Connect the repository containing this folder. Build command:

```bash
npm install
```

Start command:

```bash
npm start
```

Set these environment variables privately in Render:

- `DATABASE_URL` — existing PostgreSQL connection string
- `PGSSL=true`
- `TELEGRAM_API_ID`
- `TELEGRAM_API_HASH`
- `TELEGRAM_SESSION`
- `MARKETING_ENABLED=false`
- `MARKETING_TIMEZONE=Africa/Addis_Ababa`
- `MARKETING_SCHEDULE=0 9,15,21 * * *`
- `GLOBAL_DAILY_LIMIT=20`
- `DESTINATION_COOLDOWN_HOURS=6`

Never paste Telegram credentials or session strings into chat, source control, or screenshots. Keep the Telegram session private and persistent. If the hosting platform restarts and the session is invalidated, authenticate again using a secure local process; do not share login codes here.

## 3. Discover and approve destinations

Run the CLI commands from the worker project environment (Render Shell, or locally with the same private environment variables):

```bash
npm run discover
npm run list
npm run approve -- 12
```

Replace `12` with the destination ID shown by `npm run list`. Approval is per destination. Check its rules and your posting permissions first.

## 4. Resume or pause

```bash
npm run resume
npm run pause
```

The database pause flag is checked before every scheduled run. `MARKETING_ENABLED=true` at startup can enable it; keep it false unless you intend to resume.

## 5. Monitor

Review `marketing_posts` for sent/failed records and `marketing_destinations.last_posted_at` for posting history. Telegram may reject a post if the account lacks permission, the group restricts advertising, or rate limits apply. Failed posts are recorded and not aggressively retried.

## Important source integration note

This worker is deliberately separate from the existing `bot.js` and `app.js`. Do not wire its personal-account DM/invite methods into the production bot. The provided `telegram-user-inviter.js` exposes `sendDM`, `sendManyDMs`, and `inviteToGroup`; this worker does not call those methods.


## Web Service deployment
This version includes a small HTTP health server for Render:
- `GET /health` returns service status.
- `GET /ready` checks PostgreSQL connectivity.
- The scheduler continues running in the same Node.js process.
- Render's `PORT` environment variable is used automatically.

Create a separate Render **Web Service**, with build command `npm install`, start command `npm start`, and health check path `/health`. Do not replace the existing M-BINGO backend.
