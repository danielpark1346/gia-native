-- 오늘의 혜택: 아침마다 하나씩. 아직 안 알려준 것 중에서 우리 동네·시도·전국의 앞자리 것부터
alter table public.ai_prefs add column if not exists gov_told text[] not null default '{}';
create or replace function private.gov_tip(p ai_prefs, p_stage text, p_years int) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with a as (
    select x.i, x.n, 0 as w from jsonb_array_elements(case when private.ai_topic(p.topics, 'gov') then private.gov_items(p, p_stage, p_years) else '[]'::jsonb end) with ordinality x(i, n)
    union all
    select x.i, x.n, 1 from jsonb_array_elements(case when p.married and private.ai_topic(p.topics, 'wed') then private.gov_items(p, 'wed', p_years) else '[]'::jsonb end) with ordinality x(i, n)),
  r as (select i, w, (i ->> 'grp')::int as g, row_number() over (partition by w, i ->> 'grp' order by n) as k from a)
  select i from r where not (i ->> 'id') = any(p.gov_told) order by k, w, g limit 1
$$;
revoke all on function private.gov_tip(ai_prefs, text, int) from public, anon, authenticated;

do $do$
declare s text := pg_get_functiondef('private.ai_brief_run()'::regprocedure); t text;
begin
  t := replace(s, 'v_vax jsonb; v_home jsonb;', 'v_vax jsonb; v_home jsonb; v_tip jsonb;'); if t = s then raise exception 'b1'; end if; s := t;
  t := replace(s, 'v_gov := private.gov_items(pp, g.stage, g.baby_years, p.gov_seen);', 'v_gov := private.gov_items(pp, g.stage, g.baby_years, p.gov_seen);
        v_gov := (select jsonb_agg(x.i order by x.q) from jsonb_array_elements(v_gov) with ordinality x(i, q) where x.q <= 2 and not (x.i ->> ''id'') = any(p.gov_told));   -- 새 혜택도 하루 두 개까지');
  if t = s then raise exception 'b2'; end if; s := t;
  t := replace(s, 'if jsonb_array_length(v_gov) = 0 then v_gov := null; end if;', 'if coalesce(jsonb_array_length(v_gov), 0) = 0 then v_gov := null; end if;'); if t = s then raise exception 'b3'; end if; s := t;
  t := replace(s, '      -- 새로 올라온 청약 공고', $a$      -- 오늘의 혜택: 새 혜택이 없는 날, 아직 안 알려준 것 중 하나
      v_tip := null;
      if p.brief and p.due and v_gov is null and (private.ai_topic(p.topics, 'gov') or private.ai_topic(p.topics, 'wed')) then
        select * into g from private.gov_stage(p.family_id);
        select * into pp from ai_prefs where user_id = p.user_id and family_id = p.family_id;
        v_tip := private.gov_tip(pp, g.stage, g.baby_years);
      end if;
      -- 새로 올라온 청약 공고$a$); if t = s then raise exception 'b4'; end if; s := t;
  t := replace(s, 'if p.brief and (v_any or v_vax is not null or (v_cards -> 0 ->> ''dday'') is not null) then', 'if p.brief and (v_any or v_vax is not null or (v_cards -> 0 ->> ''dday'') is not null or (p.topics is not null and coalesce(v_tip, v_gov, v_home) is not null)) then'); if t = s then raise exception 'b5'; end if; s := t;
  t := replace(s, $a$'vax', v_vax, 'home', v_home));$a$, $a$'vax', v_vax, 'home', v_home, 'tip', v_tip));
        update ai_prefs set gov_told = (gov_told || case when v_tip is not null then array[v_tip ->> 'id'] else coalesce((select array_agg(i ->> 'id') from jsonb_array_elements(v_gov) i), '{}') end) where user_id = p.user_id and family_id = p.family_id and coalesce(v_tip, v_gov) is not null;$a$); if t = s then raise exception 'b6'; end if; s := t;
  t := replace(s, '          insert into notify_queue (tbl, record) values (''ai_push'', jsonb_build_object(''family_id'', p.family_id, ''user_id'', p.user_id, ''title'', v_title, ''body'', v_body));', $a$          if coalesce(v_tip, v_gov -> 0) is not null then v_body := case when v_any or (v_cards -> 0 ->> 'dday') is not null then v_body || ' · ' else '' end || '🎁 ' || left(coalesce(v_tip, v_gov -> 0) ->> 'name', 40); end if;
          insert into notify_queue (tbl, record) values ('ai_push', jsonb_build_object('family_id', p.family_id, 'user_id', p.user_id, 'title', v_title, 'body', v_body));$a$); if t = s then raise exception 'b7'; end if;
  execute t;
end $do$;
-- 오늘의 혜택을 하루 세 개까지
create or replace function private.gov_tips(p ai_prefs, p_stage text, p_years int, p_n int default 3) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with a as (
    select x.i, x.n, 0 as w from jsonb_array_elements(case when private.ai_topic(p.topics, 'gov') then private.gov_items(p, p_stage, p_years) else '[]'::jsonb end) with ordinality x(i, n)
    union all
    select x.i, x.n, 1 from jsonb_array_elements(case when p.married and private.ai_topic(p.topics, 'wed') then private.gov_items(p, 'wed', p_years) else '[]'::jsonb end) with ordinality x(i, n)),
  r as (select i, w, (i ->> 'grp')::int as g, row_number() over (partition by w, i ->> 'grp' order by n) as k from a),
  t as (select i, k, w, g from r where not (i ->> 'id') = any(p.gov_told) order by k, w, g limit p_n)
  select jsonb_agg(i order by k, w, g) from t
$$;
revoke all on function private.gov_tips(ai_prefs, text, int, int) from public, anon, authenticated;
do $do$
declare s text := pg_get_functiondef('private.ai_brief_run()'::regprocedure); t text;
begin
  t := replace(s, 'v_tip := private.gov_tip(pp,', 'v_tip := private.gov_tips(pp,'); if t = s then raise exception 'c1'; end if; s := t;
  t := replace(s, 'where x.q <= 2 and', 'where x.q <= 3 and'); if t = s then raise exception 'c2'; end if; s := t;
  t := replace(s, $a$case when v_tip is not null then array[v_tip ->> 'id'] else coalesce((select array_agg(i ->> 'id') from jsonb_array_elements(v_gov) i), '{}') end$a$, $a$coalesce((select array_agg(i ->> 'id') from jsonb_array_elements(coalesce(v_tip, v_gov)) i), '{}')$a$); if t = s then raise exception 'c3'; end if; s := t;
  t := replace(s, 'if coalesce(v_tip, v_gov -> 0) is not null then', 'if coalesce(v_tip -> 0, v_gov -> 0) is not null then'); if t = s then raise exception 'c4'; end if; s := t;
  t := replace(s, $a$'🎁 ' || left(coalesce(v_tip, v_gov -> 0) ->> 'name', 40);$a$, $a$'🎁 ' || left(coalesce(v_tip -> 0, v_gov -> 0) ->> 'name', 40) || case when jsonb_array_length(coalesce(v_tip, v_gov)) > 1 then ' 외 ' || (jsonb_array_length(coalesce(v_tip, v_gov)) - 1) || '개' else '' end;$a$); if t = s then raise exception 'c5'; end if;
  execute t;
end $do$;

-- 오늘의 혜택: 시·도와 나라에 같은 이름으로 따로 올라온 것(띄어쓰기만 다름)은 한 번만
create or replace function private.gov_tips(p ai_prefs, p_stage text, p_years int, p_n int default 3) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with a as (
    select x.i, x.n, 0 as w from jsonb_array_elements(case when private.ai_topic(p.topics, 'gov') then private.gov_items(p, p_stage, p_years) else '[]'::jsonb end) with ordinality x(i, n)
    union all
    select x.i, x.n, 1 from jsonb_array_elements(case when p.married and private.ai_topic(p.topics, 'wed') then private.gov_items(p, 'wed', p_years) else '[]'::jsonb end) with ordinality x(i, n)),
  r as (select i, w, (i ->> 'grp')::int as g, regexp_replace(i ->> 'name', '[^가-힣0-9A-Za-z]', '', 'g') as nm, row_number() over (partition by w, i ->> 'grp' order by n) as k from a),
  u as (select r.*, row_number() over (partition by nm order by k, w, g) as same from r
    where not (i ->> 'id') = any(p.gov_told)
      and nm not in (select regexp_replace(b.name, '[^가-힣0-9A-Za-z]', '', 'g') from gov_benefits b where b.id = any(p.gov_told))),
  t as (select i, k, w, g from u where same = 1 order by k, w, g limit p_n)
  select jsonb_agg(i order by k, w, g) from t
$$;

-- 이미 아기가 있거나 기다리는 집에 난임 지원을 먼저 권하지 않음 ('다른 혜택 보기' 목록에는 그대로)
do $do$
declare s text := pg_get_functiondef('private.gov_tips(ai_prefs,text,integer,integer)'::regprocedure); t text;
begin
  t := replace(s, 'where not (i ->> ''id'') = any(p.gov_told)', 'where nm !~ ''난임'' and not (i ->> ''id'') = any(p.gov_told)'); if t = s then raise exception 'd1'; end if; execute t;
end $do$;
