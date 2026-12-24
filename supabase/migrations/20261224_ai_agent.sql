-- 나모가 대화의 흐름을 알도록: 최근 3시간, 12줄까지. 앱이 보여 준 카드는 내용 없이 '무엇을 보여 줬는지'(k)만 넘김
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.ai_chat_begin'::regproc);
  t := replace(s, $a$jsonb_agg(jsonb_build_object('role', role, 'body', left(body, 500)) order by id)$a$, $a$jsonb_agg(jsonb_build_object('role', role, 'body', case when k is null then left(body, 500) else '' end, 'k', k) order by id)$a$);
  t := replace(t, $a$select id, role, body from ai_msgs where user_id = p_user and family_id = p_family and kind = 'text' and coalesce(data ->> 'intro', '') <> 'true' and created_at > now() - interval '30 minutes' order by id desc limit 6) x)$a$,
    $a$select id, role, body, case when role = 'me' then null when kind = 'rec' then 'rec' when data ? 'ev' then 'ev' when kind = 'text' and coalesce(data ->> 'intro', '') <> 'true' then null else coalesce(data -> 'ctx' ->> 'what', data -> 'ctx' ->> 'k', data ->> 'card', kind) end as k
      from ai_msgs where user_id = p_user and family_id = p_family and not (role = 'me' and (kind <> 'text' or coalesce(data ->> 'intro', '') = 'true')) and created_at > now() - interval '3 hours' order by id desc limit 12) x),
    'call', (select coalesce(nullif(trim(baby_first), ''), nullif(trim(baby_name), ''), '') from babies where id = b.id)$a$);
  if t = s or position($a$'call'$a$ in t) = 0 or position('3 hours' in t) = 0 or position($a$'k', k$a$ in t) = 0 then raise exception '바꿀 곳을 못 찾음'; end if; execute t; end $do$;
