create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check (category in ('suggestion', 'bug')),
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists feedback_user_created_idx on public.feedback (user_id, created_at desc);
create index if not exists feedback_status_created_idx on public.feedback (status, created_at desc);

drop trigger if exists feedback_set_updated_at on public.feedback;
create trigger feedback_set_updated_at before update on public.feedback
for each row execute function public.set_updated_at();

alter table public.feedback enable row level security;

drop policy if exists "Users create own feedback" on public.feedback;
create policy "Users create own feedback" on public.feedback for insert to authenticated
with check (user_id = auth.uid());

drop policy if exists "Users read own feedback" on public.feedback;
create policy "Users read own feedback" on public.feedback for select to authenticated
using (user_id = auth.uid() or public.is_admin());

drop policy if exists "Users delete own feedback" on public.feedback;
create policy "Users delete own feedback" on public.feedback for delete to authenticated
using (user_id = auth.uid());

drop policy if exists "Admins update feedback" on public.feedback;
create policy "Admins update feedback" on public.feedback for update to authenticated
using (public.is_admin()) with check (public.is_admin());

grant select, insert, delete, update on public.feedback to authenticated;

drop policy if exists "Users delete own notifications" on public.notifications;
create policy "Users delete own notifications" on public.notifications for delete to authenticated
using (user_id = auth.uid());

grant delete on public.notifications to authenticated;

create index if not exists notifications_read_created_idx
on public.notifications (created_at)
where read;

select 'cleanup and feedback ready' as status;
