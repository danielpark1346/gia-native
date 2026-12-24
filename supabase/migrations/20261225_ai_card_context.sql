-- 나모: 방금 보여 준 카드의 내용(제목·값)을 다음 대화에 함께 넘김. "두 개 다 꼭 해야 해?"처럼 이어서 묻는 말에 답할 수 있게.
-- 누구나 보는 정보(금리·신청 기한)는 대화 동의만으로, 우리 집 기록(접종·수유·잠·일정·성장)은 '일정·기록 읽고 답하기'에 동의한 사람만.
-- 사진·댓글·좋아요·접속·건강기록과 사는 곳이 드러나는 카드(혜택·청약·소아과)는 넘기지 않음
create or replace function private.ai_card_text(p_k text, p_body text, p_data jsonb, p_all boolean) returns text language sql immutable set search_path to 'public', 'pg_temp' as $$
  select case
    when p_data ->> 'undone' = 'true' or p_data ->> 'cancel' = 'true' then null
    when p_k = 'ev' and p_all and p_data ? 'ev' then left(concat_ws(' ', p_data -> 'ev' ->> 'title', p_data -> 'ev' ->> 'day', p_data -> 'ev' ->> 'time'), 120)
    when p_k in ('rec', 'ev') and p_all then left(concat_ws(' · ', p_body, p_data ->> 'sub'), 160)
    when p_k in ('fin', 'finRent', 'finMort', 'loan', 'due', 'age') or (p_all and p_k in ('vax', 'feed', 'next', 'sleep', 'night', 'diaper', 'week', 'event', 'growth', 'insight')) then
      left(concat_ws(' / ', coalesce(p_data ->> 'title', p_body),
        (select string_agg(concat_ws(': ', x ->> 'l', x ->> 'v') || coalesce(' [' || nullif(x ->> 'd', '') || ']', ''), ' / ' order by o) from jsonb_array_elements(case when jsonb_typeof(p_data -> 'kpis') = 'array' then p_data -> 'kpis' else '[]'::jsonb end) with ordinality t(x, o) where o <= 6),
        (select string_agg(concat_ws(': ', x ->> 't', left(x ->> 's', 90)), ' / ' order by o) from jsonb_array_elements(case when jsonb_typeof(p_data -> 'rows') = 'array' then p_data -> 'rows' else '[]'::jsonb end) with ordinality t(x, o) where o <= 6),
        case when p_k in ('next', 'feed') then p_data ->> 'note' end), 500)
  end
$$;
revoke all on function private.ai_card_text(text, text, jsonb, boolean) from public, anon, authenticated;
do $do$
declare s text := pg_get_functiondef('public.ai_chat_begin(uuid, uuid, uuid)'::regprocedure); t text;
begin
  if position('ai_card_text' in s) > 0 then return; end if;
  t := replace(s, $a$'k', k) order by id)$a$, $a$'k', k, 'c', case when k is not null then private.ai_card_text(k, body, data, exists (select 1 from ai_consents q where q.user_id = p_user and q.chat and q.data)) end) order by id)$a$);
  t := replace(t, $a$select id, role, body, case when role = 'me'$a$, $a$select id, role, body, data, case when role = 'me'$a$);
  if t = s or position('role, body, data, case' in t) = 0 or position('ai_card_text' in t) = 0 then raise exception 'ai_chat_begin 모양이 달라서 고치지 않음'; end if;
  execute t;
end $do$;
