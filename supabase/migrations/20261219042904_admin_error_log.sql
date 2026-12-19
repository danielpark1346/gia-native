alter table public.client_errors add column if not exists resolved_at timestamptz;

-- 관리자 키 확인 (관리자 대시보드와 같은 키). 외부에서 직접 못 부름
create or replace function public._admin_ok(p_key text) returns boolean language sql stable security definer set search_path to 'public' as $f$
  select p_key is not distinct from '<ADMIN_KEY>';
$f$;
revoke all on function public._admin_ok(text) from public, anon, authenticated;

-- 관리자 페이지: 앱 에러 기록 (최근 p_days일, 해결한 것 포함 여부)
create or replace function public.admin_errors(p_key text, p_days int default 7, p_resolved boolean default false)
returns json language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not _admin_ok(p_key) then return json_build_object('ok', false); end if;
  return json_build_object('ok', true, 'generated_at', now(),
    'summary', (select json_build_object('open', count(*) filter (where resolved_at is null), 'hits', coalesce(sum(hits) filter (where resolved_at is null), 0),
        'today', count(*) filter (where last_at > now() - interval '1 day' and resolved_at is null)) from client_errors where last_at > now() - make_interval(days => greatest(1, least(p_days, 90)))),
    'by_ver', (select coalesce(json_agg(x order by x.ver desc), '[]') from (select app_ver ver, count(*) n, sum(hits) hits from client_errors
        where last_at > now() - make_interval(days => greatest(1, least(p_days, 90))) and (p_resolved or resolved_at is null) group by app_ver) x),
    'rows', (select coalesce(json_agg(r order by r.last_at desc), '[]') from (
      select e.id, e.first_at, e.last_at, e.hits, e.app_ver, e.platform, e.kind, e.where_at, e.msg, e.stack, e.page, e.ua, e.resolved_at,
        (select m.nickname from members m where m.user_id = e.user_id limit 1) who,
        (select f.baby_name from members m join families f on f.id = m.family_id where m.user_id = e.user_id limit 1) fam
      from client_errors e
      where e.last_at > now() - make_interval(days => greatest(1, least(p_days, 90))) and (p_resolved or e.resolved_at is null)
      order by e.last_at desc limit 300) r));
end $f$;
-- 관리자 페이지: 해결 표시 / 되돌리기
create or replace function public.admin_error_resolve(p_key text, p_ids bigint[], p_resolved boolean default true)
returns json language plpgsql security definer set search_path to 'public' as $f$
declare n int;
begin
  if not _admin_ok(p_key) then return json_build_object('ok', false); end if;
  update client_errors set resolved_at = case when p_resolved then now() else null end where id = any(p_ids[1:500]);
  get diagnostics n = row_count;
  return json_build_object('ok', true, 'n', n);
end $f$;
revoke all on function public.admin_errors(text, int, boolean) from public;
revoke all on function public.admin_error_resolve(text, bigint[], boolean) from public;
grant execute on function public.admin_errors(text, int, boolean) to anon, authenticated;
grant execute on function public.admin_error_resolve(text, bigint[], boolean) to anon, authenticated;
-- 같은 에러가 해결 후 다시 나면 새로 보이게 (해결된 줄은 횟수만 올리지 않음)
create or replace function public.log_client_errors(p_items jsonb, p_ver text default null, p_platform text default null, p_ua text default null)
returns void language plpgsql security definer set search_path to 'public'
as $f$
declare it jsonb; n int := 0; s text; uid uuid := auth.uid(); v text := left(coalesce(p_ver,''), 40); pl text := left(coalesce(p_platform,''), 20);
begin
  if jsonb_typeof(p_items) <> 'array' then return; end if;
  if (select count(*) from client_errors where last_at > now() - interval '1 minute') >= 300 then return; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    n := n + 1; exit when n > 30;
    s := md5(v || '|' || coalesce(it->>'k','') || '|' || left(coalesce(it->>'w',''),200) || '|' || left(coalesce(it->>'m',''),300) || '|' || coalesce(uid::text, left(coalesce(p_ua,''),120)));
    update client_errors set hits = hits + 1, last_at = now() where sig = s and last_at > now() - interval '1 hour' and resolved_at is null;
    if not found then
      insert into client_errors(user_id, app_ver, platform, kind, where_at, msg, stack, page, ua, sig)
      values (uid, v, pl, left(coalesce(it->>'k',''),20), left(coalesce(it->>'w',''),200), left(coalesce(it->>'m',''),500),
              left(coalesce(it->>'s',''),3000), left(coalesce(it->>'u',''),200), left(coalesce(p_ua,''),300), s);
    end if;
  end loop;
end $f$;
