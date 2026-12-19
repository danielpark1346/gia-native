create or replace function public.family_room_leave() returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_member() then raise exception 'forbidden'; end if;
  if is_parent() then raise exception '엄마·아빠는 가족 대화방을 나갈 수 없어요'; end if;
  insert into family_room_out(phone, by_self) values (my_phone(), true)
  on conflict (phone) do update set by_self = true, removed_at = now();
end $$;
