create or replace function public.in_room(p_room text)
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select is_god() or (is_member() and (
    (p_room = 'family' and my_chon() <= 1 and not exists (select 1 from family_room_out where phone = my_phone() and family_id = my_family()))
    or (p_room = 'paternal' and my_chon() <= 1 and (is_parent() or my_side() in ('P','B')))
    or (p_room = 'maternal' and my_chon() <= 1 and (is_parent() or my_side() in ('M','B')))
    or (p_room like 'dm:%' and my_phone() = any(string_to_array(substr(p_room, 4), '-')))
    or (p_room like 'r:%' and exists (select 1 from chat_room_members where room = p_room and phone = my_phone()))));
$function$;
