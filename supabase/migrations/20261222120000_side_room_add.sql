-- 친가·외가 방에서 나간 사람은, 그 방에 남아 있는 사람이 초대하면 다시 들어옴 (지우지 않고 표시만 바꿈)
create or replace function public.side_room_add(p_room text, p_phones text[]) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if p_room is null or p_room not in ('paternal','maternal') then raise exception 'bad_room'; end if;
  if not coalesce(in_room(p_room), false) then raise exception '이 대화방에 있는 사람만 초대할 수 있어요'; end if;
  update side_room_out set is_out = false, updated_at = now()
   where family_id = my_family() and room = p_room and is_out and phone = any(coalesce(p_phones, '{}'));
end $$;
revoke all on function public.side_room_add(text, text[]) from public, anon;
grant execute on function public.side_room_add(text, text[]) to authenticated;
