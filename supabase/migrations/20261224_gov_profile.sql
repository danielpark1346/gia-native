-- 지아 AI: ① 부부 정보(혼인신고·혼인한 해·배우자 태어난 해)와 신혼·부부 혜택 ② 지역 묶기 고침 ③ 아침 브리핑에 접종·검진
alter table public.ai_prefs add column if not exists married boolean;       -- 혼인신고를 했는지 (모르면 null)
alter table public.ai_prefs add column if not exists married_year int;      -- 혼인신고를 한 해
alter table public.ai_prefs add column if not exists spouse_year int;       -- 배우자가 태어난 해
alter table public.ai_prefs add column if not exists vax_told jsonb not null default '{}'::jsonb;   -- 접종·검진: 무엇을 어디까지 알려줬는지 {키: 'due'|'late'}

-- 시·도 이름: 받아 온 자료에 있는 시·도 기관명 가운데 이 기관명의 앞부분인 것 (새로 생긴 시·도 이름도 저절로 따라감)
create or replace function private.gov_sido(p_org text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select s.org from (select distinct org from gov_benefits where org_type = '광역시도' and not gone and org is not null) s
  where p_org like s.org || ' %' order by length(s.org) desc limit 1
$$;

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
    married = case when p ? 'married' then (case when jsonb_typeof(p -> 'married') = 'boolean' then (p ->> 'married')::boolean end) else married end,
    married_year = case when p ? 'married_year' then (case when jsonb_typeof(p -> 'married_year') = 'number' and (p ->> 'married_year')::numeric between 1970 and 2100 then (p ->> 'married_year')::numeric::int end) else married_year end,
    spouse_year = case when p ? 'spouse_year' then (case when jsonb_typeof(p -> 'spouse_year') = 'number' and (p ->> 'spouse_year')::numeric between 1940 and 2015 then (p ->> 'spouse_year')::numeric::int end) else spouse_year end,
    gov_asked = case when jsonb_typeof(p -> 'gov_asked') = 'boolean' then (p ->> 'gov_asked')::boolean else gov_asked end,
    gov_seen = case when (p ? 'sido' or p ? 'sgg') then now() else gov_seen end,   -- 지역을 정한 뒤에 새로 생긴 것만 '새 혜택'으로 알림
    updated_at = now()
  where user_id = auth.uid() and family_id = v_fam returning * into r;
  return private.ai_prefs_json(r);
end $$;

create or replace function private.ai_prefs_json(p ai_prefs) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('talk', p.talk, 'brief', p.brief, 'brief_min', p.brief_min, 'due', p.due, 'quiet', p.quiet, 'sido', p.sido, 'sgg', p.sgg, 'birth_year', p.birth_year, 'gov_asked', p.gov_asked,
    'married', p.married, 'married_year', p.married_year, 'spouse_year', p.spouse_year)
$$;

create or replace function private.gov_items(p ai_prefs, p_stage text, p_baby_years int, p_since timestamptz default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with st as (select case p_stage when 'wed' then array['wed'] when 'preg' then array['preg', 'birth'] when 'birth' then array['birth', 'infant'] else array['infant'] end as a),
  age as (select case when p.birth_year is null then null else extract(year from now() at time zone 'Asia/Seoul')::int - p.birth_year end as parent,
    case when p.spouse_year is null then null else extract(year from now() at time zone 'Asia/Seoul')::int - p.spouse_year end as spouse)
  select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'org', y.org, 'kind', y.kind, 'summary', y.summary, 'period', y.period, 'url', y.url, 'grp', y.grp) order by y.grp, y.rk), '[]'::jsonb)
  from (
    select b.id, b.name, b.org, b.kind, left(b.summary, 90) as summary, left(b.period, 60) as period, b.url,
      case when b.org_type = '시군구' then 0 when b.org_type = '광역시도' then 1 else 2 end as grp,
      row_number() over (partition by case when b.org_type = '시군구' then 0 when b.org_type = '광역시도' then 1 else 2 end
        order by b.score desc, (b.stages[1] = (select a[1] from st)) desc, b.name) as rk
    from gov_benefits b, age
    where not b.gone and b.stages && (select a from st)
      and (p_stage = 'wed' or b.stages[1] <> 'wed')
      and (p_since is null or b.first_seen > p_since)
      and b.score > case when p_stage = 'wed' then 0 else 2 end   -- 일부 가정만 해당하는 것(점수 낮음)은 목록에서 뺌
      and (b.org_type in ('중앙행정기관', '공공기관') or (b.org_type = '광역시도' and b.org = p.sido) or (b.org_type = '시군구' and b.org = p.sgg))
      and case
        when b.age_max is not null and b.age_max <= 12 then p_baby_years between coalesce(b.age_min, 0) and b.age_max          -- 아이 나이 조건이 분명한 것
        when coalesce(b.age_min, 0) >= 15 and age.parent is not null then age.parent between b.age_min and coalesce(b.age_max, 200)   -- 부모 나이 조건이 분명한 것 (부부 중 한 사람이라도 들면 보여줌)
          or coalesce(age.spouse between b.age_min and coalesce(b.age_max, 200), false)
        else true end                                                                                                       -- 누구 나이인지 알 수 없으면 보여줌
  ) y where y.rk <= case when y.grp = 2 then 6 else 5 end
$$;

create or replace function public.gov_list() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam(); p ai_prefs; g record; v_as timestamptz;
begin
  if v_fam is null then return null; end if;
  select * into p from ai_prefs where user_id = auth.uid() and family_id = v_fam;
  select * into g from private.gov_stage(v_fam);
  select max(at) into v_as from gov_sync_log where ok;
  return jsonb_build_object('as_of', case when v_as is null then null else (extract(epoch from v_as) * 1000)::bigint end,
    'sido', p.sido, 'sgg', p.sgg, 'stage', g.stage, 'items', private.gov_items(p, g.stage, g.baby_years),
    -- 신혼·부부 혜택: 혼인신고를 했다고 한 사람에게만 (혼인한 해를 알려줬으면 7년 안일 때 '신혼'으로 표시)
    'wed', case when p.married then private.gov_items(p, 'wed', g.baby_years) else '[]'::jsonb end,
    'newlywed', coalesce(p.married and p.married_year is not null and extract(year from now() at time zone 'Asia/Seoul')::int - p.married_year <= 7, false));
end $$;

-- 표준 예방접종·영유아 검진 일정 (앱의 캘린더와 같은 표). m·d = 태어난 뒤 몇 달·며칠부터, m_to·d_to = 언제까지
create table if not exists public.vax_plan (
  key text primary key, title text not null, kind text not null, m int, d int, m_to int, d_to int
);
alter table public.vax_plan enable row level security;
insert into public.vax_plan (key, title, kind, m, d, m_to, d_to) values
  ('nbs', '선천성 대사이상 검사', 'checkup', null, 2, null, 7),
  ('hearing', '신생아 청각선별검사', 'checkup', null, 0, null, 30),
  ('hepb1', 'B형간염 1차', 'vaccine', 0, null, null, 7),
  ('bcg', '결핵(BCG)', 'vaccine', null, 21, null, 28),
  ('chk1', '영유아 건강검진 1차', 'checkup', null, 14, null, 35),
  ('hepb2', 'B형간염 2차', 'vaccine', 1, null, 2, null),
  ('m2', 'DTaP·폴리오·Hib·폐렴구균·로타 1차', 'vaccine', 2, null, 3, null),
  ('m4', 'DTaP·폴리오·Hib·폐렴구균·로타 2차', 'vaccine', 4, null, 5, null),
  ('chk2', '영유아 건강검진 2차', 'checkup', 4, null, 6, null),
  ('m6', 'DTaP·Hib·폐렴구균·B형간염 3차', 'vaccine', 6, null, 7, null),
  ('ipv3', '폴리오 3차', 'vaccine', 6, null, 18, null),
  ('flu', '인플루엔자', 'vaccine', 6, null, 12, null),
  ('chk3', '영유아 건강검진 3차', 'checkup', 9, null, 12, null),
  ('m12', 'MMR·수두 1차, Hib·폐렴구균 4차', 'vaccine', 12, null, 15, null),
  ('m12b', 'A형간염 1차·일본뇌염 1차', 'vaccine', 12, null, 23, null),
  ('m15', 'DTaP 4차', 'vaccine', 15, null, 18, null),
  ('chk4', '영유아 건강검진 4차', 'checkup', 18, null, 24, null),
  ('oral1', '영유아 구강검진 1차', 'checkup', 18, null, 29, null),
  ('hepa2', 'A형간염 2차', 'vaccine', 18, null, 35, null),
  ('je2', '일본뇌염 추가접종', 'vaccine', 24, null, 35, null),
  ('chk5', '영유아 건강검진 5차', 'checkup', 30, null, 36, null),
  ('oral2', '영유아 구강검진 2차', 'checkup', 30, null, 41, null),
  ('chk6', '영유아 건강검진 6차', 'checkup', 42, null, 48, null),
  ('oral3', '영유아 구강검진 3차', 'checkup', 42, null, 53, null),
  ('y4', 'DTaP 5차·폴리오 4차·MMR 2차', 'vaccine', 48, null, 72, null),
  ('chk7', '영유아 건강검진 7차', 'checkup', 54, null, 60, null),
  ('oral4', '영유아 구강검진 4차', 'checkup', 54, null, 65, null),
  ('chk8', '영유아 건강검진 8차', 'checkup', 66, null, 71, null),
  ('je6', '일본뇌염 사백신 4차', 'vaccine', 72, null, 83, null),
  ('y11', 'Tdap 6차', 'vaccine', 132, null, 155, null),
  ('y12', 'HPV·일본뇌염 사백신 5차', 'vaccine', 144, null, 155, null)
on conflict (key) do update set title = excluded.title, kind = excluded.kind, m = excluded.m, d = excluded.d, m_to = excluded.m_to, d_to = excluded.d_to;

-- 이 사람에게 오늘 알려줄 접종·검진. 캘린더에 그 일정이 이미 있으면(예약했거나 완료) 알리지 않음.
-- 한 가지는 두 번까지만: 시기가 다가올 때(due) 한 번, 시기가 지났는데 기록이 없을 때(late) 한 번
create or replace function private.vax_due(p_user uuid, p_family uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b record; v record; v_today date := (now() at time zone 'Asia/Seoul')::date; v_from date; v_to date; v_ph text; v_told jsonb; out jsonb := '[]'::jsonb;
begin
  select vax_told into v_told from ai_prefs where user_id = p_user and family_id = p_family;
  v_told := coalesce(v_told, '{}'::jsonb);
  for b in select id, coalesce(nullif(baby_first, ''), nullif(baby_name, ''), '아기') as name, baby_birth from babies
           where family_id = p_family and baby_birth is not null order by sort nulls last, created_at limit 1 loop   -- 캘린더 일정이 가족 단위라 첫 아기 기준
    for v in select * from vax_plan order by coalesce(m, 0) * 30 + coalesce(d, 0) loop
      v_from := case when v.m is not null then (b.baby_birth + make_interval(months => v.m))::date else b.baby_birth + coalesce(v.d, 0) end;
      v_to := case when v.m_to is not null then (b.baby_birth + make_interval(months => v.m_to))::date when v.d_to is not null then b.baby_birth + v.d_to else (v_from + interval '1 month')::date end;
      v_ph := case when v_today > v_to and v_today <= v_to + 45 then 'late' when v_today >= v_from - 7 and v_today <= v_to then 'due' end;
      if v_ph is null or v_told ->> v.key = v_ph or (v_ph = 'due' and v_told ->> v.key = 'late') then continue; end if;
      if exists (select 1 from baby_events e where e.family_id = p_family and e.ref = v.key) then continue; end if;
      out := out || jsonb_build_object('key', v.key, 't', v.title, 'kind', v.kind, 'from', v_from, 'to', v_to, 'late', v_ph = 'late', 'name', b.name);
      v_told := v_told || jsonb_build_object(v.key, v_ph);
      exit when jsonb_array_length(out) >= 4;
    end loop;
  end loop;
  if jsonb_array_length(out) = 0 then return null; end if;
  update ai_prefs set vax_told = v_told where user_id = p_user and family_id = p_family;
  return out;
end $$;

create or replace function private.ai_brief_run() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare p record; b record; v_now timestamptz := now(); v_kst timestamp := (now() at time zone 'Asia/Seoul');
  v_today date := (now() at time zone 'Asia/Seoul')::date; v_min int; v_from timestamptz; st jsonb; v_cards jsonb; v_due jsonb; v_left int; v_push boolean;
  v_title text; v_body text; v_name text; n int := 0; v_days int; v_any boolean; v_gov jsonb; g record; pp ai_prefs; v_vax jsonb;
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
      -- 접종·검진: 이번 주에 받을 것과, 시기가 지났는데 기록이 없는 것 (같은 것을 날마다 묻지 않음)
      v_vax := case when p.brief then private.vax_due(p.user_id, p.family_id) end;
      if p.brief and (v_any or v_vax is not null or (v_cards -> 0 ->> 'dday') is not null) then
        insert into ai_msgs (family_id, user_id, role, kind, body, data)
          values (p.family_id, p.user_id, 'ai', 'brief', '오늘 ' || v_name || '의 육아 브리핑이 도착했어요',
            jsonb_build_object('cards', v_cards, 'due', case when p.due then v_due end, 'day', v_today, 'gov', v_gov, 'vax', v_vax));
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

revoke all on function private.gov_sido(text), private.vax_due(uuid, uuid) from public, anon, authenticated;
