
alter table public.broadcasts add column if not exists family_ids uuid[];
alter table public.broadcasts add column if not exists audience text default 'all';
alter table public.broadcasts add column if not exists ignore_pref boolean default false;

create or replace function public.admin_ok() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from auth.users u where u.id = auth.uid()
                 and regexp_replace(coalesce(u.phone,''), '\D', '', 'g') in ('<PHONE>'));
$$;
grant execute on function public.admin_ok() to authenticated;

create or replace view public.admin_media_v as
  with refs as (
    select family_id, path, 'post' src from post_photos where path is not null
    union all select family_id, poster, 'post' from post_photos where poster is not null
    union all select family_id, media_path, 'msg' from messages where media_path is not null
    union all select family_id, media_poster, 'msg' from messages where media_poster is not null
    union all select family_id, media_path, 'story' from stories where media_path is not null
    union all select family_id, media_poster, 'story' from stories where media_poster is not null
    union all select h.family_id, f->>'path', 'health' from health_records h, jsonb_array_elements(coalesce(h.files,'[]'::jsonb)) f
    union all select family_id, avatar_path, 'avatar' from members where avatar_path is not null
  )
  select distinct on (o.name) r.family_id, r.src, o.name, coalesce((o.metadata->>'size')::bigint,0) bytes, coalesce(o.metadata->>'mimetype','') mime, o.created_at
  from storage.objects o left join refs r on r.path = o.name
  where o.bucket_id = 'photos'
  order by o.name, r.family_id nulls last;
revoke all on public.admin_media_v from anon, authenticated;

create or replace function public.admin_overview() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  select json_build_object(
    'families', (select count(*) from families),
    'babies', (select count(*) from babies),
    'users', (select count(distinct phone) from members),
    'auth_users', (select count(*) from auth.users),
    'new_users_7d', (select count(*) from (select phone, min(joined_at) j from members group by phone) x where j > now() - interval '7 days'),
    'dau', (select count(distinct phone) from members where last_seen > now() - interval '1 day'),
    'wau', (select count(distinct phone) from members where last_seen > now() - interval '7 days'),
    'mau', (select count(distinct phone) from members where last_seen > now() - interval '30 days'),
    'online_5m', (select count(distinct phone) from members where last_seen > now() - interval '5 minutes'),
    'posts', (select count(*) from posts),
    'photos', (select count(*) from post_photos where coalesce(kind,'image') <> 'video'),
    'videos', (select count(*) from post_photos where kind = 'video'),
    'messages', (select count(*) from messages),
    'messages_24h', (select count(*) from messages where created_at > now() - interval '1 day'),
    'comments', (select count(*) from post_comments),
    'stories', (select count(*) from stories),
    'logs', (select count(*) from baby_logs),
    'events', (select count(*) from baby_events),
    'health', (select count(*) from health_records),
    'storage_bytes', (select coalesce(sum(bytes),0) from admin_media_v),
    'storage_files', (select count(*) from admin_media_v),
    'storage_video_bytes', (select coalesce(sum(bytes),0) from admin_media_v where mime like 'video%'),
    'db_bytes', pg_database_size(current_database()),
    'push_web', (select count(*) from push_subscriptions where native_token is null),
    'push_android', (select count(*) from push_subscriptions where platform = 'android'),
    'push_ios', (select count(*) from push_subscriptions where platform = 'ios'),
    'reports_open', (select count(*) from reports where coalesce(status,'open') not in ('done','closed','resolved')),
    'blocks', (select count(*) from blocks where active),
    'notis_unread', (select count(*) from notifications where read_at is null),
    'now', now()
  ) into r;
  return r;
end $$;
grant execute on function public.admin_overview() to authenticated;

create or replace function public.admin_families() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  select coalesce(json_agg(x order by x.last_active desc nulls last), '[]'::json) into r from (
    select f.id, coalesce(f.baby_name, f.name) name, f.baby_gender, f.baby_birth, f.created_at, f.invite_code,
      (select count(*) from members m where m.family_id = f.id) members,
      (select count(*) from members m where m.family_id = f.id and m.role = 'parent') parents,
      (select count(*) from babies b where b.family_id = f.id) babies,
      (select count(*) from posts p where p.family_id = f.id) posts,
      (select count(*) from post_photos p where p.family_id = f.id and coalesce(p.kind,'image') <> 'video') photos,
      (select count(*) from post_photos p where p.family_id = f.id and p.kind = 'video') videos,
      (select count(*) from messages m where m.family_id = f.id) messages,
      (select count(*) from messages m where m.family_id = f.id and m.created_at > now() - interval '7 days') messages_7d,
      (select count(*) from baby_logs l where l.family_id = f.id) logs,
      (select coalesce(sum(bytes),0) from admin_media_v v where v.family_id = f.id) bytes,
      (select max(m.last_seen) from members m where m.family_id = f.id) last_active,
      (select count(*) from members m where m.family_id = f.id and m.last_seen > now() - interval '7 days') active_7d,
      (select json_agg(json_build_object('nick', m.nickname, 'role', m.role, 'chon', m.chon, 'side', m.side, 'last_seen', m.last_seen, 'visits', m.visit_count, 'active_sec', m.active_sec) order by m.role desc, m.chon) from members m where m.family_id = f.id) people
    from families f
  ) x;
  return r;
end $$;
grant execute on function public.admin_families() to authenticated;

create or replace function public.admin_daily(p_days int default 30) returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  with d as (select gs::date as dd from generate_series((now() at time zone 'Asia/Seoul')::date - (p_days - 1), (now() at time zone 'Asia/Seoul')::date, interval '1 day') gs)
  select json_agg(json_build_object(
    'day', d.dd,
    'messages', (select count(*) from messages m where (m.created_at at time zone 'Asia/Seoul')::date = d.dd),
    'posts', (select count(*) from posts p where (p.created_at at time zone 'Asia/Seoul')::date = d.dd),
    'media', (select count(*) from admin_media_v v where (v.created_at at time zone 'Asia/Seoul')::date = d.dd),
    'media_bytes', (select coalesce(sum(bytes),0) from admin_media_v v where (v.created_at at time zone 'Asia/Seoul')::date = d.dd),
    'logs', (select count(*) from baby_logs l where (l.created_at at time zone 'Asia/Seoul')::date = d.dd),
    'active', (select count(distinct coalesce(mb.phone, v.user_id::text)) from visit_log v left join members mb on mb.user_id = v.user_id and mb.family_id = v.family_id where (v.visited_at at time zone 'Asia/Seoul')::date = d.dd),
    'new_users', (select count(*) from (select phone, min(joined_at) j from members group by phone) x where (x.j at time zone 'Asia/Seoul')::date = d.dd),
    'new_families', (select count(*) from families f where (f.created_at at time zone 'Asia/Seoul')::date = d.dd)
  ) order by d.dd) into r from d;
  return r;
end $$;
grant execute on function public.admin_daily(int) to authenticated;

create or replace function public.admin_reports() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  select coalesce(json_agg(json_build_object('id', id, 'type', target_type, 'reason', reason, 'status', coalesce(status,'open'), 'created_at', created_at,
    'family', (select coalesce(baby_name, name) from families f where f.id = rp.family_id),
    'reporter', (select nickname from members m where m.phone = rp.reporter_phone and m.family_id = rp.family_id limit 1),
    'target', (select nickname from members m where m.phone = rp.target_phone and m.family_id = rp.family_id limit 1)) order by created_at desc), '[]'::json)
  into r from (select * from reports order by created_at desc limit 100) rp;
  return r;
end $$;
grant execute on function public.admin_reports() to authenticated;

create or replace function public.admin_set_report(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  update reports set status = p_status where id = p_id;
end $$;
grant execute on function public.admin_set_report(uuid, text) to authenticated;

create or replace function public.admin_push_preview(p_family_ids uuid[], p_audience text, p_ignore_pref boolean) returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  with tgt as (
    select distinct m.user_id from members m
    where (p_family_ids is null or cardinality(p_family_ids) = 0 or m.family_id = any(p_family_ids))
      and (coalesce(p_audience,'all') = 'all' or (p_audience = 'parents' and m.role = 'parent'))
  )
  select json_build_object('users', (select count(*) from tgt),
    'devices', (select count(*) from push_subscriptions s where s.user_id in (select user_id from tgt) and (p_ignore_pref or s.notify_news)))
  into r;
  return r;
end $$;
grant execute on function public.admin_push_preview(uuid[], text, boolean) to authenticated;

create or replace function public.admin_send_push(p_title text, p_body text, p_url text, p_family_ids uuid[], p_audience text, p_ignore_pref boolean) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  if coalesce(trim(p_title),'') = '' then raise exception 'title required'; end if;
  insert into broadcasts(title, body, url, created_by, family_ids, audience, ignore_pref)
  values (p_title, p_body, coalesce(nullif(p_url,''), './'), auth.uid(), nullif(p_family_ids, '{}'), coalesce(p_audience,'all'), coalesce(p_ignore_pref,false))
  returning id into v;
  return v;
end $$;
grant execute on function public.admin_send_push(text, text, text, uuid[], text, boolean) to authenticated;

create or replace function public.admin_push_history() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  select coalesce(json_agg(json_build_object('id', id, 'title', title, 'body', body, 'created_at', created_at, 'audience', audience, 'ignore_pref', ignore_pref,
    'families', (select string_agg(coalesce(baby_name, name), ', ') from families f where f.id = any(b.family_ids))) order by created_at desc), '[]'::json)
  into r from (select * from broadcasts order by created_at desc limit 50) b;
  return r;
end $$;
grant execute on function public.admin_push_history() to authenticated;

create trigger push_on_broadcast after insert on public.broadcasts for each row execute function push_notify();
