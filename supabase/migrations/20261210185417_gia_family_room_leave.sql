alter table public.family_room_out add column if not exists by_self boolean not null default false;

create or replace function public.family_room_leave() returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_member() then raise exception 'forbidden'; end if;
  insert into family_room_out(phone, by_self) values (my_phone(), true)
  on conflict (phone) do update set by_self = true, removed_at = now();
end $$;

create or replace function public.family_room_rejoin() returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from family_room_out where phone = my_phone() and (by_self or is_parent())) then
    raise exception '엄마·아빠가 내보낸 방이라 다시 초대받아야 해요'; end if;
  delete from family_room_out where phone = my_phone();
end $$;

create or replace function public.family_room_remove(p_phone text) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_parent() then raise exception '가족 대화방 관리는 엄마·아빠만 할 수 있어요'; end if;
  if exists (select 1 from members where phone = p_phone and role = 'parent') then raise exception '엄마·아빠는 내보낼 수 없어요'; end if;
  insert into family_room_out(phone, by_self) values (p_phone, false) on conflict (phone) do update set by_self = false, removed_at = now();
end $$;
revoke all on function public.family_room_leave(), public.family_room_rejoin() from public, anon;
grant execute on function public.family_room_leave(), public.family_room_rejoin() to authenticated;
