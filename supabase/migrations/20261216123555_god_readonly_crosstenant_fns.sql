-- god이면 모든 가족의 게시물/방을 볼 수 있게 우회 (쓰기는 별도 restrictive 정책이 막음)
create or replace function public.can_see_post(p_post uuid)
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select is_god() or exists (select 1 from posts where id = p_post and family_id = my_family() and (
    is_god() or created_by = auth.uid()
    or (cardinality(allow_phones) > 0 and my_phone() = any(allow_phones))
    or (cardinality(allow_phones) = 0 and (
         is_parent()
         or (max_chon >= coalesce(my_chon(), 1000) and (vis_side is null or my_side() = 'B' or my_side() = vis_side))
    ))
  ));
$function$;

create or replace function public.in_room(p_room text)
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select is_god() or (is_member() and (
    (p_room = 'family' and not exists (select 1 from family_room_out where phone = my_phone() and family_id = my_family()))
    or (p_room = 'paternal' and (is_parent() or my_side() in ('P','B')))
    or (p_room = 'maternal' and (is_parent() or my_side() in ('M','B')))
    or (p_room like 'dm:%' and my_phone() = any(string_to_array(substr(p_room, 4), '-')))
    or (p_room like 'r:%' and exists (select 1 from chat_room_members where room = p_room and phone = my_phone()))));
$function$;

-- god이면 모든 가족 정보 조회 가능 (스페이스 전환기에서 이름 표시 등)
alter policy families_select on public.families using (id = my_family() or is_god());
