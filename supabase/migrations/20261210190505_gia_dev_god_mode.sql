create table if not exists public.dev_state (phone text primary key, god boolean not null default false, updated_at timestamptz default now());
alter table public.dev_state enable row level security;
grant all on public.dev_state to service_role;

create or replace function public.is_god() returns boolean language sql stable security definer set search_path to 'public' as $$
  select is_member() and my_phone() = '<PHONE>' and exists (select 1 from dev_state where phone = '<PHONE>' and god);
$$;
create or replace function public.set_god(p_on boolean) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_member() or my_phone() <> '<PHONE>' then raise exception 'forbidden'; end if;
  insert into dev_state(phone, god, updated_at) values ('<PHONE>', p_on, now())
  on conflict (phone) do update set god = p_on, updated_at = now();
end $$;
revoke all on function public.set_god(boolean) from public, anon;
grant execute on function public.set_god(boolean), public.is_god() to authenticated;

drop policy logs_select on public.baby_logs;
create policy logs_select on public.baby_logs for select to authenticated using (is_member() and (is_my_uid(created_by) or (max_chon >= 0 and max_chon >= my_chon()) or is_god()));
drop policy logs_update on public.baby_logs;
create policy logs_update on public.baby_logs for update to authenticated
  using ((is_parent() and (kind <> 'note' or is_my_uid(created_by))) or is_god())
  with check ((is_parent() and (kind <> 'note' or is_my_uid(created_by))) or is_god());
drop policy logs_delete on public.baby_logs;
create policy logs_delete on public.baby_logs for delete to authenticated using ((is_parent() and (kind <> 'note' or is_my_uid(created_by))) or is_god());
drop policy comments_update on public.post_comments;
create policy comments_update on public.post_comments for update to authenticated using (is_my_uid(created_by) or is_god()) with check (is_my_uid(created_by) or is_god());
drop policy posts_update on public.posts;
create policy posts_update on public.posts for update to authenticated using (is_parent() or is_my_uid(created_by) or is_god()) with check (is_parent() or is_my_uid(created_by) or is_god());
drop policy posts_delete on public.posts;
create policy posts_delete on public.posts for delete to authenticated using (is_parent() or is_my_uid(created_by) or is_god());
