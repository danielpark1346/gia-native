-- 정리 형식이 바뀌면 앞 번호를 올려 다시 만들게 함
create or replace function private.gov_key(b gov_benefits) returns text language sql immutable set search_path = public, pg_temp as
$$ select md5('v2|' || coalesce(b.name, '') || '|' || coalesce(b.summary, '') || '|' || coalesce(b.target, '') || '|' || coalesce(b.content, '') || '|' || coalesce(b.period, '')) $$;
-- 아침 브리핑: 혜택은 하루에 하나, 자세히. 알림에도 무엇을 받는지 적음
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('private.ai_brief_run'::regproc);
  t := replace(s, 'private.gov_tips(pp, g.stage, g.baby_years)', 'private.gov_tips(pp, g.stage, g.baby_years, 1)');
  t := replace(t, 'left(coalesce(v_tip -> 0, v_gov -> 0) ->> ''name'', 40)', 'left((coalesce(v_tip -> 0, v_gov -> 0) ->> ''name'') || coalesce('': '' || (coalesce(v_tip -> 0, v_gov -> 0) -> ''brief'' ->> ''get''), ''''), 90)');
  if t = s or t !~ 'baby_years, 1\)' or t !~ '''brief''' then raise exception 'brief: 바꿀 곳을 못 찾음'; end if; execute t;
  s := pg_get_functiondef('public.ai_say'::regproc); t := replace(s, 'pg_column_size(it) > 6000', 'pg_column_size(it) > 14000');
  if t = s then raise exception 'ai_say: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
-- 방금 집어 간 것은 뒤로: 동시에 돌아도 같은 것을 두 번 정리하지 않음
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.gov_brief_todo'::regproc);
  t := replace(s, 'order by b.score desc, b.id limit', 'order by b.brief_try, b.score desc, b.id limit');
  if t = s then raise exception 'not found'; end if; execute t; end $do$;
-- 이미 끝난 것, 회사·자영업자만 되는 것은 목록에서 뺌
create or replace function private.gov_over(t text) returns boolean language sql stable set search_path = pg_temp as $$
  select coalesce(max(m[1] || lpad(m[2], 2, '0') || lpad(m[3], 2, '0')) < to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD'), false)
  from regexp_matches(coalesce(t, ''), '(20\d\d)\s*[.년/-]\s*(\d{1,2})\s*[.월/-]\s*(\d{1,2})', 'g') m $$;
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('private.gov_items'::regproc);
  t := replace(s, 'and (b.brief is null or not (', 'and (b.brief is null or not ((b.brief ->> ''until'' ~ ''까지|마감'' and private.gov_over(b.brief ->> ''until'')) or (coalesce(b.brief ->> ''who'', '''') || coalesce(b.brief ->> ''get'', '''')) ~ ''사업주|대상기업|자영업|프리랜서|회사에'' or ');
  if t = s then raise exception 'gov_items'; end if; execute t; end $do$;
