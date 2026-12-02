# Habit Tracker — Backend API

![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3FCF8E?logo=supabase&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-rate%20limits%20%2B%20sockets-DC382D?logo=redis&logoColor=white)
![Render](https://img.shields.io/badge/Deploy-Render-46E3B7?logo=render&logoColor=white)
![Live](https://img.shields.io/website?url=https%3A%2F%2Fhabit-tracker-backend-jqo5.onrender.com%2Fapi%2Fhealth&label=api)

REST and realtime API for the Habit Tracker productivity platform. It handles authentication, owner-scoped productivity data, server-authoritative gamification, analytics, feedback and administration on top of Supabase Postgres.

- **Live API:** https://habit-tracker-backend-jqo5.onrender.com/api/health
- **Frontend app:** https://habit-tracker-nu-pearl.vercel.app
- **Frontend repository:** https://github.com/CodeJoker24/habit-tracker
- **Project review:** https://github.com/CodeJoker24/habit-tracker/blob/main/PROJECT_REVIEW.md
- **Status:** Deployed and production-ready; every finding in the project review is resolved.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Database and migrations](#database-and-migrations)
- [API reference](#api-reference)
- [Realtime events](#realtime-events)
- [Security model](#security-model)
- [Scripts](#scripts)
- [Deployment](#deployment)

## Features

- **Authentication:** register, login, logout, current session and password reset through Supabase Auth, with server-side token verification on every protected request.
- **Account enforcement:** suspended accounts can sign in but are blocked from productivity routes by middleware.
- **Tasks:** owner-scoped CRUD, status changes, filtering and optimistic version checks.
- **Habits:** owner-scoped CRUD plus idempotent daily completions and streak calculation support.
- **Focus sessions:** create, list, delete one or clear all, with automatic removal of sessions older than 365 days.
- **Analytics:** dashboard aggregation plus weekly, monthly and yearly recaps for tasks, habit check-ins, focus minutes, sessions and badges.
- **Gamification:** server-computed XP, levels and streaks; a database-driven badge engine with 1,100+ seeded definitions; earned badges, notifications and a leaderboard RPC.
- **Notifications:** unread counts, mark one or all as read, delete one or clear all, and automatic pruning of read notifications older than 30 days.
- **Feedback:** authenticated suggestion and bug submissions with per-user history and deletion.
- **Administration:** summary counts, administrator promotion, deletion requests, protected admin accounts, feedback review and badge create/update/award actions, all gated by the database-backed `admin` role.
- **Realtime:** authenticated Socket.IO user rooms for instant XP, badge and notification refresh, shared across instances with the Redis adapter.
- **Operational hardening:** Helmet, CORS allowlist, IP-aware rate limits, Zod validation, idempotency receipts, centralized errors, structured logging and a dependency-aware health endpoint.

## Tech stack

| Layer | Choice |
| --- | --- |
| Runtime | Node.js 20+ with native ES modules |
| HTTP | Express 5 |
| Auth and data | Supabase Auth and PostgREST via `@supabase/supabase-js` |
| Database | Supabase Postgres with row-level security, `pg` for health checks and migrations |
| Realtime | Socket.IO 4 with `@socket.io/redis-adapter` |
| Cache and limits | Redis with `rate-limit-redis` |
| Validation | Zod 4 |
| Security | Helmet, CORS allowlist, `express-rate-limit`, bearer token verification |
| Deployment | Render web service, three instances, Render Key Value |

## Architecture

```text
Browser (Vercel)
    │  HTTPS + bearer token
    ▼
Render web service (3 instances)
    │  Express routes → auth middleware → service layer
    ├── Supabase Auth / PostgREST  →  Postgres with RLS
    ├── Redis  →  shared rate-limit counters + Socket.IO pub/sub
    └── Socket.IO  →  user-scoped rooms
```

Key decisions:

1. **RLS is the data boundary.** Each request builds a Supabase client that carries the caller's access token. Ownership policies in Postgres decide which rows can be read or written, so a compromised service layer cannot silently cross accounts.
2. **Admin is a database role.** `requireRole('admin')` reads the role from the profile loaded on every request. Admin-only database functions additionally re-check `public.is_admin()`.
3. **Gamification is server-authoritative.** XP, badge eligibility, notifications and leaderboard ranks are derived from stored events. Clients cannot submit XP or badge awards.
4. **Writes are idempotent and version-aware.** Mutations may carry `X-Operation-Id` for replay-safe receipts and `X-Base-Version` for optimistic concurrency; stale updates return `409` with the current version.
5. **Realtime state is shared.** Redis backs both the Socket.IO adapter and the rate-limit store so all three Render instances share events and counters. Without `REDIS_URL` the service falls back to in-memory behaviour for single-instance local development.
6. **Retention runs on a schedule.** A daily `pg_cron` job prunes read notifications after 30 days, focus sessions after a year and expired idempotency receipts. Administrators can trigger the same function from the audit tab.
7. **Secrets stay server-side.** Database URLs and server credentials are environment variables. Only the Supabase URL and publishable key are ever exposed to browsers.
8. **Every admin action is auditable.** Deletions, administrator promotions, badge changes, feedback updates and retention runs are written to `admin_audit_log` through a guarded RPC.

## Project structure

```text
src/
├── config/          environment, Supabase clients, pg pool, Redis
├── controllers/     health controller
├── middleware/      auth, CORS, errors, idempotency, rate limits, validation
├── routes/          one router per domain, mounted under /api
├── services/        business logic and Supabase data access
├── sockets/         authenticated Socket.IO setup and emitters
├── utils/           async wrapper, HTTP errors, logger, Zod schemas
├── app.js           Express application assembly
└── server.js        HTTP server, sockets and graceful shutdown
supabase/
├── migrations/      numbered SQL schema, RLS and RPC changes
└── SETUP.md         dashboard checklist and verification steps
scripts/
├── apply-migration.mjs   apply a SQL file with the direct connection
└── check-supabase.mjs    verify Auth, tables, columns and RPC guards
render.yaml          three-instance web service + Key Value blueprint
```

## Getting started

Prerequisites: Node.js 20+, npm and a Supabase project.

```bash
git clone https://github.com/CodeJoker24/habit-tracker-backend.git
cd habit-tracker-backend
npm install
cp .env.example .env
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env`.

The API starts on `http://localhost:5000` by default. Confirm it is healthy:

```bash
curl http://localhost:5000/api/health
```

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "services": { "database": "connected", "redis": "unavailable", "supabase": "configured" }
  }
}
```

Redis is optional locally. Without it, rate limits and Socket.IO use in-memory stores and events will not cross instances.

Next steps:

1. Apply the migrations in order, or run each file with `npm run db:migrate -- supabase/migrations/<file>.sql`.
2. Copy the Supabase project URL, publishable key and pooler connection strings into `.env`.
3. Promote the first account with the SQL in [Database and migrations](#database-and-migrations), then use **Admin → Overview** for later promotions.
4. Start the frontend with `VITE_API_BASE_URL=http://localhost:5000/api` or keep `/api` and use the Vite proxy.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Production | `development` or `production`; production rejects missing required secrets |
| `PORT` | No | Listen port, default `5000` |
| `CLIENT_URL` | Production | Comma-separated browser origins allowed by CORS and Socket.IO |
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_ANON_KEY` | Yes | Publishable/anon key used for Auth and user-scoped data clients |
| `DATABASE_URL` | Production | Supabase transaction pooler string (port `6543`) used by health checks |
| `DIRECT_DATABASE_URL` | Migrations | Session/direct pooler string (port `5432`) used by `npm run db:migrate` |
| `REDIS_URL` | Recommended | Shared Redis for rate limits and Socket.IO; injected by `render.yaml` |
| `RATE_LIMIT_WINDOW_MS` | No | Anonymous rate-limit window, default `900000` |
| `RATE_LIMIT_MAX` | No | Anonymous requests per window, default `100`; Render blueprint uses `300` |
| `RATE_LIMIT_USER_WINDOW_MS` | No | Authenticated rate-limit window, default `60000` |
| `RATE_LIMIT_USER_MAX` | No | Authenticated requests per window, default `120`; Render blueprint uses `180` |
| `LOG_LEVEL` | No | `debug`, `info`, `warn` or `error` |

`DIRECT_DATABASE_URL` is only read by the migration script, so it can be omitted from the running service. Use the session pooler when the direct host is IPv6-only.

## Database and migrations

Apply the files in `supabase/migrations/` in numeric order. Each file is idempotent where practical.

| File | Purpose |
| --- | --- |
| `0001_profiles_and_auth.sql` | Profiles, roles, signup trigger, privilege guard, RLS and `admin_summary()` |
| `0002_productivity.sql` | Tasks, habits, habit completions, timer sessions, indexes and owner RLS |
| `0004_gamification.sql` | Stats, badges, earned badges, notifications, seeded catalogue and `leaderboard()` |
| `0005_profile_badges_sync.sql` | Profile fields, visibility, preferences, favourites, expanded badge rules, versions and public profile RPC |
| `0006_deletion_and_award_fix.sql` | Idempotent badge awards and admin-only account deletion |
| `0007_avatar_storage.sql` | Avatar bucket and public-profile avatar field (display only; uploads retired) |
| `0008_cleanup_and_feedback.sql` | Feedback table and policies, notification delete policy, cleanup index |
| `0009_hardening.sql` | Avatar write-policy removal, admin audit log, retention functions and `pg_cron` schedule |
| `0010_admin_controls.sql` | Administrator promotion, protected admin accounts and role-aware account search |

Apply a single migration with the direct connection:

```bash
npm run db:migrate -- supabase/migrations/0010_admin_controls.sql
```

Or paste the SQL into the Supabase SQL editor. Verify the project shape with:

```bash
npm run check:supabase
```

Promote and activate an administrator directly in SQL for the initial account:

```sql
update public.profiles
set role = 'admin', is_active = true
where email = 'you@example.com';
```

After that, administrators can promote other active accounts from **Admin → Overview**. Administrator accounts cannot request deletion and cannot be deleted from the admin panel.

In Supabase Auth, set the Site URL to the production frontend and add its `/reset-password` route to the redirect allowlist.

## API reference

All responses use a `{ "success": boolean, "data"?: unknown, "message"?: string }` envelope. Protected routes expect `Authorization: Bearer <supabase-access-token>`.

### Public

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness: process status, uptime, instance ID and dependency state |
| `GET` | `/api/health/ready` | Readiness: `200` when Postgres is reachable, `503` when it is not |
| `POST` | `/api/auth/register` | Create an account |
| `POST` | `/api/auth/login` | Sign in and return a Supabase session |
| `POST` | `/api/auth/forgot-password` | Send a password-reset email |

### Authenticated

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/auth/logout` | Revoke the current session |
| `GET` | `/api/auth/me` | Current user and profile |
| `POST` | `/api/auth/reset-password` | Set a new password for the signed-in user |
| `GET` | `/api/tasks` | List tasks with filters and cursor pagination |
| `GET` | `/api/tasks/:id` | Read one task |
| `POST` | `/api/tasks` | Create a task |
| `PUT` | `/api/tasks/:id` | Update a task |
| `PATCH` | `/api/tasks/:id/status` | Change task status |
| `DELETE` | `/api/tasks/:id` | Delete a task |
| `GET` | `/api/habits` | List habits |
| `GET` | `/api/habits/completions` | List completions for a date range |
| `GET` | `/api/habits/:id` | Read one habit |
| `POST` | `/api/habits` | Create a habit |
| `PUT` | `/api/habits/:id` | Update a habit |
| `DELETE` | `/api/habits/:id` | Delete a habit |
| `POST` | `/api/habits/completions` | Add a daily completion |
| `DELETE` | `/api/habits/completions` | Remove a daily completion |
| `GET` | `/api/timer/sessions` | List sessions with cursor pagination |
| `POST` | `/api/timer/sessions` | Save a completed focus session |
| `DELETE` | `/api/timer/sessions` | Clear all sessions |
| `DELETE` | `/api/timer/sessions/:id` | Delete one session |
| `GET` | `/api/analytics/overview` | Metrics, series and recaps over the trailing 365 days |
| `GET` | `/api/gamification/overview` | XP, level, badges, notifications and leaderboard |
| `POST` | `/api/gamification/recompute` | Recalculate stats and award eligible badges |
| `PATCH` | `/api/gamification/notifications/:id/read` | Mark one notification read |
| `POST` | `/api/gamification/notifications/read-all` | Mark all notifications read |
| `DELETE` | `/api/gamification/notifications/:id` | Delete one notification |
| `DELETE` | `/api/gamification/notifications` | Clear all notifications |
| `GET` | `/api/profile` | Read the signed-in profile |
| `GET` | `/api/profile/overview` | Profile, stats and earned badges |
| `GET` | `/api/profile/public/:username` | Read a public profile |
| `PUT` | `/api/profile` | Update profile fields and preferences |
| `POST` | `/api/profile/deletion-request` | Request account deletion |
| `GET` | `/api/feedback` | List your feedback with cursor pagination |
| `POST` | `/api/feedback` | Submit a suggestion or bug report |
| `DELETE` | `/api/feedback/:id` | Delete your feedback |

List endpoints accept `limit` (capped per resource), `cursor` and `paginated=true`. With `paginated=true` the response is `{ items, nextCursor }`; otherwise the legacy array shape is preserved and the cursor is also returned as `X-Next-Cursor`.

### Admin

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/admin/summary` | User and activity counts |
| `GET` | `/api/admin/deletion-requests` | Accounts awaiting deletion |
| `GET` | `/api/admin/users` | Search accounts with role and active state |
| `POST` | `/api/admin/users/:id/promote` | Promote an active account to administrator |
| `DELETE` | `/api/admin/users/:id` | Delete a non-administrator account and its data |
| `GET` | `/api/admin/feedback` | List all feedback with author details |
| `PATCH` | `/api/admin/feedback/:id` | Set feedback status to `open` or `resolved` |
| `GET` | `/api/admin/audit` | Read the admin audit trail |
| `POST` | `/api/admin/maintenance/prune` | Run the retention cleanup immediately |
| `GET` | `/api/badges` | List the badge catalogue |
| `GET` | `/api/badges/users` | Search members |
| `POST` | `/api/badges` | Create a badge |
| `PUT` | `/api/badges/:id` | Update a badge |
| `POST` | `/api/badges/:id/award` | Award a badge to a member |

Mutation routes through the idempotency middleware accept optional `X-Operation-Id` and `X-Base-Version` headers.

## Realtime events

Clients connect to Socket.IO with `auth: { token }` and the `websocket` transport. The server validates the token, loads the profile, rejects suspended accounts and joins the socket to `user:<id>`.

| Event | Direction | Meaning |
| --- | --- | --- |
| `notification:new` | Server → client | A badge or level notification was created |
| `gamification:updated` | Server → client | XP, badges or leaderboard data changed |

## Security model

- Supabase access tokens are verified server-side with `getUser()` before any protected handler runs.
- Profile lookups and all data reads run through a user-scoped client so Postgres RLS enforces ownership.
- The `admin` role is assigned in the database and re-checked by middleware and by `SECURITY DEFINER` functions.
- Administrator accounts cannot submit deletion requests, and an administrator cannot delete their own account or another administrator from the panel.
- Suspended accounts (`is_active = false`) cannot call productivity, gamification, profile or feedback routes.
- Every body is validated with Zod, and unknown fields are stripped before it reaches a service.
- Helmet sets security headers, CORS uses an explicit origin allowlist and both anonymous and per-user rate limits are Redis-backed in production. Localhost origins are only added outside production.
- Idempotency receipts are awaited before a successful response leaves the process, and version checks prevent silent overwrites from offline clients.
- Avatar storage policies are read-only; uploads remain retired while existing images still render.
- Administrative actions are recorded in `admin_audit_log`, and the retention function is only callable by an administrator or the scheduler.
- Secrets are read from the environment only. The publishable key may reach the browser; database URLs and server credentials must not.

If a secret is exposed, rotate it in Supabase and update the Render environment variables. Deleting the value from chat history is not enough.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start with Nodemon |
| `npm start` | Start the server |
| `npm run lint` | Cross-platform syntax check for source, scripts and tests |
| `npm test` | Run the `node:test` unit suite |
| `npm run check` | Run lint and tests together |
| `npm run check:supabase` | Verify Auth, required tables/columns and RPC guards, with retries |
| `npm run db:migrate -- <file>` | Apply one SQL migration with `DIRECT_DATABASE_URL` |

GitHub Actions runs `npm ci`, `npm run lint` and `npm test` on every push and pull request.

## Deployment

`render.yaml` describes the production topology:

- one Node web service built with `npm install` and started with `npm start`
- `numInstances: 3`, with Render distributing traffic across instances
- health checks on `/api/health`
- a Render Key Value instance named `habit-tracker-redis` injected as `REDIS_URL`
- secret values marked `sync: false` so they are supplied in the Render dashboard

Checklist:

1. Create the Render blueprint from the repository root.
2. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `DATABASE_URL` and `DIRECT_DATABASE_URL`.
3. Set `CLIENT_URL` to the Vercel domain only, for example `https://habit-tracker-nu-pearl.vercel.app`.
4. Confirm the Key Value instance is in the same region and its connection string is wired to `REDIS_URL`.
5. Keep the Socket.IO client on the `websocket` transport so sticky sessions are unnecessary.
6. Apply migrations with the direct/session connection, never the transaction pooler.

The frontend in the sibling repository deploys to Vercel and points `VITE_API_BASE_URL` at this API.

## Related

- Frontend app and repository: https://github.com/CodeJoker24/habit-tracker
- Live frontend: https://habit-tracker-nu-pearl.vercel.app
- Supabase setup guide: [`supabase/SETUP.md`](supabase/SETUP.md)
- Project review: https://github.com/CodeJoker24/habit-tracker/blob/main/PROJECT_REVIEW.md
