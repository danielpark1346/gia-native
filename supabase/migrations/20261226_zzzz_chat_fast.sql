-- 채팅 쪽 세 가지 빠르게 (보이는 범위는 그대로: 가족 전원 × 모든 방·사진으로 바꾸기 전후가 같은지 확인하고 적용)
--  1) 방에 있는지(in_room)·대화 상태(chat_status)를 부를 때마다 "나는 누구인가"를 여러 번 다시 찾던 것을, 한 요청 안에서는 한 번만 찾아 둠(private.me_ctx)
--  2) 메시지·읽음 표시: 내가 들어가 있는 방 목록을 한 번만 구해서(chat_rooms_mark) 그 방의 줄은 바로 통과. 나머지 줄은 예전 규칙 그대로 확인
--  3) 사진 볼 권한(can_see_photos): 사진마다 따로 부르지 않고 한 번에 확인
CREATE OR REPLACE FUNCTION private.me_ctx()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare k text := md5(coalesce(current_setting('request.jwt.claims', true), '') || '|' || coalesce(current_setting('request.headers', true), ''));
  c text := current_setting('gia.me', true); j jsonb;
begin
  if c is not null and c <> '' then j := c::jsonb; if j ->> 'k' = k then return j; end if; end if;
  j := jsonb_build_object('k', k, 'god', is_god(), 'mem', is_member(), 'chon', my_chon(), 'ph', my_phone(), 'fam', my_family(), 'par', is_parent(), 'side', my_side());
  perform set_config('gia.me', j::text, true);
  return j;
end $function$
;

CREATE OR REPLACE FUNCTION public.in_room(p_room text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  declare m jsonb := private.me_ctx();
  begin
    return (m ->> 'god')::boolean or ((m ->> 'mem')::boolean and (
      (p_room = 'family' and (m ->> 'chon')::int <= 1 and not exists (select 1 from family_room_out where phone = m ->> 'ph' and family_id = (m ->> 'fam')::uuid))
      or (p_room in ('paternal','maternal') and (m ->> 'chon')::int <= 1 and ((m ->> 'par')::boolean or (m ->> 'side') in (case p_room when 'paternal' then 'P' else 'M' end, 'B'))
          and not exists (select 1 from side_room_out o where o.family_id = (m ->> 'fam')::uuid and o.phone = m ->> 'ph' and o.room = p_room and o.is_out))
      or (p_room like 'dm:%' and (m ->> 'ph') = any(string_to_array(substr(p_room, 4), '-')))
      or (p_room like 'r:%' and exists (select 1 from chat_room_members where room = p_room and phone = m ->> 'ph'))));
  end $function$
;

CREATE OR REPLACE FUNCTION public.chat_status(p_room text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  declare m jsonb;
  begin
    if p_room is null or (p_room not like 'dm:%' and p_room not like 'r:%') then return 'accepted'; end if;
    m := private.me_ctx();
    return coalesce((select c.status from chat_consents c where c.family_id = (m ->> 'fam')::uuid and c.room = p_room and c.phone = m ->> 'ph'), 'accepted');
  end $function$
;

CREATE OR REPLACE FUNCTION public.chat_can_read(p_room text, p_id bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  declare s text := chat_status(p_room);
  begin
    if s = 'accepted' then return true; end if;
    if s = 'pending' then return p_id = (select min(m.id) from messages m where m.family_id = (private.me_ctx() ->> 'fam')::uuid and m.room = p_room); end if;
    return false;
  end $function$
;

CREATE OR REPLACE FUNCTION public.chat_rooms_mark()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with recursive f as (select my_family() fid),
  r as ((select m.room from messages m, f where m.family_id = f.fid order by m.room limit 1)
        union all select (select m.room from messages m, f where m.family_id = f.fid and m.room > r.room order by m.room limit 1) from r where r.room is not null),
  k as (select room from r where room is not null union select c.room from chat_reads c, f where c.family_id = f.fid),
  v as (select room from k where in_room(room) is true)
  select coalesce(array_agg(case when chat_status(room) = 'accepted' then '+' else '~' end || room), '{}') from v $function$
;

CREATE OR REPLACE FUNCTION public.can_see_photos(p_paths text[])
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as materialized (select auth.uid() uid, is_member() mem, my_family() fam, is_god() god, is_parent() par, my_phone() ph, my_chon() chon, my_side() side, is_friend() fr)
  select coalesce(array_agg(u.p order by u.o), '{}') from unnest(p_paths[1:500]) with ordinality u(p, o), me
  where me.uid is not null and (
    (me.mem and split_part(u.p, '/', 1) = me.uid::text)
    or (me.mem and exists (select 1 from members where avatar_path = u.p and family_id = me.fam))
    or exists (select 1 from messages m where (m.media_path = u.p or m.media_poster = u.p)
               and m.family_id = me.fam and in_room(m.room) and chat_status(m.room) = 'accepted')
    or exists (select 1 from post_photos ph join posts p on p.id = ph.post_id
               where (ph.path = u.p or ph.poster = u.p) and p.family_id = me.fam
                 and (me.god or p.created_by = me.uid or me.par
                   or (cardinality(p.allow_phones) > 0 and me.ph = any(p.allow_phones))
                   or (cardinality(p.allow_phones) = 0
                       and p.max_chon >= coalesce(me.chon, 1000)
                       and (p.vis_side is null or me.side = 'B' or me.side = p.vis_side))))
    or exists (select 1 from stories s where (s.media_path = u.p or s.media_poster = u.p)
               and s.family_id = me.fam
               and (me.god or s.created_by = me.uid or me.par
                 or (s.max_chon >= coalesce(me.chon, 1000)
                     and (s.vis_side is null or me.side = 'B' or me.side = s.vis_side))))
    or exists (select 1 from sticker_packs k where k.paths @> array[u.p] and not k.hidden and not k.gift and k.created_by = me.uid)
    or exists (select 1 from sticker_packs k join members m on m.family_id = k.family_id and m.user_id = me.uid
               where k.paths @> array[u.p] and not k.hidden and ((not k.space_hidden and not k.owner_hidden) or (m.role = 'parent' and (k.gift or not k.owner_hidden))) and (k.gift or exists (select 1 from members o where o.family_id = k.family_id and o.user_id = k.created_by)) and sticker_use_ok(k.share, case when k.gift then null else k.created_by end, k.family_id, m.role, m.chon))
    or exists (select 1 from post_comments c where c.sticker = u.p and c.family_id = me.fam and can_see_post(c.post_id)
               and (me.god or c.created_by = me.uid or me.par
                 or (c.max_chon >= coalesce(me.chon, 1000) and (c.vis_side is null or me.side = 'B' or me.side = c.vis_side))))
    or exists (select 1 from story_comments c join stories s on s.id = c.story_id where c.sticker = u.p and s.family_id = me.fam
               and (me.god or c.created_by = me.uid or me.par
                 or (c.max_chon >= coalesce(me.chon, 1000) and (c.vis_side is null or me.side = 'B' or me.side = c.vis_side))))
    or exists (select 1 from health_records h
               where h.family_id = me.fam
                 and exists (select 1 from jsonb_array_elements(h.files) f where f->>'path' = u.p)
                 and (me.god or h.created_by = me.uid or me.par
                   or (not me.fr and h.max_chon >= coalesce(me.chon, 1000)
                       and (h.vis_side is null or me.side = 'B' or me.side = h.vis_side)))))
  $function$
;

alter policy msg_select on public.messages using (
CASE
    WHEN (('+'::text || room) = ANY (( SELECT chat_rooms_mark() AS chat_rooms_mark)::text[])) THEN true
    ELSE (in_room(room) AND chat_can_read(room, id))
END);

alter policy reads_select on public.chat_reads using (
CASE
    WHEN ((('+'::text || room) = ANY (( SELECT chat_rooms_mark() AS chat_rooms_mark)::text[])) OR (('~'::text || room) = ANY (( SELECT chat_rooms_mark() AS chat_rooms_mark)::text[]))) THEN true
    ELSE in_room(room)
END);
revoke all on function private.me_ctx() from public, anon, authenticated;
