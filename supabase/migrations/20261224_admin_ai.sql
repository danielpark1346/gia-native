-- 동네 소아과 자료(국립중앙의료원)를 동네마다 하루 한 번만 받아 담아 둠 (gia-hosp 함수만 씀)
create table if not exists public.hosp_cache (key text primary key, items jsonb not null, at timestamptz not null default now());
alter table public.hosp_cache enable row level security;

-- 나모 자유 대화 하루 합계(모델별). 누가 물었는지는 없음 → 회원이 탈퇴해도 비용 합계는 남음
create table if not exists public.ai_chat_daily (
  day date not null, model text not null, n int not null default 0, errs int not null default 0,
  tok_in bigint not null default 0, tok_out bigint not null default 0, cost_usd numeric not null default 0, primary key (day, model)
);
alter table public.ai_chat_daily enable row level security;
create or replace function public.ai_chat_done(p_user uuid, p_in int, p_out int, p_cost numeric, p_err boolean default false) returns void
language sql security definer set search_path = public, pg_temp as $$
  update ai_chat_usage set tok_in = tok_in + coalesce(p_in, 0), tok_out = tok_out + coalesce(p_out, 0), cost_usd = cost_usd + coalesce(p_cost, 0),
    errs = errs + p_err::int, n = greatest(0, n - p_err::int)   -- 답을 못 받은 질문은 횟수에서 뺌
  where user_id = p_user and day = (now() at time zone 'Asia/Seoul')::date;
  insert into ai_chat_daily (day, model, n, errs, tok_in, tok_out, cost_usd)
    select (now() at time zone 'Asia/Seoul')::date, c.model, (not p_err)::int, p_err::int, coalesce(p_in, 0), coalesce(p_out, 0), coalesce(p_cost, 0) from ai_chat_config c where c.id = 1
  on conflict (day, model) do update set n = ai_chat_daily.n + excluded.n, errs = ai_chat_daily.errs + excluded.errs, tok_in = ai_chat_daily.tok_in + excluded.tok_in,
    tok_out = ai_chat_daily.tok_out + excluded.tok_out, cost_usd = ai_chat_daily.cost_usd + excluded.cost_usd;
$$;

-- 운영 대시보드: 나모 사용량과 AI 비용 모두 (질문 내용은 볼 수 없음)
create or replace function public.admin_ai(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare d date := (now() at time zone 'Asia/Seoul')::date; k int := greatest(least(coalesce(p_days, 30), 90), 1); m0 date := date_trunc('month', d)::date;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  return jsonb_build_object('today', d, 'dom', extract(day from d)::int, 'dim', extract(day from (m0 + interval '1 month - 1 day'))::int,
    'config', (select to_jsonb(c) from ai_chat_config c where c.id = 1),
    'chat', (select jsonb_build_object('n_today', coalesce(sum(n) filter (where day = d), 0), 'cost_today', coalesce(sum(cost_usd) filter (where day = d), 0), 'errs_today', coalesce(sum(errs) filter (where day = d), 0),
        'n_month', coalesce(sum(n) filter (where day >= m0), 0), 'cost_month', coalesce(sum(cost_usd) filter (where day >= m0), 0), 'errs_month', coalesce(sum(errs) filter (where day >= m0), 0),
        'tok_in', coalesce(sum(tok_in) filter (where day >= m0), 0), 'tok_out', coalesce(sum(tok_out) filter (where day >= m0), 0), 'n_all', coalesce(sum(n), 0), 'cost_all', coalesce(sum(cost_usd), 0)) from ai_chat_daily),
    'people', jsonb_build_object('parents', (select count(distinct user_id) from members where role = 'parent'), 'consent', (select count(*) from ai_consents where chat), 'refused', (select count(*) from ai_consents where not chat),
        'opened', (select count(distinct user_id) from ai_prefs), 'intro', (select count(distinct user_id) from ai_prefs where topics is not null), 'brief', (select count(distinct user_id) from ai_prefs where brief),
        'asked7', (select count(distinct user_id) from ai_chat_usage where day > d - 7 and n > 0)),
    'topics', (select coalesce(jsonb_object_agg(t, c), '{}'::jsonb) from (select t, count(*) c from ai_prefs p, unnest(p.topics) t group by t) x),
    'daily', (select jsonb_agg(jsonb_build_object('day', g.day, 'n', coalesce((select sum(n) from ai_chat_daily x where x.day = g.day), 0), 'chat', coalesce((select sum(cost_usd) from ai_chat_daily x where x.day = g.day), 0),
        'voice', coalesce((select sum(cost_usd) from voice_ai_cases x where x.day = g.day), 0), 'stk', coalesce((select sum(cost_usd) from sticker_ai_jobs x where x.day = g.day), 0)) order by g.day)
      from (select generate_series(d - (k - 1), d, interval '1 day')::date as day) g),
    'month', jsonb_build_object('voice', (select coalesce(sum(cost_usd), 0) from voice_ai_cases where day >= m0), 'voice_n', (select count(*) from voice_ai_cases where day >= m0),
        'stk', (select coalesce(sum(cost_usd), 0) from sticker_ai_jobs where day >= m0), 'stk_n', (select count(*) from sticker_ai_jobs where day >= m0 and status <> 'failed')),
    'users', (select coalesce(jsonb_agg(q.x order by q.n desc), '[]'::jsonb) from (select sum(u.n) n, jsonb_build_object('name', max(mm.nickname), 'family', max(f.baby_name), 'n', sum(u.n), 'today', sum(u.n) filter (where u.day = d), 'cost', sum(u.cost_usd), 'last', max(u.day)) x
        from ai_chat_usage u left join members mm on mm.user_id = u.user_id and mm.family_id = u.family_id left join families f on f.id = u.family_id where u.day > d - k and u.n > 0 group by u.user_id order by 1 desc limit 30) q),
    'sync', (select jsonb_build_object('gov', (select max(at) from gov_sync_log where ok), 'gov_n', (select count(*) from gov_benefits where not gone), 'home', (select max(seen_at) from home_notices), 'home_n', (select count(*) from home_notices where not gone),
        'fin', (select max(seen_at) from fin_products), 'fin_n', (select count(*) from fin_products where not gone), 'hosp', (select max(at) from hosp_cache), 'hosp_n', (select count(*) from hosp_cache))));
end $$;
-- 모델을 바꾸면 단가도 같이 바뀜 (2026-12 Anthropic 가격표, 100만 토큰당 달러)
create or replace function public.admin_ai_config(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  if p ? 'model' and p ->> 'model' not in ('claude-haiku-5-5', 'claude-sonnet-5-6') then raise exception '고를 수 없는 모델이에요'; end if;
  update ai_chat_config set enabled = coalesce((p ->> 'enabled')::boolean, enabled), model = coalesce(p ->> 'model', model),
    price_in = case p ->> 'model' when 'claude-haiku-5-5' then 0.10 when 'claude-sonnet-5-6' then 2 else price_in end,
    price_out = case p ->> 'model' when 'claude-haiku-5-5' then 0.50 when 'claude-sonnet-5-6' then 10 else price_out end,
    user_daily = greatest(least(coalesce((p ->> 'user_daily')::int, user_daily), 500), 0), global_daily = greatest(least(coalesce((p ->> 'global_daily')::int, global_daily), 100000), 0),
    usd_daily = greatest(least(coalesce((p ->> 'usd_daily')::numeric, usd_daily), 1000), 0), updated_at = now() where id = 1;
  return (select to_jsonb(c) from ai_chat_config c where c.id = 1);
end $$;
revoke all on function public.admin_ai(int), public.admin_ai_config(jsonb) from public, anon;
grant execute on function public.admin_ai(int), public.admin_ai_config(jsonb) to authenticated;
revoke all on function public.ai_chat_done(uuid, int, int, numeric, boolean) from public, anon, authenticated;
grant execute on function public.ai_chat_done(uuid, int, int, numeric, boolean) to service_role;
