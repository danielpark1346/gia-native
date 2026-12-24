-- 혜택마다 '받는 것 · 조건 · 기한'을 짧게 정리해 둠 (gov-brief 함수가 공개된 정부 자료만 AI에게 보내 한 번 만들고, 원문이 바뀌면 다시 만듦)
alter table public.gov_benefits add column if not exists brief jsonb, add column if not exists brief_key text, add column if not exists brief_try int not null default 0;

create or replace function private.gov_key(b gov_benefits) returns text language sql immutable set search_path = public, pg_temp as
$$ select md5(coalesce(b.name, '') || '|' || coalesce(b.summary, '') || '|' || coalesce(b.target, '') || '|' || coalesce(b.content, '') || '|' || coalesce(b.period, '')) $$;

create or replace function public.gov_brief_todo(p_n int) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  with t as (select b.id from gov_benefits b where not b.gone and (b.score > 2 or ('wed' = any(b.stages) and b.score > 0)) and b.brief_key is distinct from private.gov_key(b) and b.brief_try < 4
    order by b.score desc, b.id limit least(p_n, 100) for update skip locked),
  u as (update gov_benefits b set brief_try = b.brief_try + 1 from t where b.id = t.id returning b.*)
  select jsonb_agg(jsonb_build_object('id', id, 'key', private.gov_key(u::gov_benefits), 'name', name, 'summary', summary, 'target', target, 'content', content, 'kind', kind, 'period', period, 'how', how)) into v from u;
  return coalesce(v, '[]'::jsonb);
end $$;
create or replace function public.gov_brief_put(p_rows jsonb) returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  update gov_benefits b set brief = x -> 'brief', brief_key = x ->> 'key', brief_try = 0 from jsonb_array_elements(p_rows) x where b.id = x ->> 'id';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.gov_brief_todo(int), public.gov_brief_put(jsonb) from public, anon, authenticated;
grant execute on function public.gov_brief_todo(int), public.gov_brief_put(jsonb) to service_role;

create or replace function private.gov_brief_kick() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_secret text;
begin
  if not exists (select 1 from gov_benefits b where not b.gone and (b.score > 2 or ('wed' = any(b.stages) and b.score > 0)) and b.brief_key is distinct from private.gov_key(b) and b.brief_try < 4) then return; end if;
  select hook_secret into v_secret from push_config where id = 1; if v_secret is null then return; end if;
  perform net.http_post(url := 'https://xrnlmqfcojiupshfuhdc.supabase.co/functions/v1/gov-brief', body := '{"run":true}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret), timeout_milliseconds := 120000);
end $$;
select cron.schedule('gia-gov-brief', '*/2 19-20 * * *', 'select private.gov_brief_kick()');

-- 목록에 정리한 것을 함께 내보내고, 우리 집에 해당하지 않는 것(임신 중에만·둘째부터만·특별한 가정만)은 뺌
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('private.gov_items'::regproc);
  t := replace(s, '''url'', y.url, ''grp'', y.grp)', '''url'', y.url, ''grp'', y.grp, ''brief'', y.brief, ''kids'', p.kids)');
  t := replace(t, 'left(b.period, 60) as period, b.url,', 'left(b.period, 60) as period, b.url, b.brief,');
  t := replace(t, '      and case when p.kids is null then true', '      and (b.brief is null or not (coalesce((b.brief ->> ''narrow'')::boolean, false) or (b.brief ->> ''when'' = ''임신'' and p_stage in (''birth'', ''infant'')) or (p.kids is not null and coalesce((b.brief ->> ''min_child'')::int, 1) > greatest(p.kids, 1))))
      and case when p.kids is null then true');
  if t = s or t !~ 'b\.brief,' or t !~ 'min_child' then raise exception 'gov_items: 바꿀 곳을 못 찾음'; end if; execute t; end $do$;
