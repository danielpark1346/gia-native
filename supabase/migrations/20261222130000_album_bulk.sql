-- 앨범에 사진 한꺼번에 추가: 피드에는 안 보이는 '앨범 전용' 게시물(찍은 날마다 하나), 알림·실시간 신호는 묶음에 한 번만
alter table public.posts add column if not exists album_only boolean not null default false;
alter table public.posts add column if not exists batch_id uuid;
alter table public.post_photos add column if not exists src_key text;   -- 원본 파일 지문(같은 사진 두 번 올리기 방지)
create index if not exists post_photos_src_key on public.post_photos (family_id, src_key) where src_key is not null;
create index if not exists posts_batch on public.posts (batch_id) where batch_id is not null;

create or replace function public.push_notify() returns trigger
language plpgsql security definer set search_path to 'public', 'extensions' as $$
begin
  if tg_table_name = 'posts' and coalesce((to_jsonb(new)->>'album_only')::boolean, false) then return new; end if;   -- 앨범 전용은 album_batch_done이 한 번만
  insert into notify_queue (tbl, record, run_after)
  values (tg_table_name, to_jsonb(new), now() + case when tg_table_name = 'posts' then interval '5 seconds' else interval '0' end);
  perform notify_kick_now();
  return new;
exception when others then return new;
end $$;

create or replace function public.rt_ping() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  fid uuid;
  p jsonb := jsonb_build_object('t', tg_table_name, 'op', lower(left(tg_op, 1)));
begin
  if tg_table_name = 'members' and tg_op = 'UPDATE'
     and (to_jsonb(new) - 'last_seen' - 'visit_count' - 'active_sec') = (to_jsonb(old) - 'last_seen' - 'visit_count' - 'active_sec') then
    return null;
  end if;
  -- 앨범에 한꺼번에 올리는 동안은 사진마다 신호를 보내지 않음 (끝나면 album_batch_done이 한 번)
  if tg_op = 'INSERT' and tg_table_name = 'posts' and coalesce((r->>'album_only')::boolean, false) then return null; end if;
  if tg_op = 'INSERT' and tg_table_name = 'post_photos' and exists (select 1 from posts where id = (r->>'post_id')::uuid and album_only) then return null; end if;
  if tg_table_name = 'chat_room_members' then
    select family_id into fid from chat_rooms where id = r->>'room';
  else
    fid := (r->>'family_id')::uuid;
  end if;
  if fid is null then return null; end if;
  case tg_table_name
    when 'post_likes' then p := p || jsonb_build_object('pid', r->'post_id', 'uid', r->'user_id');
    when 'post_votes' then p := p || jsonb_build_object('pid', r->'post_id', 'uid', r->'user_id', 'oid', r->'option_id');
    when 'msg_votes' then p := p || jsonb_build_object('mid', r->'message_id', 'uid', r->'user_id', 'oid', r->'option_id');
    when 'post_comments' then p := p || jsonb_build_object('pid', r->'post_id', 'id', r->'id');
    when 'chat_reads' then
      p := p || jsonb_build_object('uid', r->'user_id', 'rid', r->'last_read_id');
      if coalesce(r->>'room', 'family') not like 'dm:%' then p := p || jsonb_build_object('room', coalesce(r->>'room', 'family')); end if;
    else null;
  end case;
  begin
    perform realtime.send(p, 'chg', 'fam:' || fid::text, true);
  exception when others then null;
  end;
  return null;
end $$;

-- 한꺼번에 올리기가 끝남: 가족에게 알림 한 번 + 화면 새로고침 신호 한 번. 같은 묶음은 다시 불러도 알림이 또 가지 않음
create or replace function public.album_batch_done(p_batch uuid) returns integer
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare n int; fid uuid := my_family();
begin
  select count(*) into n from post_photos x join posts p on p.id = x.post_id
   where p.batch_id = p_batch and p.album_only and p.family_id = fid and p.created_by = auth.uid();
  if n = 0 then return 0; end if;
  begin perform realtime.send(jsonb_build_object('t', 'posts', 'op', 'i'), 'chg', 'fam:' || fid::text, true); exception when others then null; end;
  if not exists (select 1 from notify_queue where tbl = 'album_batch' and created_at > now() - interval '8 days' and record->>'id' = p_batch::text) then
    insert into notify_queue (tbl, record) values ('album_batch', jsonb_build_object('id', p_batch, 'family_id', fid, 'created_by', auth.uid()));
    begin perform notify_kick_now(); exception when others then null; end;
  end if;
  return n;
end $$;
revoke all on function public.album_batch_done(uuid) from public, anon;
grant execute on function public.album_batch_done(uuid) to authenticated;

-- 날짜로 보기: 사진 없는 앨범 전용 게시물은 '글' 날짜로 안 침
create or replace function public.album_month(p_from date, p_to date) returns table(d date, n integer, path text, poster text, kind text)
language sql stable set search_path to 'public' as $$
  with f as (select public.my_family() fid),
  ph as (
    select coalesce((x.taken_at at time zone 'Asia/Seoul')::date, p.taken_on) as d,
           x.path, x.poster, x.kind, coalesce(x.taken_at, p.created_at) as t
    from posts p join post_photos x on x.post_id = p.id, f
    where p.family_id = f.fid
      and p.taken_on between p_from - 400 and p_to + 400
  ),
  days as (
    select d, count(*)::int as n,
           (array_agg(path order by t desc))[1] as path,
           (array_agg(poster order by t desc))[1] as poster,
           (array_agg(kind order by t desc))[1] as kind
    from ph where d between p_from and p_to group by d
  ),
  txt as (
    select distinct p.taken_on as d from posts p, f
    where p.family_id = f.fid and p.taken_on between p_from and p_to and not p.album_only
      and not exists (select 1 from post_photos x where x.post_id = p.id)
  )
  select d, n, path, poster, kind from days
  union all
  select t.d, 0, null, null, null from txt t where not exists (select 1 from days where days.d = t.d)
  order by 1;
$$;

-- 게시물 수에는 앨범 전용을 넣지 않음 (사진 수에는 들어감)
create or replace function public.member_stats() returns json
language sql stable set search_path to 'public' as $$
  select json_build_object(
    'cmt', coalesce((select json_object_agg(created_by, n) from (select created_by, count(*) n from post_comments group by created_by) a), '{}'::json),
    'posts', coalesce((select json_object_agg(created_by, n) from (select created_by, count(*) n from posts where not album_only group by created_by) b), '{}'::json),
    'likeGot', coalesce((select json_object_agg(created_by, n) from (select p.created_by, count(*) n from post_likes l join posts p on p.id = l.post_id group by p.created_by) c), '{}'::json),
    'likeGave', coalesce((select json_object_agg(user_id, n) from (select l.user_id, count(*) n from post_likes l join posts p on p.id = l.post_id group by l.user_id) d), '{}'::json),
    'media', coalesce((select json_object_agg(created_by, n) from (select p.created_by, count(*) n from post_photos ph join posts p on p.id = ph.post_id group by p.created_by) e), '{}'::json));
$$;
