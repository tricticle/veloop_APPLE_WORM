# APPLE WORM ADVENTURE — VELoop Full Stack Platform

A responsive, server-authoritative browser puzzle game and rewarded-ad economy platform built with Next.js App Router, React, TypeScript, Tailwind CSS, Drizzle ORM, Neon Postgres, Better Auth, and offline PWA support.

## Core Features & Level Design

- **50 Campaign Trails + 5 Velocity Vault Showcase Levels (55 Total)**:
  - Levels 1–20 are handcrafted puzzles (`lib/game/levels-handcrafted.ts`), Levels 21–50 span distinct mechanic archetypes (`lib/game/levels.ts`), and Levels 51–55 showcase advanced puzzles (`lib/game/levels-bonus.ts`).
  - **Daily Challenge (`/game/daily`)**: Deterministic daily seed puzzle with bonus acorns and daily streak tracking.
  - **Dual-Path Grading**: Every level has a **3★ optimal route** and a **1★ safe fallback route**.
- **Apple Varieties**:
  - **Red Apple**: Grows worm +1 and unlocks the portal.
  - **Golden Apple**: Bonus +50/+150 pts, bonus acorns on first clear, required for 3★ mastery.
  - **Chrono (Time) Apple**: +2 bonus moves and +12s on timed puzzles.
  - **Mystery Apple**: Grants a Safe Move Shield charge or +100 bonus points.
  - **Mega Apple**: Grows worm +2 segments at once.
- **Deterministic Obstacles & Mechanics**:
  - Keys & color-coded gates, Switch levers, Pushable Crates + Pressure Plates, One-Way Wind Arches, Paired Warp Stones, Frost Slide Tiles, Fragile Planks, Moving Platforms, Caged Bird Rescues, Pulsing Thorns, and Patrolling Beetles/Hawks.
- **Tactical Boosters & Skins**:
  - Use **Safe Move Shield**, **+5 Extra Moves**, **Trail Clearer**, or Coin/Ad Hints inside runs.
  - Unlock and equip 5 unified worm skins (`emerald`, `golden`, `cobalt`, `berry`, `frost`) in `/wallet`.

## Economy Design

- **Dual Currencies**: **Score** (leaderboard ranking + performance breakdown: Apple points, `+100` Base, `+250` Perfect 3★ No-Undo bonus, Low-Moves Speed bonus, `+50` No-Revive bonus) is strictly separate from **Acorn Coins** (spendable wallet currency).
- **Earning Acorns**: First-clear level rewards (`+25` base, `+15` for 3★, `+10` per Golden Apple), Daily Challenge completions (`+40`), Claimable Achievements, and opt-in Rewarded Video placements (`REVIVE`, `DOUBLE_SCORE`, `DOUBLE_COINS`, `EXTRA_MOVES`, `HINT`, `BOOSTER`, `DAILY_REWARD`).
- **Spending Acorns**: Unlock Worm Skins, buy Tactical Boosters, or purchase Hint reveals in `/wallet` or the in-game Booster Bar.
- **First-Clear Idempotency**: Replaying a level improves best star/score records without duplicating first-clear coin grants.

## Economic Safety Documentation

1. **Zero Client Trust**: Client coin balances and scores are never accepted by the backend. All moves, completions, shop purchases, and ad claims execute inside atomic server transactions (`lib/server/economy-service.ts`, `services/ads/rewardedAdService.ts`).
2. **HMAC-SHA256 Signed Challenge Tokens**: Every rewarded ad request issues a timing-safe signed challenge token binding `{ opportunityId, placement, userId, issuedAt, minWatchMs }` (`services/ads/adProviderAdapter.ts`).
3. **Watch-Duration & Early-Skip Guard**: Skipping early (`skippedEarly: true` or `completed: false`) marks the opportunity `REJECTED` and returns HTTP `400` with zero rewards granted.
4. **Server Rate Limits & Caps**:
   - Cooldown: `minimumSecondsBetweenRewardedAds` (default `30s`)
   - Daily Cap: `dailyRewardedAdCap` (default `12`)
   - Hourly Cap: `hourlyRewardedAdCap` (default `5`)
   - Per-Session Cap: `sessionRewardedAdCap` (default `4`)
   - Per-Level Revive Cap: `maxRevivesPerLevel` (default `1`)
5. **Single-Use Event Idempotency**: Unique constraint and atomic lookup on `adEventId` prevents replay or double-spend exploits (`409 Conflict` on duplicate different event; idempotent replay protection).
6. **Immutable Audit Trail**: Append-only `wallet_transactions`, `reward_transactions`, and `economy_analytics_events` logs enable full reconciliation via `/admin/rewards` and `/admin/analytics`.
7. **Admin Protection**: `/admin/*` endpoints require a server-verified `ADMIN_PASSCODE` (or scrypt-hashed first-run setup passcode) stored in an HTTP-only HMAC cookie; no passcode is ever hardcoded in source.

## Route Map

- `/` — Landing page (`EAT. GROW. SOLVE.`, `PLAY NOW`, Daily Challenge CTA)
- `/dashboard` — Player metrics, streak, and recent runs
- `/levels` — 50 campaign levels + 5 Bonus Velocity Vaults + Daily Challenge
- `/game/[levelId]` — Active puzzle arena (`1–55` and `/game/daily`)
- `/rewards` — Live Reward Center (eligibility, cooldowns, caps, video rewards, audit log)
- `/wallet` — Worm Skins Shop, Boosters Shop, and Wallet Ledger
- `/profile` — Player summary and full 10-column Game History table
- `/leaderboard` — Public opt-in leaderboard with All-Time / Weekly / Monthly tabs
- `/achievements` — Claimable milestone bounties
- `/help` — Apples, obstacles, trails, and economy rules guide
- `/settings` — Audio, safe hint, haptics, leaderboard opt-in, and PWA install
- `/login` & `/register` (and `/sign-in`, `/sign-up`) — Email/password authentication
- `/admin`, `/admin/economy`, `/admin/rewards`, `/admin/analytics` — Passcode-protected Operations Console

## Environment Variables

Copy `.env.example` when configuring locally or deploying:

- `DATABASE_URL` — Neon PostgreSQL connection string (when omitted, preview mode runs cleanly via an isolated in-memory server store)
- `BETTER_AUTH_SECRET` — Random 32+ character secret
- `ADMIN_PASSCODE` — Optional preset passcode for `/admin` (if omitted, `/admin` prompts first-run initialization)
- `AD_PROVIDER_SECRET` — Optional secret for HMAC-SHA256 ad challenge tokens
- `AD_PROVIDER_MODE` — `CONNECTED` or `UNCONFIGURED`
- `VITE_GAME_NAME` / `GAME_NAME` — Application title override

## Testing & Verification

- Type-check: `npx tsc --noEmit`
- Unit & Mechanics Test Suite: compile & run `tests/game.test.ts` with `node --test`
- Production build: `npm run build`
