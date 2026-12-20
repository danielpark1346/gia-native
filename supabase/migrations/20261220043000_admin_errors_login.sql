-- 운영 대시보드(관리자 로그인)에서 에러 기록 보기·해결 표시: 관리자 키 대신 관리자 계정(admin_ok)으로 확인
create or replace function public._admin_errors_data(p_days integer, p_resolved boolean)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('ok', true, 'generated_at', now(),
    'summary', (select json_build_object('open', count(*) filter (where resolved_at is null), 'hits', coalesce(sum(hits) filter (where resolved_at is null), 0),
        'today', count(*) filter (where last_at > now() - interval '1 day' and resolved_at is null)) from client_errors where last_at > now() - make_interval(days => greatest(1, least(p_days, 90)))),
    'by_ver', (select coalesce(json_agg(x order by x.ver desc), '[]') from (select app_ver ver, count(*) n, sum(hits) hits from client_errors
        where last_at > now() - make_interval(days => greatest(1, least(p_days, 90))) and (p_resolved or resolved_at is null) group by app_ver) x),
    'rows', (select coalesce(json_agg(r order by r.last_at desc), '[]') from (
      select e.id, e.first_at, e.last_at, e.hits, e.users, e.app_ver, e.platform, e.kind, e.where_at, e.msg, e.stack, e.page, e.ua, e.resolved_at,
        (select m.nickname from members m where m.user_id = e.user_id limit 1) who,
        (select coalesce(nullif(f.baby_first, ''), f.baby_name) from members m join families f on f.id = m.family_id where m.user_id = e.user_id limit 1) fam
      from client_errors e
      where e.last_at > now() - make_interval(days => greatest(1, least(p_days, 90))) and (p_resolved or e.resolved_at is null)
      order by e.last_at desc limit 300) r));
$$;
revoke all on function public._admin_errors_data(integer, boolean) from public, anon, authenticated;

create or replace function public.admin_errors_me(p_days integer default 7, p_resolved boolean default false)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not admin_ok() then return json_build_object('ok', false); end if;
  return _admin_errors_data(p_days, p_resolved);
end $$;
revoke all on function public.admin_errors_me(integer, boolean) from public, anon;
grant execute on function public.admin_errors_me(integer, boolean) to authenticated;

create or replace function public.admin_error_resolve_me(p_ids bigint[], p_resolved boolean default true)
returns json language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not admin_ok() then return json_build_object('ok', false); end if;
  update client_errors set resolved_at = case when p_resolved then now() else null end where id = any(p_ids[1:500]);
  get diagnostics n = row_count;
  return json_build_object('ok', true, 'n', n);
end $$;
revoke all on function public.admin_error_resolve_me(bigint[], boolean) from public, anon;
grant execute on function public.admin_error_resolve_me(bigint[], boolean) to authenticated;
