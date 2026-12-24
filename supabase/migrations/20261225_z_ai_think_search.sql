-- 나모: 진짜 질문은 생각하는 중간 모델(Sonnet), 가벼운 말은 싼 모델(Haiku). 혜택·청약 카드 내용도 다음 대화에 넘김(동네 이름은 gia-ai 가 가림)
alter table public.ai_chat_config add column if not exists light_model text, add column if not exists light_in numeric, add column if not exists light_out numeric;
create or replace function private.ai_card_text(p_k text, p_body text, p_data jsonb, p_all boolean) returns text language sql immutable set search_path to 'public', 'pg_temp' as $$
  select case
    when p_data ->> 'undone' = 'true' or p_data ->> 'cancel' = 'true' then null
    when p_k = 'ev' and p_all and p_data ? 'ev' then left(concat_ws(' ', p_data -> 'ev' ->> 'title', p_data -> 'ev' ->> 'day', p_data -> 'ev' ->> 'time'), 120)
    when p_k in ('rec', 'ev') and p_all then left(concat_ws(' · ', p_body, p_data ->> 'sub'), 160)
    -- 혜택: 번호를 붙여 이름과 종류. 청약: 단지 이름에 동네가 드러나서 이름은 빼고 종류와 날짜만
    when p_k in ('gov', 'wed') and p_all then left((select string_agg(o || ') ' || concat_ws(': ', x ->> 't', left(x ->> 's', 60)), ' / ' order by o) from jsonb_array_elements(case when jsonb_typeof(p_data -> 'rows') = 'array' then p_data -> 'rows' else '[]'::jsonb end) with ordinality t(x, o) where o <= 10), 900)
    when p_k = 'home' and p_all then left((select string_agg(o || ') ' || concat_ws(' · ', x ->> 'h', left(x ->> 's', 130)), ' / ' order by o) from jsonb_array_elements(case when jsonb_typeof(p_data -> 'rows') = 'array' then p_data -> 'rows' else '[]'::jsonb end) with ordinality t(x, o) where o <= 8), 900)
    when p_k in ('fin', 'finRent', 'finMort', 'loan', 'due', 'age') or (p_all and p_k in ('vax', 'feed', 'next', 'sleep', 'night', 'diaper', 'week', 'event', 'growth', 'insight')) then
      left(concat_ws(' / ', coalesce(p_data ->> 'title', p_body),
        (select string_agg(concat_ws(': ', x ->> 'l', x ->> 'v') || coalesce(' [' || nullif(x ->> 'd', '') || ']', ''), ' / ' order by o) from jsonb_array_elements(case when jsonb_typeof(p_data -> 'kpis') = 'array' then p_data -> 'kpis' else '[]'::jsonb end) with ordinality t(x, o) where o <= 6),
        (select string_agg(concat_ws(': ', x ->> 't', left(x ->> 's', 90)), ' / ' order by o) from jsonb_array_elements(case when jsonb_typeof(p_data -> 'rows') = 'array' then p_data -> 'rows' else '[]'::jsonb end) with ordinality t(x, o) where o <= 6),
        case when p_k in ('next', 'feed') then p_data ->> 'note' end), 500)
  end
$$;
do $do$
declare s text := pg_get_functiondef('public.ai_chat_begin(uuid, uuid, uuid)'::regprocedure); t text;
begin
  if position('''light''' in s) > 0 then return; end if;
  t := replace(s, $a$'price_out', c.price_out,$a$, $a$'price_out', c.price_out, 'light', case when c.light_model is not null then jsonb_build_object('model', c.light_model, 'in', c.light_in, 'out', c.light_out) end,
    'place', (select jsonb_build_array(p.sido, p.sgg) from ai_prefs p where p.user_id = p_user and p.family_id = p_family),$a$);
  if t = s then raise exception 'ai_chat_begin 모양이 달라서 고치지 않음'; end if;
  execute t;
end $do$;
-- 어느 모델이 답했는지까지 적음
create or replace function public.ai_chat_done_m(p_user uuid, p_model text, p_in integer, p_out integer, p_cost numeric, p_err boolean default false) returns void language sql security definer set search_path to 'public', 'pg_temp' as $$
  update ai_chat_usage set tok_in = tok_in + coalesce(p_in, 0), tok_out = tok_out + coalesce(p_out, 0), cost_usd = cost_usd + coalesce(p_cost, 0),
    errs = errs + p_err::int, n = greatest(0, n - p_err::int)
  where user_id = p_user and day = (now() at time zone 'Asia/Seoul')::date;
  insert into ai_chat_daily (day, model, n, errs, tok_in, tok_out, cost_usd)
    values ((now() at time zone 'Asia/Seoul')::date, left(p_model, 60), (not p_err)::int, p_err::int, coalesce(p_in, 0), coalesce(p_out, 0), coalesce(p_cost, 0))
  on conflict (day, model) do update set n = ai_chat_daily.n + excluded.n, errs = ai_chat_daily.errs + excluded.errs, tok_in = ai_chat_daily.tok_in + excluded.tok_in,
    tok_out = ai_chat_daily.tok_out + excluded.tok_out, cost_usd = ai_chat_daily.cost_usd + excluded.cost_usd;
$$;
revoke all on function public.ai_chat_done_m(uuid, text, integer, integer, numeric, boolean) from public, anon, authenticated;
grant execute on function public.ai_chat_done_m(uuid, text, integer, integer, numeric, boolean) to service_role;
