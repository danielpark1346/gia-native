-- 기본 대화방(가족·친가·외가) 나가기 / 다시 참여. 표시(is_out)만 바꾸고 지우지 않음.
create table if not exists public.side_room_out (
  family_id uuid not null default my_family() references public.families(id) on delete cascade,
  phone text not null,
  room text not null check (room in ('paternal','maternal')),
  is_out boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (family_id, phone, room)
);
alter table public.side_room_out enable row level security;
revoke all on public.side_room_out from anon, authenticated;
grant select on public.side_room_out to authenticated;
create policy sro_select on public.side_room_out for select to authenticated
  using (family_id = (select my_family()) and (select is_member()) and not (select is_friend()));

create or replace function public.side_room_set(p_room text, p_out boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if p_room not in ('paternal','maternal') then raise exception 'bad_room'; end if;
  if not exists (select 1 from members where user_id = auth.uid() and family_id = my_family()
                 and coalesce(chon, 99) <= 1 and (role = 'parent' or side = 'B' or side = case p_room when 'paternal' then 'P' else 'M' end))
    then raise exception 'forbidden'; end if;
  insert into side_room_out(family_id, phone, room, is_out) values (my_family(), my_phone(), p_room, coalesce(p_out, true))
  on conflict (family_id, phone, room) do update set is_out = excluded.is_out, updated_at = now();
end $$;
revoke all on function public.side_room_set(text, boolean) from public, anon;
grant execute on function public.side_room_set(text, boolean) to authenticated;

-- 가족 대화방: 엄마·아빠도 나갈 수 있음. 이미 내보내진 사람은 '스스로 나감'으로 바뀌지 않게(그러면 허락 없이 되돌아올 수 있었음)
create or replace function public.family_room_leave() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from members where user_id = auth.uid() and family_id = my_family()) then raise exception 'forbidden'; end if;
  insert into family_room_out(family_id, phone, by_self) values (my_family(), my_phone(), true)
  on conflict (family_id, phone) do nothing;
end $$;

create or replace function public.in_room(p_room text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select is_god() or (is_member() and (
    (p_room = 'family' and my_chon() <= 1 and not exists (select 1 from family_room_out where phone = my_phone() and family_id = my_family()))
    or (p_room in ('paternal','maternal') and my_chon() <= 1 and (is_parent() or my_side() in (case p_room when 'paternal' then 'P' else 'M' end, 'B'))
        and not exists (select 1 from side_room_out o where o.family_id = my_family() and o.phone = my_phone() and o.room = p_room and o.is_out))
    or (p_room like 'dm:%' and my_phone() = any(string_to_array(substr(p_room, 4), '-')))
    or (p_room like 'r:%' and exists (select 1 from chat_room_members where room = p_room and phone = my_phone()))));
$$;

-- 내가 나간 기본 방 (모든 스페이스): 대화 목록에 '다시 참여하기'로 보임
create or replace function public.my_left_rooms() returns table(family_id uuid, space_name text, room text)
language sql stable security definer set search_path to 'public' as $$
  select x.family_id, coalesce(nullif(f.baby_first, ''), f.baby_name), x.room from (
    select m.family_id, 'family'::text as room from members m join family_room_out o on o.family_id = m.family_id and o.phone = m.phone
     where m.user_id = auth.uid() and coalesce(m.chon, 99) <= 1 and (o.by_self or m.role = 'parent')
    union all
    select m.family_id, o.room from members m join side_room_out o on o.family_id = m.family_id and o.phone = m.phone and o.is_out
     where m.user_id = auth.uid() and coalesce(m.chon, 99) <= 1
       and (m.role = 'parent' or m.side = 'B' or m.side = case o.room when 'paternal' then 'P' else 'M' end)
  ) x join families f on f.id = x.family_id;
$$;
revoke all on function public.my_left_rooms() from public, anon;
grant execute on function public.my_left_rooms() to authenticated;

create or replace function public.users_unread(p_uids uuid[])
 returns table(uid uuid, cnt integer) language sql stable security definer set search_path to 'public'
as $function$
  select me.user_id as uid, coalesce(sum(
    (select count(*) from messages m
      where m.family_id = me.family_id
        and m.created_by <> me.user_id
        and m.id > coalesce((select last_read_id from chat_reads r
                              where r.user_id = me.user_id and r.room = m.room and r.family_id = m.family_id), 0)
        and m.created_at > coalesce((select cs.cleared_at from chat_state cs where cs.family_id = m.family_id and cs.phone = me.phone and cs.room = m.room), '-infinity'::timestamptz)
        and ( (m.room in ('family','chat') and coalesce(me.chon, 99) <= 1
                 and not exists (select 1 from family_room_out o where o.family_id = me.family_id and o.phone = me.phone))
           or (m.room in ('paternal','maternal') and coalesce(me.chon, 99) <= 1
                 and (me.role = 'parent' or me.side in (case m.room when 'paternal' then 'P' else 'M' end, 'B'))
                 and not exists (select 1 from side_room_out o where o.family_id = me.family_id and o.phone = me.phone and o.room = m.room and o.is_out))
           or (m.room like 'dm:%' and me.phone = any(string_to_array(substr(m.room, 4), '-')))
           or (m.room like 'r:%' and exists (select 1 from chat_room_members c where c.room = m.room and c.phone = me.phone)) )
        and not exists (select 1 from chat_consents c where c.family_id = m.family_id and c.room = m.room and c.phone = me.phone and c.status <> 'accepted')
    )), 0)::int as cnt
  from members me
  where me.user_id = any(p_uids)
  group by me.user_id;
$function$;

create or replace function public.my_chat_overview()
 returns table(family_id uuid, space_name text, room text, room_name text, peer_avatar text, last_id bigint, last_kind text, last_body text, last_by uuid, last_at timestamp with time zone, unread integer)
 language sql stable security definer set search_path to 'public'
as $function$
  with myphone as (select phone from members where user_id=auth.uid() limit 1),
  mine as (select family_id, role, chon, side from members where user_id=auth.uid()),
  myrooms as (select room from chat_room_members where phone=(select phone from myphone)),
  visible as (
    select m.family_id, m.room, m.id, m.kind, m.body, m.created_by, m.created_at
    from messages m join mine mm on mm.family_id = m.family_id
    where ((m.room in ('family','chat') and coalesce(mm.chon, 99) <= 1
              and not exists (select 1 from family_room_out o where o.family_id = m.family_id and o.phone = (select phone from myphone)))
        or (m.room in ('paternal','maternal') and coalesce(mm.chon, 99) <= 1
              and (mm.role = 'parent' or mm.side in (case m.room when 'paternal' then 'P' else 'M' end, 'B'))
              and not exists (select 1 from side_room_out o where o.family_id = m.family_id and o.phone = (select phone from myphone) and o.room = m.room and o.is_out))
        or (m.room like 'dm:%' and (select phone from myphone) = any(string_to_array(substr(m.room, 4), '-')))
        or (m.room like 'r:%' and m.room in (select room from myrooms)))
      and not exists (select 1 from chat_consents c where c.family_id = m.family_id and c.room = m.room and c.phone = (select phone from myphone) and c.status <> 'accepted')
      and m.created_at > coalesce((select cs.cleared_at from chat_state cs where cs.family_id = m.family_id and cs.phone = (select phone from myphone) and cs.room = m.room), '-infinity'::timestamptz)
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
