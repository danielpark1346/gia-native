-- 정부·지자체 혜택: 공공데이터포털 '대한민국 공공서비스(혜택) 정보'를 하루 한 번 받아 와(gov-sync 함수) 임신·출산·영유아 관련만 저장.
-- 지아 AI가 아기 상태(출산 전·신생아·영유아)와 사는 곳(시·도, 시·군·구)에 맞춰 보여줌. 대상인지 단정하지 않고 '확인해 보세요'로 안내.
create table if not exists public.gov_benefits (
  id text primary key,                    -- 서비스ID
  name text not null,
  field text,                             -- 서비스분야
  summary text,                           -- 서비스목적요약
  target text,                            -- 지원대상
  content text,                           -- 지원내용
  kind text,                              -- 지원유형 (현금·현물·서비스 등)
  period text,                            -- 신청기한 (문장)
  how text,                               -- 신청방법
  org text,                               -- 소관기관명
  org_type text,                          -- 소관기관유형 (중앙행정기관·공공기관·광역시도·시군구 …)
  url text,                               -- 상세조회URL
  src_updated text,                       -- 원문 수정일시
  stages text[] not null default '{}',    -- preg(임신) · birth(출산) · infant(영유아)
  score int not null default 0,           -- 아기 키우는 집에 얼마나 가까운 내용인지 (정렬용)
  age_min int,                            -- 지원조건의 나이 범위(없으면 제한 없음). 부모 나이일 수도, 아이 나이일 수도 있음
  age_max int,
  first_seen timestamptz not null default now(),   -- 처음 목록에 나타난 때 (새 혜택 알림용)
  seen_at timestamptz not null default now(),   -- 마지막으로 원문 목록에 있던 때
  gone boolean not null default false,          -- 원문 목록에서 빠짐 (지우지 않고 표시만)
  updated_at timestamptz not null default now()
);
create index if not exists gov_benefits_org on public.gov_benefits (org_type, org) where not gone;
alter table public.gov_benefits enable row level security;

create table if not exists public.gov_sync_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  ok boolean not null,
  total int, kept int, note text
);
alter table public.gov_sync_log enable row level security;

alter table public.ai_prefs add column if not exists sido text;   -- 사는 곳: 시·도 (소관기관명 그대로)
alter table public.ai_prefs add column if not exists sgg text;    -- 사는 곳: 시·군·구 (소관기관명 그대로)
alter table public.ai_prefs add column if not exists birth_year int;          -- 엄마·아빠가 태어난 해 (선택)
alter table public.ai_prefs add column if not exists gov_asked boolean not null default false;   -- 사는 곳·태어난 해를 물어봤고 답했거나 건너뜀
alter table public.ai_prefs add column if not exists gov_seen timestamptz;    -- 여기까지 나온 혜택은 이미 알려줌

-- 하루 한 번 받아 오는 함수를 깨움 (새벽 4시 10분, 한국 시간)
create or replace function private.gov_sync_kick() returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_secret text;
begin
  select hook_secret into v_secret from push_config where id = 1;
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://xrnlmqfcojiupshfuhdc.supabase.co/functions/v1/gov-sync',
    body := jsonb_build_object('run', true),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 10000);
end $$;

-- 시·도 이름(기관명 맨 앞). 못 알아보면 null
create or replace function private.gov_sido(p_org text) returns text
language sql immutable set search_path = '' as $$
  select (regexp_match(coalesce(p_org, ''), '^(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도)'))[1]
$$;

-- 앱: 고를 수 있는 지역 (받아 온 자료에 있는 기관명 그대로)
create or replace function public.gov_regions() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if private.ai_fam() is null then return null; end if;
  return jsonb_build_object(
    'sido', coalesce((select jsonb_agg(o order by o) from (select distinct org o from gov_benefits where not gone and org_type = '광역시도' and org is not null) x), '[]'::jsonb),
    'sgg', coalesce((select jsonb_agg(jsonb_build_object('org', o, 'sido', private.gov_sido(o)) order by o) from (select distinct org o from gov_benefits where not gone and org_type = '시군구' and org is not null) x), '[]'::jsonb));
end $$;

-- 이 집 아기의 시기: preg(출산 전) · birth(태어난 지 두 달 안) · infant(그 뒤). 가장 어린 아기 기준
create or replace function private.gov_stage(p_family uuid, out stage text, out baby_years int)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_days int; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  select min(v_today - baby_birth) into v_days from babies where family_id = p_family and baby_birth is not null;
  if v_days is null then stage := 'preg'; baby_years := 0;
  else stage := case when v_days <= 60 then 'birth' else 'infant' end; baby_years := greatest(v_days, 0) / 365; end if;
end $$;

-- 이 사람에게 해당할 수 있는 혜택 (우리 동네 → 시·도 → 전국 순서). p_since 가 있으면 그 뒤에 새로 나타난 것만
-- 나이 조건: 아이 나이(상한 12세 이하)나 부모 나이(하한 15세 이상)인 것이 분명할 때만 거름. 애매하면 보여줌(안내는 '확인해 보세요')
create or replace function private.gov_items(p ai_prefs, p_stage text, p_baby_years int, p_since timestamptz default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with st as (select case p_stage when 'preg' then array['preg', 'birth'] when 'birth' then array['birth', 'infant'] else array['infant'] end as a),
  age as (select case when p.birth_year is null then null else extract(year from now() at time zone 'Asia/Seoul')::int - p.birth_year end as parent)
  select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'org', y.org, 'kind', y.kind, 'summary', y.summary, 'period', y.period, 'url', y.url, 'grp', y.grp) order by y.grp, y.rk), '[]'::jsonb)
  from (
    select b.id, b.name, b.org, b.kind, left(b.summary, 90) as summary, left(b.period, 60) as period, b.url,
      case when b.org_type = '시군구' then 0 when b.org_type = '광역시도' then 1 else 2 end as grp,
      row_number() over (partition by case when b.org_type = '시군구' then 0 when b.org_type = '광역시도' then 1 else 2 end
        order by (b.stages[1] = (select a[1] from st)) desc, b.score desc, b.name) as rk
    from gov_benefits b, age
    where not b.gone and b.stages && (select a from st)
      and (p_since is null or b.first_seen > p_since)
      and (b.org_type in ('중앙행정기관', '공공기관') or (b.org_type = '광역시도' and b.org = p.sido) or (b.org_type = '시군구' and b.org = p.sgg))
      and case
        when b.age_max is not null and b.age_max <= 12 then p_baby_years between coalesce(b.age_min, 0) and b.age_max          -- 아이 나이 조건이 분명한 것
        when coalesce(b.age_min, 0) >= 15 and age.parent is not null then age.parent between b.age_min and coalesce(b.age_max, 200)   -- 부모 나이 조건이 분명한 것
        else true end                                                                                                       -- 누구 나이인지 알 수 없으면 보여줌
  ) y where y.rk <= case when y.grp = 2 then 6 else 5 end
$$;

-- 앱: 우리 집에 해당할 수 있는 혜택
create or replace function public.gov_list() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam(); p ai_prefs; g record; v_as timestamptz;
begin
  if v_fam is null then return null; end if;
  select * into p from ai_prefs where user_id = auth.uid() and family_id = v_fam;
  select * into g from private.gov_stage(v_fam);
  select max(at) into v_as from gov_sync_log where ok;
  return jsonb_build_object('as_of', case when v_as is null then null else (extract(epoch from v_as) * 1000)::bigint end,
    'sido', p.sido, 'sgg', p.sgg, 'stage', g.stage, 'items', private.gov_items(p, g.stage, g.baby_years));
end $$;

-- 설정 저장에 사는 곳(sido·sgg)을 더함
create or replace function public.ai_prefs_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam(); r ai_prefs;
begin
  if v_fam is null or p is null or jsonb_typeof(p) <> 'object' then return null; end if;
  insert into ai_prefs (user_id, family_id) values (auth.uid(), v_fam) on conflict do nothing;
  update ai_prefs set
    talk = case when jsonb_typeof(p -> 'talk') = 'boolean' then (p ->> 'talk')::boolean else talk end,
    brief = case when jsonb_typeof(p -> 'brief') = 'boolean' then (p ->> 'brief')::boolean else brief end,
    due = case when jsonb_typeof(p -> 'due') = 'boolean' then (p ->> 'due')::boolean else due end,
    quiet = case when jsonb_typeof(p -> 'quiet') = 'boolean' then (p ->> 'quiet')::boolean else quiet end,
    brief_min = case when jsonb_typeof(p -> 'brief_min') = 'number' and (p ->> 'brief_min')::numeric between 0 and 1439 then (p ->> 'brief_min')::numeric::int else brief_min end,
    sido = case when p ? 'sido' then nullif(left(p ->> 'sido', 40), '') else sido end,
    sgg = case when p ? 'sgg' then nullif(left(p ->> 'sgg', 60), '') else sgg end,
    birth_year = case when p ? 'birth_year' then (case when jsonb_typeof(p -> 'birth_year') = 'number' and (p ->> 'birth_year')::numeric between 1940 and 2015 then (p ->> 'birth_year')::numeric::int end) else birth_year end,
    gov_asked = case when jsonb_typeof(p -> 'gov_asked') = 'boolean' then (p ->> 'gov_asked')::boolean else gov_asked end,
    gov_seen = case when (p ? 'sido' or p ? 'sgg') then now() else gov_seen end,   -- 지역을 정한 뒤에 새로 생긴 것만 '새 혜택'으로 알림
    updated_at = now()
  where user_id = auth.uid() and family_id = v_fam returning * into r;
  return private.ai_prefs_json(r);
end $$;

create or replace function private.ai_prefs_json(p ai_prefs) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('talk', p.talk, 'brief', p.brief, 'brief_min', p.brief_min, 'due', p.due, 'quiet', p.quiet, 'sido', p.sido, 'sgg', p.sgg, 'birth_year', p.birth_year, 'gov_asked', p.gov_asked)
$$;

-- 아침 브리핑에 '새로 올라온 혜택'을 더함 (나머지는 그대로)
create or replace function private.ai_brief_run() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare p record; b record; v_now timestamptz := now(); v_kst timestamp := (now() at time zone 'Asia/Seoul');
  v_today date := (now() at time zone 'Asia/Seoul')::date; v_min int; v_from timestamptz; st jsonb; v_cards jsonb; v_due jsonb; v_left int; v_push boolean;
  v_title text; v_body text; v_name text; n int := 0; v_days int; v_any boolean; v_gov jsonb; g record; pp ai_prefs;
begin
  v_min := extract(hour from v_kst)::int * 60 + extract(minute from v_kst)::int;
  for p in
    select a.* from ai_prefs a join members m on m.user_id = a.user_id and m.family_id = a.family_id and m.role = 'parent'
    where (a.brief or a.due) and a.last_brief is distinct from v_today and v_min >= a.brief_min and v_min < a.brief_min + 120
    for update of a skip locked
  loop
    begin
      v_cards := '[]'::jsonb; v_due := null; v_name := null; v_any := false;
      v_from := (v_today - 1 + time '20:00') at time zone 'Asia/Seoul';   -- 어제 저녁 8시부터
      for b in select id, coalesce(nullif(baby_first, ''), nullif(baby_name, ''), '아기') as name, baby_birth, due_date
               from babies where family_id = p.family_id order by sort nulls last, created_at limit 4 loop
        v_name := coalesce(v_name, b.name);
        if exists (select 1 from baby_logs where baby_id = b.id and started_at > v_now - interval '3 days') then v_any := true; end if;
        st := private.ai_stats(p.family_id, b.id, v_from, v_now);
        v_days := case when b.baby_birth is null then null else v_today - b.baby_birth end;
        v_cards := v_cards || jsonb_build_object('baby', b.id, 'name', b.name, 'days', v_days,
          'dday', case when b.baby_birth is null and b.due_date is not null then b.due_date - v_today end, 'night', st);
        -- 부모급여·아동수당: 태어난 날을 넣어 60일 안에 신청해야 태어난 달부터 받음
        if v_due is null and b.baby_birth is not null and v_days between 0 and 59 then
          v_left := 59 - v_days;
          v_due := jsonb_build_object('baby', b.id, 'name', b.name, 'left', v_left, 'until', b.baby_birth + 59);
        end if;
      end loop;
      update ai_prefs set last_brief = v_today where user_id = p.user_id and family_id = p.family_id;
      if jsonb_array_length(v_cards) = 0 then continue; end if;
      v_push := p.talk and not (p.quiet and (v_min >= 1320 or v_min < 480));
      -- 새로 생긴 혜택 (지역을 알려준 사람에게만, 알려준 뒤에 새로 나타난 것만)
      v_gov := null;
      if p.due and p.gov_seen is not null and (p.sido is not null or p.sgg is not null) then
        select * into g from private.gov_stage(p.family_id);
        select * into pp from ai_prefs where user_id = p.user_id and family_id = p.family_id;
        v_gov := private.gov_items(pp, g.stage, g.baby_years, p.gov_seen);
        if jsonb_array_length(v_gov) = 0 then v_gov := null; end if;
        update ai_prefs set gov_seen = v_now where user_id = p.user_id and family_id = p.family_id;
      end if;
      if p.brief and (v_any or (v_cards -> 0 ->> 'dday') is not null) then
        insert into ai_msgs (family_id, user_id, role, kind, body, data)
          values (p.family_id, p.user_id, 'ai', 'brief', '오늘 ' || v_name || '의 육아 브리핑이 도착했어요',
            jsonb_build_object('cards', v_cards, 'due', case when p.due then v_due end, 'day', v_today, 'gov', v_gov));
        if v_push then
          st := v_cards -> 0 -> 'night';
          v_title := '☀️ ' || v_name || ' 아침 브리핑';
          v_body := case when (v_cards -> 0 ->> 'dday') is not null then '만날 날까지 D-' || (v_cards -> 0 ->> 'dday')
            else '밤사이 수유 ' || (st ->> 'feeds') || '회' || case when (st ->> 'ml')::int > 0 then ' · ' || (st ->> 'ml') || 'ml' else '' end
              || ' · 기저귀 ' || (st ->> 'diapers') || '회' end;
          insert into notify_queue (tbl, record) values ('ai_push', jsonb_build_object('family_id', p.family_id, 'user_id', p.user_id, 'title', v_title, 'body', v_body));
        end if;
        n := n + 1;
      elsif v_gov is not null then   -- 브리핑은 껐지만 혜택 알림은 켜 둔 사람: 새 혜택만 따로
        insert into ai_msgs (family_id, user_id, role, kind, body, data)
          values (p.family_id, p.user_id, 'ai', 'stat', '새 혜택이 ' || jsonb_array_length(v_gov) || '건 올라왔어요', jsonb_build_object('title', '🎁 새로 올라온 혜택', 'gov', v_gov));
        if v_push then
          insert into notify_queue (tbl, record) values ('ai_push', jsonb_build_object('family_id', p.family_id, 'user_id', p.user_id,
            'title', '🎁 새 혜택 ' || jsonb_array_length(v_gov) || '건', 'body', (v_gov -> 0 ->> 'name') || case when jsonb_array_length(v_gov) > 1 then ' 외' else '' end || ' — 대상인지 확인해 보세요.'));
        end if;
        n := n + 1;
      end if;
      -- 신청 기한이 가까운 날(30·14·7·3·1일 전, 마지막 날)은 따로 한 번 더 알림
      if p.due and v_due is not null and (v_due ->> 'left')::int in (30, 14, 7, 3, 1, 0) and p.last_due is distinct from v_today then
        update ai_prefs set last_due = v_today where user_id = p.user_id and family_id = p.family_id;
        insert into ai_msgs (family_id, user_id, role, kind, body, data)
          values (p.family_id, p.user_id, 'ai', 'due', '부모급여·아동수당 신청 기한이 ' || case when (v_due ->> 'left')::int = 0 then '오늘까지예요' else (v_due ->> 'left') || '일 남았어요' end, v_due);
        if v_push then
          insert into notify_queue (tbl, record) values ('ai_push', jsonb_build_object('family_id', p.family_id, 'user_id', p.user_id,
            'title', '📌 부모급여·아동수당 신청 ' || case when (v_due ->> 'left')::int = 0 then '오늘까지' else 'D-' || (v_due ->> 'left') end,
            'body', '태어난 날부터 60일 안에 신청해야 태어난 달 것부터 받을 수 있어요. 이미 신청했다면 이 알림은 끌 수 있어요.'));
        end if;
        n := n + 1;
      end if;
    exception when others then
      raise warning 'ai_brief % %: %', p.user_id, p.family_id, sqlerrm;
    end;
  end loop;
  if n > 0 then begin perform notify_kick_now(); exception when others then null; end; end if;
  return n;
end $$;

revoke all on function private.gov_sync_kick(), private.gov_sido(text), private.gov_stage(uuid), private.gov_items(ai_prefs, text, int, timestamptz) from public, anon, authenticated;
revoke all on function public.gov_regions(), public.gov_list() from public, anon;
grant execute on function public.gov_regions(), public.gov_list() to authenticated;

select cron.schedule('gia-gov-sync', '10 19 * * *', 'select private.gov_sync_kick()');
