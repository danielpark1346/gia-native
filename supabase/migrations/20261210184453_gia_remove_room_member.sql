create or replace function public.remove_room_member(p_room text, p_phone text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare creator text;
begin
  if p_room not like 'r:%' or not in_room(p_room) then raise exception 'forbidden'; end if;
  select m.phone into creator from chat_rooms r join members m on m.user_id = r.created_by where r.id = p_room;
  if not (is_parent() or creator = my_phone()) then raise exception '방장 또는 엄마·아빠만 내보낼 수 있어요'; end if;
  if p_phone = my_phone() then raise exception '본인은 나가기를 이용해 주세요'; end if;
  delete from chat_room_members where room = p_room and phone = p_phone;
end $$;
revoke all on function public.remove_room_member(text,text) from public, anon;
grant execute on function public.remove_room_member(text,text) to authenticated;
