drop policy if exists "Avatar owners can upload" on storage.objects;
drop policy if exists "Avatar owners can update" on storage.objects;
drop policy if exists "Avatar owners can delete" on storage.objects;

drop policy if exists "Authenticated users can view avatars" on storage.objects;
create policy "Authenticated users can view avatars"
on storage.objects for select to authenticated
using (bucket_id = 'avatars');

create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_created_idx
on public.admin_audit_log (created_at desc);

create index if not exists admin_audit_action_idx
on public.admin_audit_log (action, created_at desc);

alter table public.admin_audit_log enable row level security;

drop policy if exists "Admins read audit log" on public.admin_audit_log;
create policy "Admins read audit log" on public.admin_audit_log for select to authenticated
using (public.is_admin());

grant select on public.admin_audit_log to authenticated;

create or replace function public.admin_record_audit(
  p_action text,
  p_target_type text,
  p_target_id text,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  entry_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;

  insert into public.admin_audit_log (admin_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_metadata, '{}'::jsonb))
  returning id into entry_id;

  return entry_id;
end;
$$;

revoke all on function public.admin_record_audit(text, text, text, jsonb) from public, anon;
grant execute on function public.admin_record_audit(text, text, text, jsonb) to authenticated;

create or replace function public.prune_stale_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  notifications_deleted integer;
  sessions_deleted integer;
  receipts_deleted integer;
begin
  delete from public.notifications
  where read and created_at < now() - interval '30 days';
  get diagnostics notifications_deleted = row_count;

  delete from public.timer_sessions
  where ended_at < now() - interval '365 days';
  get diagnostics sessions_deleted = row_count;

  delete from public.operation_receipts
  where created_at < now() - interval '30 days';
  get diagnostics receipts_deleted = row_count;

  return jsonb_build_object(
    'notifications', notifications_deleted,
    'sessions', sessions_deleted,
    'receipts', receipts_deleted,
    'prunedAt', now()
  );
end;
$$;

create or replace function public.admin_prune_stale_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  return public.prune_stale_data();
end;
$$;

revoke all on function public.prune_stale_data() from public, anon, authenticated;
revoke all on function public.admin_prune_stale_data() from public, anon;
grant execute on function public.admin_prune_stale_data() to authenticated;

create index if not exists operation_receipts_created_idx
on public.operation_receipts (created_at);

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
    exception when others then
      raise notice 'pg_cron is not available: %', sqlerrm;
    end;
  end if;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'habit-tracker-retention') then
      perform cron.unschedule('habit-tracker-retention');
    end if;
    perform cron.schedule(
      'habit-tracker-retention',
      '17 3 * * *',
      'select public.prune_stale_data()'
    );
  end if;
exception when others then
  raise notice 'Retention scheduling skipped: %', sqlerrm;
end;
$$;

select 'hardening ready' as status;
