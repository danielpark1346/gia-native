-- 친구(99촌, 부모 아님) 권한 좁히기: 대화방 + '친구까지 공개' 게시물·스토리만.
-- 하루 기록·성장 기록·일정·건강 기록은 안 보임 / 게시물·스토리·일정·건강 기록 올리기 불가 / 구성원은 부모·같은 방 사람만 보임.
-- 예전에 '전체(99)'로 저장된 기록은 그대로 두고, 읽을 때 친구만 빼는 방식 (자료 수정·삭제 없음)

create or replace function public.is_friend() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select not is_god() and not is_parent() and coalesce(my_chon(), 99) >= 99;
$$;
-- (안에서만 씀) 그 가족에서 p_me 와 p_phone 이 같은 단체방에 있거나 1:1 대화(요청 포함)가 있는가
create or replace function public.friend_sees(p_family uuid, p_me text, p_phone text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select p_phone = p_me
    or exists (select 1 from chat_room_members a join chat_room_members b on b.room = a.room join chat_rooms cr on cr.id = a.room
               where a.phone = p_phone and b.phone = p_me and cr.family_id = p_family)
    or exists (select 1 from chat_consents c where c.family_id = p_family and c.room like 'dm:%'
               and p_phone = any(string_to_array(substr(c.room, 4), '-')) and p_me = any(string_to_array(substr(c.room, 4), '-')));
$$;
create or replace function public.friend_can_see_member(p_phone text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select friend_sees(my_family(), my_phone(), p_phone);
$$;
revoke all on function public.is_friend() from public, anon;
revoke all on function public.friend_sees(uuid, text, text) from public, anon, authenticated;
revoke all on function public.friend_can_see_member(text) from public, anon;
grant execute on function public.is_friend() to authenticated;
grant execute on function public.friend_can_see_member(text) to authenticated;

-- 1) 하루 기록
alter policy logs_select on public.baby_logs using (
  (select is_member()) and (is_my_uid(created_by) or (select is_god())
    or (not (select is_friend()) and max_chon >= 0 and max_chon >= (select my_chon()) and (vis_side is null or (select my_side()) = 'B' or (select my_side()) = vis_side))));
-- 2) 성장 기록
alter policy growth_select on public.baby_growth using ((select is_member()) and not (select is_friend()));
-- 5) 일정: 친구는 직접 지정된 일정만
alter policy ev_select on public.baby_events using (
  (select is_member()) and ((select is_god()) or created_by = (select auth.uid())
    or (not (select is_friend()) and vis_chon >= 0 and (select my_chon()) <= vis_chon and (vis_side is null or (select my_side()) = 'B' or (select my_side()) = vis_side))
    or (select my_phone()) = any (vis_phones)));
-- 건강 기록
alter policy hr_select on public.health_records using (
  (select is_member()) and ((select is_god()) or is_my_uid(created_by) or (select is_parent())
    or (not (select is_friend()) and max_chon >= (select my_chon()) and (vis_side is null or (select my_side()) = 'B' or (select my_side()) = vis_side))));
-- 4) 친구는 올리기 불가 (댓글·좋아요·대화는 그대로)
alter policy posts_insert on public.posts with check ((select is_member()) and created_by = (select auth.uid()) and not (select is_friend()));
alter policy stories_insert on public.stories with check ((select is_member()) and created_by = (select auth.uid()) and not (select is_friend()));
alter policy ev_insert on public.baby_events with check ((select is_member()) and created_by = (select auth.uid()) and not (select is_friend()));
alter policy hr_insert on public.health_records with check ((select is_member()) and created_by = (select auth.uid()) and not (select is_friend()));
-- 3) 구성원(전화번호 포함): 친구에게는 본인·부모·같은 방 사람만
alter policy members_select on public.members using (
  (select is_member()) and (not (select is_friend()) or user_id = (select auth.uid()) or role = 'parent' or friend_can_see_member(phone)));

-- 전화번호를 돌려주는 함수들도 같은 기준으로
create or replace function public.uid_phone_map()
 returns table(user_id uuid, phone text) language sql security definer set search_path to 'public'
as $function$
  with mine as (select family_id, role, coalesce(chon, 99) as chon, phone from members where user_id = auth.uid()),
  vis as (
    select m.user_id, m.phone from members m join mine on mine.family_id = m.family_id
     where m.phone is not null
       and (mine.role = 'parent' or mine.chon < 99 or m.role = 'parent' or m.user_id = auth.uid() or friend_sees(m.family_id, mine.phone, m.phone)))
  select v.user_id, v.phone from vis v
  union
  select il.user_id, il.phone from identity_log il where il.phone in (select phone from vis)
$function$;
create or replace function public.my_space_people()
 returns table(family_id uuid, space_name text, phone text, nickname text) language sql stable security definer set search_path to 'public'
as $function$
  select distinct on (o.phone) o.family_id, coalesce(nullif(f.baby_first, ''), f.baby_name), o.phone, o.nickname
  from members me join members o on o.family_id = me.family_id join families f on f.id = o.family_id
  where me.user_id = auth.uid() and o.family_id <> my_family() and o.phone <> me.phone
    and (me.role = 'parent' or coalesce(me.chon, 99) < 99 or o.role = 'parent' or friend_sees(o.family_id, me.phone, o.phone))
    and not exists (select 1 from members x where x.family_id = my_family() and x.phone = o.phone)
  order by o.phone, o.joined_at;
$function$;

-- 사진 보기 권한: 건강 기록 첨부는 친구 제외
create or replace function public.can_see_photo(p_path text)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select
    (is_member() and split_part(p_path, '/', 1) = auth.uid()::text)
    or (is_member() and exists (select 1 from members where avatar_path = p_path and family_id = my_family()))
    or exists (select 1 from messages m where (m.media_path = p_path or m.media_poster = p_path)
               and m.family_id = my_family() and in_room(m.room) and chat_status(m.room) = 'accepted')
    or exists (select 1 from post_photos ph join posts p on p.id = ph.post_id
               where (ph.path = p_path or ph.poster = p_path) and p.family_id = my_family()
                 and (is_god() or p.created_by = auth.uid() or is_parent()
                   or (cardinality(p.allow_phones) > 0 and my_phone() = any(p.allow_phones))
                   or (cardinality(p.allow_phones) = 0
                       and p.max_chon >= coalesce(my_chon(), 1000)
                       and (p.vis_side is null or my_side() = 'B' or my_side() = p.vis_side))))
    or exists (select 1 from stories s where (s.media_path = p_path or s.media_poster = p_path)
               and s.family_id = my_family()
               and (is_god() or s.created_by = auth.uid() or is_parent()
                 or (s.max_chon >= coalesce(my_chon(), 1000)
                     and (s.vis_side is null or my_side() = 'B' or my_side() = s.vis_side))))
    or exists (select 1 from health_records h
               where h.family_id = my_family()
                 and exists (select 1 from jsonb_array_elements(h.files) f where f->>'path' = p_path)
                 and (is_god() or h.created_by = auth.uid() or is_parent()
                   or (not is_friend() and h.max_chon >= coalesce(my_chon(), 1000)
                       and (h.vis_side is null or my_side() = 'B' or my_side() = h.vis_side))));
$function$;

-- (추가) 친구도 게시물은 올릴 수 있게 되돌림 — 스토리·일정·건강 기록은 계속 불가
alter policy posts_insert on public.posts with check ((select is_member()) and created_by = (select auth.uid()));

-- (추가) 친구도 스토리는 올릴 수 있게 되돌림 — 일정·건강 기록만 불가
alter policy stories_insert on public.stories with check ((select is_member()) and created_by = (select auth.uid()));
