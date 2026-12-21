-- 메시지 요청 정책 (2026-12-21)
-- 같은 스페이스의 엄마·아빠끼리만 바로 대화. 그 밖의 1:1·단체방은 받는 사람이 허용해야 대화가 열림.
-- 허용 전: 받는 사람은 첫 메시지만 보임(사진·영상은 허용 후). 거절: 받는 사람에게 안 보이고, 보낸 사람에겐 계속 '요청 보냄'.
-- 기존 1:1·단체방은 모두 허용 상태로 둠. 가족·친가·외가 대화방은 요청 없음.
create table if not exists public.chat_consents (
  family_id uuid not null,
  room text not null,
  phone text not null,
  status text not null default 'pending' check (status in ('accepted','pending','declined')),
  requested_by text,
  notified boolean not null default false,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (family_id, room, phone)
);
alter table public.chat_consents enable row level security;   -- 정책 없음: 아래 함수로만 읽고 씀(거절 여부가 보낸 사람에게 안 보이게)
revoke all on public.chat_consents from anon, authenticated;
create index if not exists chat_consents_phone_idx on public.chat_consents (family_id, phone) where status <> 'accepted';

-- 기존 대화는 그대로 허용
insert into public.chat_consents (family_id, room, phone, status, notified, decided_at)
select distinct m.family_id, m.room, ph, 'accepted', true, now()
from public.messages m, unnest(string_to_array(substr(m.room, 4), '-')) ph
where m.room like 'dm:%' and m.family_id is not null and ph <> ''
on conflict do nothing;
insert into public.chat_consents (family_id, room, phone, status, notified, decided_at)
select r.family_id, cm.room, cm.phone, 'accepted', true, now()
from public.chat_room_members cm join public.chat_rooms r on r.id = cm.room
where r.family_id is not null
on conflict do nothing;

-- 내 상태 (기록 없으면 허용: 가족방·예전 방·아직 시작 안 한 1:1)
create or replace function public.chat_status(p_room text) returns text
language sql stable security definer set search_path to 'public' as $$
  select case when p_room is null or (p_room not like 'dm:%' and p_room not like 'r:%') then 'accepted'
    else coalesce((select c.status from chat_consents c where c.family_id = my_family() and c.room = p_room and c.phone = my_phone()), 'accepted') end;
$$;
-- 읽기: 허용=전부, 요청 받음=첫 메시지만, 거절=없음
create or replace function public.chat_can_read(p_room text, p_id bigint) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select case chat_status(p_room)
    when 'accepted' then true
    when 'pending' then p_id = (select min(m.id) from messages m where m.family_id = my_family() and m.room = p_room)
    else false end;
$$;

alter policy msg_select on public.messages using (in_room(room) and chat_can_read(room, id));
alter policy msg_insert on public.messages with check (in_room(room) and (created_by = (select auth.uid())) and chat_status(room) = 'accepted');

-- 엄마·아빠끼리인지
create or replace function public.chat_both_parents(p_family uuid, p_a text, p_b text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from members where family_id = p_family and phone = p_a and role = 'parent')
     and exists (select 1 from members where family_id = p_family and phone = p_b and role = 'parent');
$$;
revoke all on function public.chat_both_parents(uuid, text, text) from public, anon, authenticated;

-- 새 1:1의 첫 메시지: 보낸 사람=허용, 받는 사람=요청(엄마·아빠끼리는 바로 허용)
create or replace function public.chat_consent_on_msg() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_me text; v_peer text; v_ok boolean;
begin
  if new.room is null or new.room not like 'dm:%' or new.family_id is null or new.created_by is null then return new; end if;
  if exists (select 1 from chat_consents where family_id = new.family_id and room = new.room) then return new; end if;
  select phone into v_me from members where user_id = new.created_by and family_id = new.family_id limit 1;
  if v_me is null then return new; end if;
  select x into v_peer from unnest(string_to_array(substr(new.room, 4), '-')) x where x <> v_me and x <> '' limit 1;
  insert into chat_consents (family_id, room, phone, status, notified, decided_at)
    values (new.family_id, new.room, v_me, 'accepted', true, now()) on conflict do nothing;
  if v_peer is not null then
    v_ok := chat_both_parents(new.family_id, v_me, v_peer);
    insert into chat_consents (family_id, room, phone, status, requested_by, notified, decided_at)
      values (new.family_id, new.room, v_peer, case when v_ok then 'accepted' else 'pending' end, v_me, v_ok, case when v_ok then now() end)
      on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.chat_consent_on_msg() from public, anon, authenticated;
create trigger chat_consent_on_msg before insert on public.messages for each row execute function public.chat_consent_on_msg();

-- 허용 / 거절 (받는 사람 본인만)
create or replace function public.chat_answer(p_room text, p_ok boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not in_room(p_room) then raise exception 'forbidden'; end if;
  update chat_consents set status = case when p_ok then 'accepted' else 'declined' end, decided_at = now()
   where family_id = my_family() and room = p_room and phone = my_phone() and status in ('pending', 'declined');
end $$;
revoke all on function public.chat_answer(text, boolean) from public, anon;
grant execute on function public.chat_answer(text, boolean) to authenticated;

-- 내가 들어 있는 방들의 상태. 다른 사람의 '거절'은 '요청 중'으로만 보임
create or replace function public.my_chat_consents() returns table(room text, phone text, status text, requested_by text)
language sql stable security definer set search_path to 'public' as $$
  select c.room, c.phone, case when c.phone <> my_phone() and c.status = 'declined' then 'pending' else c.status end, c.requested_by
  from chat_consents c
  where c.family_id = my_family()
    and ((c.room like 'dm:%' and my_phone() = any(string_to_array(substr(c.room, 4), '-')))
      or (c.room like 'r:%' and exists (select 1 from chat_room_members cm where cm.room = c.room and cm.phone = my_phone())));
$$;
revoke all on function public.my_chat_consents() from public, anon;
grant execute on function public.my_chat_consents() to authenticated;

-- 단체방: 만든(초대한) 사람=허용, 초대받은 사람=요청(엄마·아빠끼리는 바로 허용)
create or replace function public.create_room(p_name text, p_phones text[]) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_id text := 'r:' || gen_random_uuid(); v_me text := my_phone(); v_fam uuid := my_family(); p text; v_ok boolean;
begin
  if v_me is null then raise exception 'not_member'; end if;
  insert into chat_rooms(id, name, created_by) values (v_id, nullif(trim(coalesce(p_name,'')),''), auth.uid());
  insert into chat_room_members(room, phone) values (v_id, v_me);
  insert into chat_consents (family_id, room, phone, status, notified, decided_at) values (v_fam, v_id, v_me, 'accepted', true, now()) on conflict do nothing;
  foreach p in array coalesce(p_phones, '{}') loop
    if p <> v_me and exists (select 1 from members where phone = p and family_id = v_fam) then
      insert into chat_room_members(room, phone) values (v_id, p) on conflict do nothing;
      v_ok := chat_both_parents(v_fam, v_me, p);
      insert into chat_consents (family_id, room, phone, status, requested_by, notified, decided_at)
        values (v_fam, v_id, p, case when v_ok then 'accepted' else 'pending' end, v_me, v_ok, case when v_ok then now() end) on conflict do nothing;
    end if;
  end loop;
  return v_id;
end $$;
create or replace function public.add_room_members(p_room text, p_phones text[]) returns void
language plpgsql security definer set search_path to 'public' as $$
declare p text; v_me text := my_phone(); v_fam uuid := my_family(); v_ok boolean;
begin
  if p_room not like 'r:%' or not in_room(p_room) or chat_status(p_room) <> 'accepted' then raise exception 'forbidden'; end if;
  foreach p in array coalesce(p_phones, '{}') loop
    if exists (select 1 from members where phone = p and family_id = v_fam) then
      insert into chat_room_members(room, phone) values (p_room, p) on conflict do nothing;
      v_ok := chat_both_parents(v_fam, v_me, p);
      insert into chat_consents (family_id, room, phone, status, requested_by, notified, decided_at)
        values (v_fam, p_room, p, case when v_ok then 'accepted' else 'pending' end, v_me, v_ok, case when v_ok then now() end) on conflict do nothing;
    end if;
  end loop;
end $$;

-- 상태가 바뀌면 그 가족 화면에 알림(거절은 알리지 않음 → 티 안 나게)
create or replace function public.chat_consent_ping() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status = 'declined' then return null; end if;
  begin perform realtime.send(jsonb_build_object('t', 'chat_consents', 'op', lower(left(tg_op, 1))), 'chg', 'fam:' || new.family_id::text, true);
  exception when others then null; end;
  return null;
end $$;
revoke all on function public.chat_consent_ping() from public, anon, authenticated;
create trigger chat_consent_ping after insert or update on public.chat_consents for each row execute function public.chat_consent_ping();

-- 사진·영상은 허용한 방에서만 / 안 읽음 숫자·다른 스페이스 요약에서 요청·거절 방 제외
CREATE OR REPLACE FUNCTION public.can_see_photo(p_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
                   or (h.max_chon >= coalesce(my_chon(), 1000)
                       and (h.vis_side is null or my_side() = 'B' or my_side() = h.vis_side))));
$function$;
CREATE OR REPLACE FUNCTION public.users_unread(p_uids uuid[])
 RETURNS TABLE(uid uuid, cnt integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select me.user_id as uid, coalesce(sum(
    (select count(*) from messages m
      where m.family_id = me.family_id
        and m.created_by <> me.user_id
        and m.id > coalesce((select last_read_id from chat_reads r
                              where r.user_id = me.user_id and r.room = m.room and r.family_id = m.family_id), 0)
        and ( m.room = 'family'
           or (m.room = 'paternal' and me.side = 'P')
           or (m.room = 'maternal' and me.side = 'M')
           or (m.room like '%' || me.phone || '%') )
        and not exists (select 1 from chat_consents c where c.family_id = m.family_id and c.room = m.room and c.phone = me.phone and c.status <> 'accepted')
    )), 0)::int as cnt
  from members me
  where me.user_id = any(p_uids)
  group by me.user_id;
$function$;
CREATE OR REPLACE FUNCTION public.my_all_messages(p_limit integer DEFAULT 500)
 RETURNS SETOF messages
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with myphone as (select phone from members where user_id=auth.uid() limit 1),
  myfams as (select family_id from members where user_id=auth.uid()),
  myrooms as (select room from chat_room_members where phone=(select phone from myphone))
  select m.* from messages m
  where m.family_id in (select family_id from myfams)
    and (
      m.room in ('family','paternal','maternal','chat')
      or (m.room like 'dm:%' and position((select phone from myphone) in m.room) > 0)
      or m.room in (select room from myrooms)
    )
    and not exists (select 1 from chat_consents c where c.family_id = m.family_id and c.room = m.room and c.phone = (select phone from myphone) and c.status <> 'accepted')
  order by m.id desc
  limit greatest(50, least(1500, p_limit));
$function$;
CREATE OR REPLACE FUNCTION public.my_chat_overview()
 RETURNS TABLE(family_id uuid, space_name text, room text, room_name text, peer_avatar text, last_id bigint, last_kind text, last_body text, last_by uuid, last_at timestamp with time zone, unread integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with myphone as (select phone from members where user_id=auth.uid() limit 1),
  myfams as (select family_id from members where user_id=auth.uid()),
  myrooms as (select room from chat_room_members where phone=(select phone from myphone)),
  visible as (
    select m.family_id, m.room, m.id, m.kind, m.body, m.created_by, m.created_at
    from messages m
    where m.family_id in (select family_id from myfams)
      and (m.room in ('family','paternal','maternal','chat')
        or (m.room like 'dm:%' and position((select phone from myphone) in m.room) > 0)
        or m.room in (select room from myrooms))
      and not exists (select 1 from chat_consents c where c.family_id = m.family_id and c.room = m.room and c.phone = (select phone from myphone) and c.status <> 'accepted')
  ),
  latest as (
    select distinct on (family_id, room) family_id, room, id, kind, body, created_by, created_at
    from visible order by family_id, room, id desc
  )
  select l.family_id, coalesce(nullif(f.baby_first, ''), f.baby_name) as space_name, l.room,
    case
      when l.room in ('family','chat') then '가족 대화방'
      when l.room = 'paternal' then '친가 대화방'
      when l.room = 'maternal' then '외가 대화방'
      when l.room like 'r:%' then coalesce((select cr.name from chat_rooms cr where cr.id = l.room), '단체 대화방')
      when l.room like 'dm:%' then coalesce((select mb.nickname from members mb where mb.family_id = l.family_id and mb.phone = (select p from regexp_split_to_table(substring(l.room from 4), '-') as p where p <> (select phone from myphone) limit 1) limit 1), '1:1 대화')
      else '대화방'
    end as room_name,
    case when l.room like 'dm:%' then (select mb.avatar_path from members mb where mb.family_id = l.family_id and mb.phone = (select p from regexp_split_to_table(substring(l.room from 4), '-') as p where p <> (select phone from myphone) limit 1) limit 1) else null end as peer_avatar,
    l.id, l.kind, l.body, l.created_by, l.created_at,
    (select count(*) from visible v where v.family_id=l.family_id and v.room=l.room
       and v.id > coalesce((select last_read_id from chat_reads cr where cr.family_id=l.family_id and cr.user_id=auth.uid() and cr.room=l.room), 0)
       and v.created_by <> auth.uid())::int as unread
  from latest l join families f on f.id=l.family_id;
$function$;

-- 2026-12-22 변경: 바로 대화(요청 없이) 규칙. p_a = 말을 건 사람, p_b = 상대
--  · 엄마·아빠끼리 / 엄마 → 엄마쪽(M) 전체, 아빠 → 아빠쪽(P) 전체
--  · 같은 쪽 '가족'(1촌 이내)끼리, 그리고 그 가족 → 자기 쪽 엄마/아빠
--  · 그 밖(엄마쪽↔아빠쪽, 친척·친구 등)은 전부 요청. 엄마/아빠 구분은 별명 글자, 안 되면 양쪽(B)
create or replace function public.chat_both_parents(p_family uuid, p_a text, p_b text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1
    from members a join members b on b.family_id = a.family_id and b.phone = p_b
    cross join lateral (select
      case when a.role = 'parent' then (case when a.nickname ~* '엄마|맘|mom' then 'M' when a.nickname ~* '아빠|파파|dad' then 'P' else 'B' end) else a.side end as sa,
      case when b.role = 'parent' then (case when b.nickname ~* '엄마|맘|mom' then 'M' when b.nickname ~* '아빠|파파|dad' then 'P' else 'B' end) else b.side end as sb) s
    where a.family_id = p_family and a.phone = p_a
      and (
        (a.role = 'parent' and (b.role = 'parent' or s.sa = 'B' or s.sb = 'B' or s.sb = s.sa))
        or (a.role <> 'parent' and coalesce(a.chon, 99) <= 1 and (b.role = 'parent' or coalesce(b.chon, 99) <= 1)
            and (s.sa = 'B' or s.sb = 'B' or s.sa = s.sb))
      ));
$$;
