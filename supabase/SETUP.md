# Supabase setup

These steps apply the Phase 2 and Phase 3 schemas and verify the public configuration. Run them on a machine that can reach your Supabase project.

## 1. Apply the migration

In the Supabase dashboard, open **SQL Editor → New query**, paste the entire contents of `migrations/0001_profiles_and_auth.sql`, and run it. The script is idempotent, so it can be run again safely.

It is safe to run with the project's anon key configured; the SQL editor executes as the database owner.

Verify with:

```sql
select tablename, policyname from pg_policies where tablename = 'profiles';
select proname from pg_proc
where proname in ('is_admin', 'admin_summary', 'handle_new_user', 'guard_profile_privileges');
select count(*) from public.profiles;
```

You should see two policies, four functions and a row count.

## 2. Apply the productivity schema

Run `migrations/0002_productivity.sql` in the same SQL editor. It creates `tasks`, `habits`, `habit_completions` and `timer_sessions`, with indexes and owner-only RLS policies. It is also idempotent.

Verify with:

```sql
select tablename from pg_tables
where schemaname = 'public'
and tablename in ('tasks', 'habits', 'habit_completions', 'timer_sessions');
```

You should see four rows.

## 3. Apply the gamification schema

Run `migrations/0004_gamification.sql` in the same SQL editor. It creates `user_stats`, `badges`, `user_badges` and `notifications`, seeds the badge catalog, and exposes the `leaderboard()` RPC to signed-in users only.

Verify with:

```sql
select tablename from pg_tables
where schemaname = 'public'
and tablename in ('user_stats', 'badges', 'user_badges', 'notifications');
```

You should see four rows. Badges are awarded and stats are recalculated automatically when tasks, habits or focus sessions change. You can also force a sync from **Rewards → Sync progress**.

## 4. Apply the remaining migrations

Run these in order in the same SQL editor:

- `migrations/0005_profile_badges_sync.sql` adds profile fields, visibility, notification preferences, favourite badges, expanded badge rules and sync/version support.
- `migrations/0006_deletion_and_award_fix.sql` makes badge awards idempotent and adds the admin-only account deletion function.
- `migrations/0007_avatar_storage.sql` configures avatar storage and public-profile fields.
- `migrations/0008_cleanup_and_feedback.sql` creates the user feedback table, adds notification delete policies and indexes the notification cleanup query.
- `migrations/0009_hardening.sql` removes avatar write policies, adds the admin audit log, and schedules retention cleanup with `pg_cron` when the extension is available.
- `migrations/0010_admin_controls.sql` adds administrator promotion, role-aware account search and protection against deleting administrator accounts.

Verify with:

```sql
select tablename from pg_tables
where schemaname = 'public'
and tablename = 'feedback';
```

The application removes read notifications older than 30 days and focus sessions older than one year automatically. Users can also delete notifications, feedback, tasks, habits and focus sessions directly.

## 5. Promote an administrator

Create the account through the app first, then run:

```sql
update public.profiles
set role = 'admin', is_active = true
where email = 'your@email.com';
```

If `is_active` is false, the dashboard shows "Suspended" and every protected API returns `403`.

The privilege guard allows this because the SQL editor has no browser session. A signed-in ordinary user cannot change their own role.

After the first administrator exists, promote other active members from **Admin → Overview → Promote an administrator**. Promotions and any pending deletion request withdrawal are recorded in the audit trail. Administrator accounts cannot request deletion and cannot be deleted from the admin panel.

## 6. Configure Auth URLs

In **Authentication → URL Configuration**:

- Site URL: `http://localhost:5173`
- Redirect URLs:
  - `http://localhost:5173/**`
  - `http://127.0.0.1:5173/**`
  - `https://<your-vercel-domain>/**`

Password recovery links point to `${CLIENT_URL}/reset-password`, where `CLIENT_URL` is the first value in the backend `.env`.

In **Authentication → Providers → Email**, decide whether email confirmation is required. If it is enabled, new users must confirm before signing in; otherwise the app signs them in immediately.

## 7. Verify connectivity

From the `backend` directory:

```bash
npm run check:supabase
```

Expected results:

- `Auth service: 200`
- `Profiles table: 200` (an empty array is correct — RLS hides rows from anon)
- `Admin RPC blocks anon: 401` or `403` (a `404` with `PGRST202` means the migration was not applied)

A DNS or TLS error means the environment cannot reach Supabase; the app will report `Authentication service is unavailable` until connectivity is restored.

## 8. Test the app

```bash
npm run dev   # backend
npm run dev   # frontend, in the other terminal
```

Register, sign in, open `/dashboard`, visit `/rewards`, and open `/admin` with the promoted account. On `/timer`, enter any value from 1 to 240 minutes to use a custom session length. Submit a suggestion or bug from `/feedback` and review it under **Admin → Feedback**. Administrative actions and retention runs appear under **Admin → Audit trail**.

## Later phases

The running service needs `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `DATABASE_URL` using the transaction pooler on port 6543. Migrations use `DIRECT_DATABASE_URL` on the session pooler. Keep these in `backend/.env` only; only the Supabase URL and publishable key may reach `frontend/`.

Retention requires `pg_cron`. The migration enables it when available and skips scheduling safely when the extension is not permitted on the project.
