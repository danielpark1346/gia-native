-- 에러 수집을 사용자가 많아도 견디게:
--  · 같은 에러(버전·종류·위치·내용이 같음)는 사람이 달라도 한 줄로 합쳐 횟수만 올림 (예전: 사람마다·1시간마다 새 줄)
--  · 아주 자주 나는 에러(100번 넘음)는 10번 중 1번만 기록하고 10씩 더함 → 횟수는 거의 맞고 DB 쓰기는 1/10
--  · 기기 하나당 10분에 보낼 수 있는 횟수 제한(5번), 새 에러 줄은 1분에 100개까지
--    (예전: 1분에 300줄이 넘으면 '새로운 다른 에러'까지 다 버려졌음)
alter table public.client_errors add column if not exists users int not null default 1;

create or replace function public.log_client_errors(p_items jsonb, p_ver text default null, p_platform text default null, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
declare it jsonb; n int := 0; s text; uid uuid := auth.uid(); v text := left(coalesce(p_ver, ''), 40); pl text := left(coalesce(p_platform, ''), 20);
  ex record; who text := coalesce(auth.uid()::text, md5(coalesce(p_ua, '')));
begin
  if jsonb_typeof(p_items) <> 'array' then return; end if;
  if not public.rate_take_srv('err:' || who, 5, 600) then return; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    n := n + 1; exit when n > 30;
    s := md5(v || '|' || coalesce(it->>'k', '') || '|' || left(coalesce(it->>'w', ''), 200) || '|' || left(coalesce(it->>'m', ''), 300));
    select id, hits, user_id into ex from client_errors where sig = s and resolved_at is null order by last_at desc limit 1;
    if found then
      if ex.hits < 100 or random() < 0.1 then
        update client_errors set hits = hits + case when ex.hits < 100 then 1 else 10 end, last_at = now(),
          users = users + case when uid is distinct from ex.user_id then 1 else 0 end   -- 대략적인 사람 수(정확한 중복 제거는 안 함)
        where id = ex.id;
      end if;
    elsif public.rate_take_srv('err:new', 100, 60) then
      insert into client_errors(user_id, app_ver, platform, kind, where_at, msg, stack, page, ua, sig)
      values (uid, v, pl, left(coalesce(it->>'k', ''), 20), left(coalesce(it->>'w', ''), 200), left(coalesce(it->>'m', ''), 500),
              left(coalesce(it->>'s', ''), 3000), left(coalesce(it->>'u', ''), 200), left(coalesce(p_ua, ''), 300), s);
    end if;
  end loop;
end $$;
