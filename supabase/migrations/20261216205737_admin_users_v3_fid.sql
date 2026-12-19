
create or replace function public.admin_users() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  with u as (
    select m.phone,
      max(m.real_name) filter (where coalesce(m.real_name,'') <> '') real_name,
      array_agg(m.user_id) uids,
      json_agg(json_build_object('fid', m.family_id, 'family', coalesce(f.baby_name, f.name), 'nick', m.nickname, 'role', m.role, 'chon', m.chon, 'side', m.side, 'last_seen', m.last_seen) order by m.joined_at) spaces,
      min(m.joined_at) joined, max(m.last_seen) last_seen,
      sum(coalesce(m.visit_count,0)) visits, sum(coalesce(m.active_sec,0)) active_sec,
      bool_or(m.role = 'parent') is_parent
    from members m left join families f on f.id = m.family_id
    group by m.phone
  ), idl as (
    select phone, array_agg(user_id) uids from identity_log group by phone
  ), x as (
    select u.*, u.uids || coalesce(i.uids, '{}') all_uids from u left join idl i on i.phone = u.phone
  )
  select coalesce(json_agg(json_build_object(
      'phone', x.phone, 'real_name', x.real_name, 'spaces', x.spaces, 'joined', x.joined, 'last_seen', x.last_seen,
      'visits', x.visits, 'active_sec', x.active_sec, 'is_parent', x.is_parent,
      'days30', (select count(distinct (v.visited_at at time zone 'Asia/Seoul')::date) from visit_log v where v.visited_at > now() - interval '30 days' and v.user_id = any(x.all_uids)),
      'days7', (select count(distinct (v.visited_at at time zone 'Asia/Seoul')::date) from visit_log v where v.visited_at > now() - interval '7 days' and v.user_id = any(x.all_uids)),
      'posts', (select count(*) from posts p where p.created_by = any(x.all_uids)),
      'messages', (select count(*) from messages mm where mm.created_by = any(x.all_uids)),
      'devices', (select json_agg(distinct coalesce(s.platform, 'web')) from push_subscriptions s where s.user_id = any(x.all_uids)),
      'notif', (select json_build_object(
          'devices', count(*),
          'msg', coalesce(bool_or(s.notify_msg), false), 'post', coalesce(bool_or(s.notify_post), false), 'cmt', coalesce(bool_or(s.notify_cmt), false),
          'story', coalesce(bool_or(s.notify_story), false), 'cal', coalesce(bool_or(s.notify_cal), false), 'log', coalesce(bool_or(s.notify_log), false),
          'feed', coalesce(bool_or(s.notify_feed), false), 'news', coalesce(bool_or(s.notify_news), false), 'since', max(s.created_at))
        from push_subscriptions s where s.user_id = any(x.all_uids)),
      'blocked_by', (select count(*) from blocks b where b.blocked_phone = x.phone and b.active),
      'reported', (select count(*) from reports rp where rp.target_phone = x.phone)
    ) order by x.last_seen desc nulls last), '[]'::json)
  into r from x;
  return r;
end $$;
