-- 나모: "기록에서 재미있는 거 알려줘". 지금까지 남긴 기록을 세기만 함(판단·진단 없음). 무엇을 보여줄지는 앱이 고름
create or replace function private.ai_insight(p_family uuid, p_baby uuid) returns jsonb language sql stable security definer set search_path to 'public', 'pg_temp' as $function$
  with l as materialized (
    select kind, detail, amount_ml, left_sec, right_sec, started_at, ended_at, created_by, started_at at time zone 'Asia/Seoul' as t, (started_at at time zone 'Asia/Seoul')::date as d
      from baby_logs where family_id = p_family and baby_id = p_baby and started_at <= now() and started_at > now() - interval '400 days'
  ), f0 as (select *, started_at - lag(started_at) over (order by started_at) as g from l where kind in ('breast', 'formula', 'pumped')
  ), f as (select started_at, d, extract(hour from t)::int h, case when g < interval '40 minutes' then null else 1 end as first from f0   -- 40분 안에 이어 먹인 것은 한 번으로
  ), fs as (select started_at, d, h, extract(epoch from started_at - lag(started_at) over (order by started_at)) / 60 as gap from f where first = 1
  ), dd as (select d, count(*) n, count(*) filter (where h < 6) night from fs where d < (now() at time zone 'Asia/Seoul')::date group by d having count(*) >= 5   -- 어느 정도 다 적은 날만 견줌
  ), rk as (select *, row_number() over (order by d desc) r, count(*) over () c from dd
  ), poo as (select started_at, extract(hour from t)::int h from l where kind = 'diaper' and detail in ('poo', 'both')
  ), sl as (select started_at, extract(epoch from ended_at - started_at) / 60 m from l where kind = 'sleep' and ended_at > started_at and ended_at - started_at < interval '16 hours')
  select jsonb_build_object(
    'days', (select count(distinct d) from l), 'first', (select min(d) from l), 'n', (select count(*) from l),
    'fh', (select jsonb_agg(coalesce(q.n, 0) order by g.h) from generate_series(0, 23) g(h) left join (select h, count(*) n from fs group by h) q using (h)),
    'ph', (select jsonb_agg(coalesce(q.n, 0) order by g.h) from generate_series(0, 23) g(h) left join (select h, count(*) n from poo group by h) q using (h)),
    'gap', (select jsonb_build_object('now', round(avg(gap) filter (where started_at > now() - interval '3 days')), 'nn', count(*) filter (where started_at > now() - interval '3 days'), 'old', round(avg(gap) filter (where started_at <= now() - interval '3 days')), 'on', count(*) filter (where started_at <= now() - interval '3 days')) from fs where gap between 40 and 480),
    'night', (select jsonb_build_object('now', round(avg(night) filter (where r <= 3), 1), 'old', round(avg(night) filter (where r > 3), 1), 'c', max(c)) from rk),
    'sleep', (select jsonb_build_object('m', round(m), 'at', started_at, 'n', (select count(*) from sl)) from sl order by m desc limit 1),
    'ml', (select coalesce(sum(amount_ml), 0) from l where kind in ('formula', 'pumped')), 'bottles', (select count(*) from l where kind in ('formula', 'pumped')),
    'big', (select jsonb_build_object('ml', amount_ml, 'at', started_at) from l where kind in ('formula', 'pumped') and amount_ml > 0 order by amount_ml desc, started_at limit 1),
    'bl', (select coalesce(sum(left_sec), 0) from l where kind = 'breast'), 'br', (select coalesce(sum(right_sec), 0) from l where kind = 'breast'), 'bn', (select count(*) from l where kind = 'breast'),
    'dia', (select count(*) from l where kind = 'diaper'),
    'pooN', (select count(*) from poo), 'pooF', (select count(*) from poo p where exists (select 1 from f0 where f0.started_at between p.started_at - interval '60 minutes' and p.started_at)),
    'top', (select jsonb_agg(jsonb_build_object('name', q.nm, 'n', q.n) order by q.n desc) from (select coalesce(m.nickname, '가족') nm, count(*) n from l join members m on m.user_id = l.created_by and m.family_id = p_family group by 1 order by 2 desc limit 3) q),
    'busy', (select jsonb_build_object('d', d, 'n', count(*)) from l group by d order by count(*) desc, d desc limit 1))
$function$;
create or replace function public.ai_insight(p_baby uuid) returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare v_fam uuid := private.ai_fam();
begin
  if v_fam is null or not exists (select 1 from babies where id = p_baby and family_id = v_fam) then return null; end if;
  return private.ai_insight(v_fam, p_baby);
end $function$;
revoke all on function private.ai_insight(uuid, uuid) from public, anon, authenticated;
revoke all on function public.ai_insight(uuid) from public, anon;
grant execute on function public.ai_insight(uuid) to authenticated;
