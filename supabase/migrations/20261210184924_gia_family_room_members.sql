create table if not exists public.family_room_out (phone text primary key, removed_at timestamptz not null default now());
alter table public.family_room_out enable row level security;
create policy fro_select on public.family_room_out for select to authenticated using (is_member());
grant select on public.family_room_out to authenticated;
grant all on public.family_room_out to service_role;

create or replace function public.in_room(p_room text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select is_member() and (
    (p_room = 'family' and not exists (select 1 from family_room_out where phone = my_phone()))
    or (p_room like 'dm:%' and my_phone() = any(string_to_array(substr(p_room, 4), '-')))
    or (p_room like 'r:%' and exists (select 1 from chat_room_members where room = p_room and phone = my_phone())));
$$;

create or replace function public.family_room_remove(p_phone text) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_parent() then raise exception '가족 대화방 관리는 엄마·아빠만 할 수 있어요'; end if;
  if exists (select 1 from members where phone = p_phone and role = 'parent') then raise exception '엄마·아빠는 내보낼 수 없어요'; end if;
  insert into family_room_out(phone) values (p_phone) on conflict do nothing;
end $$;

create or replace function public.family_room_add(p_phones text[]) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_parent() then raise exception '가족 대화방 관리는 엄마·아빠만 할 수 있어요'; end if;
  delete from family_room_out where phone = any(coalesce(p_phones, '{}'));
end $$;
revoke all on function public.family_room_remove(text), public.family_room_add(text[]) from public, anon;
grant execute on function public.family_room_remove(text), public.family_room_add(text[]) to authenticated;
