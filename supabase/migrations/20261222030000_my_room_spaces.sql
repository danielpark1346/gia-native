-- 섞인 단체방: 방에 있는 '다른 스페이스에서 초대한 사람'의 스페이스 이름 (대화 목록 꼬리표용). 읽기 전용.
create or replace function public.my_room_spaces()
returns table(room text, family_id uuid, space_name text)
language sql stable security definer set search_path to 'public' as $$
  select distinct on (cr.id) cr.id, f.id, coalesce(nullif(f.baby_first, ''), f.baby_name)
  from chat_rooms cr
  join chat_room_members me on me.room = cr.id and me.phone = my_phone()
  join chat_room_members o on o.room = cr.id and o.phone <> me.phone
  join members hm on hm.phone = o.phone and hm.role = 'parent' and hm.family_id <> cr.family_id
  join families f on f.id = hm.family_id
  where cr.family_id = my_family()
    and coalesce((select x.chon from members x where x.family_id = cr.family_id and x.phone = o.phone limit 1),
                 (select i.chon from invites i where i.family_id = cr.family_id and i.phone = o.phone limit 1), 99) >= 99
  order by cr.id, o.added_at;
$$;
revoke all on function public.my_room_spaces() from public, anon;
grant execute on function public.my_room_spaces() to authenticated;
