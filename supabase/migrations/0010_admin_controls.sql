create or replace function public.admin_delete_user(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  target_role text;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'An administrator cannot delete their own account';
  end if;

  select p.role into target_role
  from public.profiles p
  where p.id = p_user_id;

  if target_role is null then
    return false;
  end if;

  if target_role = 'admin' then
    raise exception 'Administrator accounts cannot be deleted';
  end if;

  delete from auth.users where id = p_user_id;
  return found;
end;
$$;

create or replace function public.admin_promote_user(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  target_role text;
  target_active boolean;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;

  select p.role, p.is_active into target_role, target_active
  from public.profiles p
  where p.id = p_user_id;

  if target_role is null then
    return 'not_found';
  end if;

  if not target_active then
    return 'inactive';
  end if;

  if target_role = 'admin' then
    return 'already_admin';
  end if;

  update public.profiles
  set role = 'admin',
      account_deletion_requested_at = null,
      updated_at = now()
  where id = p_user_id;

  insert into public.notifications (user_id, type, title, body)
  values (
    p_user_id,
    'admin',
    'Administrator access granted',
    'You can now manage accounts, feedback and badges.'
  );

  return 'promoted';
end;
$$;

create or replace function public.admin_search_accounts(p_search text)
returns table (id uuid, email text, full_name text, role text, is_active boolean)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;

  return query
  select p.id, p.email, p.full_name, p.role, p.is_active
  from public.profiles p
  where p.email ilike '%' || coalesce(p_search, '') || '%'
     or p.full_name ilike '%' || coalesce(p_search, '') || '%'
  order by p.role desc, p.email
  limit 10;
end;
$$;

revoke all on function public.admin_delete_user(uuid) from public, anon;
revoke all on function public.admin_promote_user(uuid) from public, anon;
revoke all on function public.admin_search_accounts(text) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;
grant execute on function public.admin_promote_user(uuid) to authenticated;
grant execute on function public.admin_search_accounts(text) to authenticated;

select 'admin controls ready' as status;
