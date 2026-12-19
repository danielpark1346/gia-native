
create or replace function public.admin_users() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  with u as (
    select m.phone,
      max(m.real_name) filter (where coalesce(m.real_name,'') <> '') real_name,
      array_agg(m.user_id) uids,
      json_agg(json_build_object('family', coalesce(f.baby_name, f.name), 'nick', m.nickname, 'role', m.role, 'chon', m.chon, 'side', m.side) order by m.joined_at) spaces,
      min(m.joined_at) joined, max(m.last_seen) last_seen,
      sum(coalesce(m.visit_count,0)) visits, sum(coalesce(m.active_sec,0)) active_sec,
      bool_or(m.role = 'parent') is_parent
    from members m left join families f on f.id = m.family_id
    group by m.phone
  ), idl as (
    select phone, array_agg(user_id) uids from identity_log group by phone
  )
  select coalesce(json_agg(json_build_object(
      'phone', u.phone, 'real_name', u.real_name, 'spaces', u.spaces, 'joined', u.joined, 'last_seen', u.last_seen,
      'visits', u.visits, 'active_sec', u.active_sec, 'is_parent', u.is_parent,
      'days30', (select count(distinct (v.visited_at at time zone 'Asia/Seoul')::date) from visit_log v
                 where v.visited_at > now() - interval '30 days' and v.user_id = any(u.uids || coalesce(i.uids, '{}'))),
      'days7', (select count(distinct (v.visited_at at time zone 'Asia/Seoul')::date) from visit_log v
                 where v.visited_at > now() - interval '7 days' and v.user_id = any(u.uids || coalesce(i.uids, '{}'))),
      'posts', (select count(*) from posts p where p.created_by = any(u.uids || coalesce(i.uids, '{}'))),
      'messages', (select count(*) from messages x where x.created_by = any(u.uids || coalesce(i.uids, '{}'))),
      'devices', (select json_agg(distinct coalesce(s.platform, 'web')) from push_subscriptions s where s.user_id = any(u.uids || coalesce(i.uids, '{}'))),
      'blocked_by', (select count(*) from blocks b where b.blocked_phone = u.phone and b.active),
      'reported', (select count(*) from reports rp where rp.target_phone = u.phone)
    ) order by u.last_seen desc nulls last), '[]'::json)
  into r from u left join idl i on i.phone = u.phone;
  return r;
end $$;
grant execute on function public.admin_users() to authenticated;
