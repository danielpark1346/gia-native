-- 알림 묶기(카톡처럼): 받는 사람마다 그 방에서 안 읽은 메시지 수 (최대 999). 알림 서버(서비스 키)만 호출
create or replace function public.room_unread_for(p_uids uuid[], p_room text, p_family uuid)
returns table(uid uuid, cnt int) language sql stable security definer set search_path to 'public' as $f$
  select u, (select count(*)::int from (
      select 1 from messages m
      where m.family_id = p_family and m.room = p_room
        and m.id > coalesce((select max(r.last_read_id) from chat_reads r where r.user_id = u and r.room = p_room and r.family_id = p_family), 0)
        and m.created_by is distinct from u
      limit 999) x)
  from unnest(p_uids) u;
$f$;
revoke all on function public.room_unread_for(uuid[], text, uuid) from public, anon, authenticated;
grant execute on function public.room_unread_for(uuid[], text, uuid) to service_role;
