-- 가족 스페이스 이름(다른 가족 대화방 목록·아기 전환)에 성 없는 아기 이름(baby_first)을 씀.
-- (앱이 '박'을 떼서 추측하던 것 대신. 이름 칸이 비면 전체 이름)
do $$
declare fn text; d text;
begin
  foreach fn in array array['public.my_chat_overview()', 'public.my_babies()'] loop
    d := pg_get_functiondef(fn::regprocedure);
    if position('f.baby_name as space_name' in d) = 0 then raise exception '% : 바꿀 곳 없음', fn; end if;
    d := replace(d, 'f.baby_name as space_name', 'coalesce(nullif(f.baby_first, ''''), f.baby_name) as space_name');
    execute d;
  end loop;
end $$;
