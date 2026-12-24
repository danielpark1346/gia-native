-- 지아 AI (육아 비서) 1단계: 엄마·아빠마다 따로 있는 대화방과 알림 설정, 아침 브리핑.
-- 숫자는 모두 여기(코드)에서 계산함. 이 단계에서는 AI 회사로 아기 기록을 보내지 않음.
create table if not exists public.ai_msgs (
  id bigint generated always as identity primary key,
  family_id uuid not null,
  user_id uuid not null,                  -- 이 방의 주인 (엄마·아빠 각자 자기 방)
  role text not null check (role in ('ai', 'me')),
  kind text not null default 'text',      -- text · brief · due · rec · stat
  body text,
  data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ai_msgs_room on public.ai_msgs (user_id, family_id, id desc);
alter table public.ai_msgs enable row level security;

create table if not exists public.ai_prefs (
  user_id uuid not null,
  family_id uuid not null,
  talk boolean not null default true,       -- 먼저 말 걸기(휴대폰 알림). 꺼도 방에는 쌓임
  brief boolean not null default true,      -- 아침 브리핑
  brief_min int not null default 480,       -- 브리핑 시각: 한국 시간 0시부터의 분 (480 = 오전 8시)
  due boolean not null default true,        -- 신청 기한 알림
  quiet boolean not null default true,      -- 밤(오후 10시~오전 8시)에는 휴대폰을 울리지 않음
  read_id bigint not null default 0,        -- 여기까지 읽음
  last_brief date,                          -- 마지막으로 브리핑을 보낸 날(한국 날짜)
  last_due date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, family_id)
);
alter table public.ai_prefs enable row level security;

-- 지금 이 가족의 엄마·아빠인지. 맞으면 가족 번호, 아니면 null
create or replace function private.ai_fam() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select m.family_id from members m where m.user_id = auth.uid() and m.family_id = active_family() and m.role = 'parent'
$$;

create or replace function private.ai_prefs_json(p ai_prefs) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('talk', p.talk, 'brief', p.brief, 'brief_min', p.brief_min, 'due', p.due, 'quiet', p.quiet)
$$;

-- 한 구간의 기록 요약 (엄마·아빠용: 공개 범위와 상관없이 모두 셈)
create or replace function private.ai_stats(p_family uuid, p_baby uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with l as (
    select * from baby_logs where family_id = p_family and baby_id = p_baby and started_at < p_to
      and (started_at >= p_from or (kind = 'sleep' and coalesce(ended_at, p_to) > p_from and started_at > p_from - interval '24 hours'))
  ), s as (   -- 잠: 구간에 걸친 만큼만. 아직 자는 중이면 지금까지
    select greatest(started_at, p_from) a, least(coalesce(ended_at, least(p_to, now())), p_to) b from l where kind = 'sleep'
  )
  select jsonb_build_object(
    'feeds', (select count(*) from l where kind in ('breast', 'formula', 'pumped') and started_at >= p_from),
    'ml', (select coalesce(sum(amount_ml), 0) from l where kind in ('formula', 'pumped') and started_at >= p_from),
    'bottle', (select count(*) from l where kind in ('formula', 'pumped') and started_at >= p_from),
    'breast', (select count(*) from l where kind = 'breast' and started_at >= p_from),
    'breast_min', (select coalesce(round(sum(coalesce(left_sec, 0) + coalesce(right_sec, 0)) / 60.0), 0) from l where kind = 'breast' and started_at >= p_from),
    'diapers', (select count(*) from l where kind = 'diaper' and started_at >= p_from),
    'pee', (select count(*) from l where kind = 'diaper' and detail in ('pee', 'both') and started_at >= p_from),
    'poo', (select count(*) from l where kind = 'diaper' and detail in ('poo', 'both') and started_at >= p_from),
    'sleep_min', (select coalesce(round(sum(extract(epoch from (b - a))) / 60.0), 0) from s where b > a),
    'sleep_n', (select count(*) from s where b > a),
    'sleep_max', (select coalesce(round(max(extract(epoch from (b - a))) / 60.0), 0) from s where b > a),
    'last_feed', (select (extract(epoch from max(started_at)) * 1000)::bigint from l where kind in ('breast', 'formula', 'pumped') and started_at >= p_from))
$$;

-- 앱: 방 열기 (대화 + 설정 + 안 읽은 수). 처음 열면 설정 줄이 생기고, 그때부터 아침 브리핑이 옴
create or replace function public.ai_room(p_after bigint default 0) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam(); p ai_prefs;
begin
  if v_fam is null then return null; end if;
  insert into ai_prefs (user_id, family_id) values (auth.uid(), v_fam) on conflict do nothing;
  select * into p from ai_prefs where user_id = auth.uid() and family_id = v_fam;
  return jsonb_build_object('prefs', private.ai_prefs_json(p), 'read', p.read_id,
    'msgs', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (
      select id, role, kind, body, data, (extract(epoch from created_at) * 1000)::bigint as at
      from ai_msgs where user_id = auth.uid() and family_id = v_fam and id > coalesce(p_after, 0) order by id desc limit 80) x), '[]'::jsonb));
end $$;

-- 앱: 목록에 보여줄 것만 (마지막 말 한 줄 + 안 읽은 수). 설정 줄을 만들지 않음
create or replace function public.ai_peek() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam(); v_read bigint; m record;
begin
  if v_fam is null then return null; end if;
  select read_id into v_read from ai_prefs where user_id = auth.uid() and family_id = v_fam;
  select id, role, kind, body, (extract(epoch from created_at) * 1000)::bigint as at into m from ai_msgs where user_id = auth.uid() and family_id = v_fam order by id desc limit 1;
  return jsonb_build_object('last', case when m.id is null then null else jsonb_build_object('id', m.id, 'role', m.role, 'kind', m.kind, 'body', left(m.body, 80), 'at', m.at) end,
    'unread', (select count(*) from ai_msgs where user_id = auth.uid() and family_id = v_fam and role = 'ai' and id > coalesce(v_read, 0)));
end $$;

-- 앱: 주고받은 말을 남김 (한 번에 4개까지). 돌려주는 것: 새 번호들
create or replace function public.ai_say(p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam(); it jsonb; v_id bigint; ids jsonb := '[]'::jsonb;
begin
  if v_fam is null or p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 4 then return null; end if;
  if (select count(*) from ai_msgs where user_id = auth.uid() and family_id = v_fam and created_at > now() - interval '1 hour') >= 240 then return jsonb_build_object('why', 'rate'); end if;
  for it in select * from jsonb_array_elements(p_items) loop
    if it ->> 'role' not in ('ai', 'me') or it ->> 'kind' not in ('text', 'rec', 'stat', 'due') or pg_column_size(it) > 6000 then return null; end if;
    insert into ai_msgs (family_id, user_id, role, kind, body, data)
      values (v_fam, auth.uid(), it ->> 'role', it ->> 'kind', left(it ->> 'body', 1000), case when jsonb_typeof(it -> 'data') = 'object' then it -> 'data' end)
      returning id into v_id;
    ids := ids || to_jsonb(v_id);
  end loop;
  update ai_prefs set read_id = v_id, updated_at = now() where user_id = auth.uid() and family_id = v_fam;   -- 방 안에서 쓴 것이니 읽은 것
  return jsonb_build_object('ids', ids);
end $$;

-- 앱: 내 방의 말 하나에 표시를 더함 (예: 기록을 되돌렸음)
create or replace function public.ai_mark(p_id bigint, p_patch jsonb) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam();
begin
  if v_fam is null or p_patch is null or jsonb_typeof(p_patch) <> 'object' or pg_column_size(p_patch) > 500 then return false; end if;
  update ai_msgs set data = coalesce(data, '{}'::jsonb) || p_patch where id = p_id and user_id = auth.uid() and family_id = v_fam;
  return found;
end $$;

create or replace function public.ai_read() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam();
begin
  if v_fam is null then return; end if;
  update ai_prefs set read_id = coalesce((select max(id) from ai_msgs where user_id = auth.uid() and family_id = v_fam), read_id)
    where user_id = auth.uid() and family_id = v_fam;
end $$;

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
    updated_at = now()
  where user_id = auth.uid() and family_id = v_fam returning * into r;
  return private.ai_prefs_json(r);
end $$;

-- 앱: 물어본 구간의 기록 요약 (길어야 62일)
create or replace function public.ai_stats(p_baby uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam();
begin
  if v_fam is null or p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '62 days' then return null; end if;
  if not exists (select 1 from babies where id = p_baby and family_id = v_fam) then return null; end if;
  return private.ai_stats(v_fam, p_baby, p_from, p_to);
end $$;

-- 아침 브리핑: 10분마다 돌면서, 정한 시각이 된 엄마·아빠에게 하루 한 번.
-- 방을 한 번이라도 연 사람(ai_prefs 줄이 있는 사람)에게만, 최근 3일 안에 기록이 있는 집에만 보냄
create or replace function private.ai_brief_run() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare p record; b record; v_now timestamptz := now(); v_kst timestamp := (now() at time zone 'Asia/Seoul');
  v_today date := (now() at time zone 'Asia/Seoul')::date; v_min int; v_from timestamptz; st jsonb; v_cards jsonb; v_due jsonb; v_left int; v_push boolean;
  v_title text; v_body text; v_name text; n int := 0; v_days int; v_any boolean;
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
      if p.brief and (v_any or (v_cards -> 0 ->> 'dday') is not null) then
        insert into ai_msgs (family_id, user_id, role, kind, body, data)
          values (p.family_id, p.user_id, 'ai', 'brief', '오늘 ' || v_name || '의 육아 브리핑이 도착했어요',
            jsonb_build_object('cards', v_cards, 'due', case when p.due then v_due end, 'day', v_today));
        if v_push then
          st := v_cards -> 0 -> 'night';
          v_title := '☀️ ' || v_name || ' 아침 브리핑';
          v_body := case when (v_cards -> 0 ->> 'dday') is not null then '만날 날까지 D-' || (v_cards -> 0 ->> 'dday')
            else '밤사이 수유 ' || (st ->> 'feeds') || '회' || case when (st ->> 'ml')::int > 0 then ' · ' || (st ->> 'ml') || 'ml' else '' end
              || ' · 기저귀 ' || (st ->> 'diapers') || '회' end;
          insert into notify_queue (tbl, record) values ('ai_push', jsonb_build_object('family_id', p.family_id, 'user_id', p.user_id, 'title', v_title, 'body', v_body));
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

revoke all on function private.ai_fam(), private.ai_prefs_json(ai_prefs), private.ai_stats(uuid, uuid, timestamptz, timestamptz), private.ai_brief_run() from public, anon, authenticated;
revoke all on function public.ai_room(bigint), public.ai_peek(), public.ai_say(jsonb), public.ai_mark(bigint, jsonb), public.ai_read(), public.ai_prefs_set(jsonb), public.ai_stats(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.ai_room(bigint), public.ai_peek(), public.ai_say(jsonb), public.ai_mark(bigint, jsonb), public.ai_read(), public.ai_prefs_set(jsonb), public.ai_stats(uuid, timestamptz, timestamptz) to authenticated;

select cron.schedule('gia-ai-brief', '*/10 * * * *', 'select private.ai_brief_run()');
