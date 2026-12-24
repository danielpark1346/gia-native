-- 지아 AI 첫인사: 알고 싶은 소식을 고르고(topics), 아이 수·혼인신고 날짜도 알려줄 수 있음. 고른 소식만 아침에 알려주고, 아이 수로 다자녀 혜택을 가림
alter table public.ai_prefs add column if not exists topics text[];      -- null: 아직 안 물어봄 / 빈 것: 전부
alter table public.ai_prefs add column if not exists kids int;
alter table public.ai_prefs add column if not exists married_on date;
create or replace function private.ai_topic(p_topics text[], p_k text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(cardinality(p_topics), 0) = 0 or p_k = any(p_topics) $$;
revoke all on function private.ai_topic(text[], text) from public, anon, authenticated;

do $do$
declare s text; t text;
begin
  -- ① 설정 보기·저장
  s := pg_get_functiondef('private.ai_prefs_json(ai_prefs)'::regprocedure);
  t := replace(s, $a$'spouse_year', p.spouse_year)$a$, $a$'spouse_year', p.spouse_year, 'topics', p.topics, 'kids', p.kids, 'married_on', p.married_on)$a$); if t = s then raise exception 'a1'; end if; execute t;
  s := pg_get_functiondef('public.ai_prefs_set(jsonb)'::regprocedure);
  t := replace(s, '    gov_asked = case when', $a$    married_on = case when p ? 'married_on' then (case when p ->> 'married_on' ~ '^(19[7-9]|20[0-9])[0-9]-[01][0-9]-[0-3][0-9]$' then (p ->> 'married_on')::date end) when p ? 'married_year' or p ? 'married' then null else married_on end,
    kids = case when p ? 'kids' then (case when jsonb_typeof(p -> 'kids') = 'number' and (p ->> 'kids')::numeric between 0 and 15 then (p ->> 'kids')::numeric::int end) else kids end,
    topics = case when jsonb_typeof(p -> 'topics') = 'array' then (select coalesce(array_agg(distinct x), '{}') from jsonb_array_elements_text(p -> 'topics') x where x in ('gov', 'wed', 'home', 'loan', 'save', 'vax')) else topics end,
    gov_asked = case when$a$); if t = s then raise exception 'a2'; end if; execute t;
  -- ② 혜택 고르기: 아이 수를 알면 '셋째부터'·'둘째부터·다자녀'를 맞는 집에만, 맞으면 위로
  s := pg_get_functiondef('private.gov_items(ai_prefs,text,integer,timestamptz)'::regprocedure);
  t := replace(s, 'order by b.score desc,', $a$order by b.score + case when p.kids >= 2 and b.name || ' ' || coalesce(b.summary, '') ~ '다자녀|다둥이|둘째|[2두] ?자녀' then 6 else 0 end desc,$a$); if t = s then raise exception 'a3'; end if; s := t;
  t := replace(s, 'and b.score > case', $a$and case when p.kids is null then true
        when b.name || ' ' || coalesce(b.summary, '') ~ '첫째|신혼|저소득' then true
        when b.name || ' ' || coalesce(b.summary, '') ~ '둘째|다자녀|다둥이|[2두] ?자녀' then p.kids >= 2
        when b.name || ' ' || coalesce(b.summary, '') ~ '셋째|넷째|[3세] ?자녀' then p.kids >= 3 else true end
      and b.score + case when p.kids >= 2 and b.name || ' ' || coalesce(b.summary, '') ~ '다자녀|다둥이|둘째|[2두] ?자녀' then 6 else 0 end > case$a$); if t = s then raise exception 'a4'; end if; execute t;
  -- ③ 아침 브리핑: 고른 소식만
  s := pg_get_functiondef('private.ai_brief_run()'::regprocedure);
  t := replace(s, 'if p.due and p.gov_seen is not null and', $a$if p.due and private.ai_topic(p.topics, 'gov') and p.gov_seen is not null and$a$); if t = s then raise exception 'a5'; end if; s := t;
  t := replace(s, 'if p.due and p.sido is not null then', $a$if p.due and private.ai_topic(p.topics, 'home') and p.sido is not null then$a$); if t = s then raise exception 'a6'; end if; s := t;
  t := replace(s, 'case when p.brief then private.vax_due', $a$case when p.brief and private.ai_topic(p.topics, 'vax') then private.vax_due$a$); if t = s then raise exception 'a7'; end if; execute t;
end $do$;

-- 첫인사에서 답한 것(사는 곳·태어난 해·혼인신고·아이 수)은 자유 대화의 '최근 대화'에 넣지 않음 → AI 회사로 보내지 않음
do $do$
declare s text := pg_get_functiondef('public.ai_chat_begin(uuid,uuid,uuid)'::regprocedure); t text;
begin
  t := replace(s, $a$and kind = 'text' and created_at$a$, $a$and kind = 'text' and coalesce(data ->> 'intro', '') <> 'true' and created_at$a$);
  if t = s then raise exception 'x1'; end if; execute t;
end $do$;
