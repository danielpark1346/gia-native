-- 관리자 에러 목록에 '대략 몇 명이 겪었는지(users)' 추가
create or replace function public.admin_errors(p_key text, p_days integer default 7, p_resolved boolean default false)
returns json language plpgsql stable security definer set search_path = public as $function$
begin
  if not _admin_ok(p_key) then return json_build_object('ok', false); end if;
  return json_build_object('ok', true, 'generated_at', now(),
    'summary', (select json_build_object('open', count(*) filter (where resolved_at is null), 'hits', coalesce(sum(hits) filter (where resolved_at is null), 0),
        'today', count(*) filter (where last_at > now() - interval '1 day' and resolved_at is null)) from client_errors where last_at > now() - make_interval(days => greatest(1, least(p_days, 90)))),
    'by_ver', (select coalesce(json_agg(x order by x.ver desc), '[]') from (select app_ver ver, count(*) n, sum(hits) hits from client_errors
        where last_at > now() - make_interval(days => greatest(1, least(p_days, 90))) and (p_resolved or resolved_at is null) group by app_ver) x),
    'rows', (select coalesce(json_agg(r order by r.last_at desc), '[]') from (
      select e.id, e.first_at, e.last_at, e.hits, e.users, e.app_ver, e.platform, e.kind, e.where_at, e.msg, e.stack, e.page, e.ua, e.resolved_at,
        (select m.nickname from members m where m.user_id = e.user_id limit 1) who,
        (select f.baby_name from members m join families f on f.id = m.family_id where m.user_id = e.user_id limit 1) fam
      from client_errors e
      where e.last_at > now() - make_interval(days => greatest(1, least(p_days, 90))) and (p_resolved or e.resolved_at is null)
      order by e.last_at desc limit 300) r));
end $function$;
