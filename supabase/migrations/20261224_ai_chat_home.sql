-- 청약·분양 공고: LH(신혼희망타운·공공분양·임대)와 청약홈(아파트)을 하루 한 번 받아 옴(home-sync 함수)
create table if not exists public.home_notices (
  id text primary key,                    -- 'lh:공고번호' · 'ah:공고번호'
  src text not null,                      -- lh · ah
  name text not null,
  kind text,                              -- 행복주택(신혼희망) · 분양주택 · 아파트 …
  region text,                            -- 시·도 짧은 이름(서울·경기·전남 …), 전국이면 '전국'
  addr text,
  url text,
  notice_on date,
  open_on date,                           -- 접수 시작 (LH 목록에는 없음)
  close_on date,                          -- 접수(공고) 마감
  sp_from date, sp_to date,               -- 특별공급 접수 기간 (청약홈)
  wed_n int,                              -- 신혼부부 특별공급 세대수 (청약홈)
  wed boolean not null default false,     -- 신혼부부에게 따로 열린 공고
  first_seen timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  gone boolean not null default false
);
create index if not exists home_notices_open on public.home_notices (region, close_on) where not gone;
alter table public.home_notices enable row level security;
alter table public.ai_prefs add column if not exists home_seen timestamptz;   -- 여기까지 나온 청약 공고는 이미 알려줌

create or replace function private.home_sync_kick() returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_secret text;
begin
  select hook_secret into v_secret from push_config where id = 1;
  if v_secret is null then return; end if;
  perform net.http_post(url := 'https://xrnlmqfcojiupshfuhdc.supabase.co/functions/v1/home-sync', body := jsonb_build_object('run', true),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret), timeout_milliseconds := 10000);
end $$;

-- 시·도 정식 이름 → 짧은 이름들. '전남광주통합특별시'처럼 합쳐진 곳은 둘 다
create or replace function private.home_regions(p_sido text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(s), '{}') from (values
    ('서울', '서울'), ('부산', '부산'), ('대구', '대구'), ('인천', '인천'), ('광주', '광주'), ('대전', '대전'), ('울산', '울산'), ('세종', '세종'), ('경기', '경기'), ('강원', '강원'),
    ('충북', '충청북|충북'), ('충남', '충청남|충남'), ('전북', '전북|전라북'), ('전남', '전남|전라남'), ('경북', '경상북|경북'), ('경남', '경상남|경남'), ('제주', '제주')) v(s, rx)
  where coalesce(p_sido, '') ~ rx
$$;

-- 아직 마감 안 된 공고. 신혼 공고 먼저, 그다음 마감이 가까운 순서
create or replace function private.home_items(p_sido text, p_since timestamptz default null, p_n int default 8) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(x) - 'rk' order by x.rk), '[]'::jsonb) from (
    select h.name, h.kind, h.region, h.addr, h.url, h.src, h.open_on, h.close_on, h.sp_from, h.sp_to, h.wed_n, h.wed,
      row_number() over (order by h.wed desc, h.close_on, h.name) as rk
    from home_notices h
    where not h.gone and h.close_on >= (now() at time zone 'Asia/Seoul')::date
      and (h.region = '전국' or p_sido is null or h.region = any(private.home_regions(p_sido)))
      and (p_since is null or h.first_seen > p_since)
    order by rk limit greatest(1, least(p_n, 20))) x
$$;

create or replace function public.home_list() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_fam uuid := private.ai_fam(); v_sido text;
begin
  if v_fam is null then return null; end if;
  select sido into v_sido from ai_prefs where user_id = auth.uid() and family_id = v_fam;
  return jsonb_build_object('sido', v_sido, 'items', case when v_sido is null then '[]'::jsonb else private.home_items(v_sido, null, 10) end,
    'as_of', (select (extract(epoch from max(seen_at)) * 1000)::bigint from home_notices),
    'ah', exists (select 1 from home_notices where src = 'ah' and not gone));
end $$;

-- 지아 AI 자유 대화(3단계): 질문을 Claude(Anthropic, 미국)에 보내 답을 받음. 선택 동의한 엄마·아빠만
create table if not exists public.ai_consents (
  user_id uuid primary key,
  chat boolean not null default false,
  on_at timestamptz, off_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.ai_consents enable row level security;
create table if not exists public.ai_chat_config (
  id int primary key check (id = 1),
  enabled boolean not null default true,
  model text not null default 'claude-haiku-5-5',
  user_daily int not null default 30,       -- 한 사람 하루 질문 수
  global_daily int not null default 2000,   -- 전체 하루 질문 수
  usd_daily numeric not null default 5,     -- 전체 하루 비용 한도(달러)
  price_in numeric not null, price_out numeric not null,   -- 100만 토큰당 달러
  updated_at timestamptz not null default now()
);
alter table public.ai_chat_config enable row level security;
insert into public.ai_chat_config (id, price_in, price_out) select 1, price_in, price_out from public.voice_config where id = 1 on conflict (id) do nothing;
-- 쓴 양만 셈. 질문과 답의 내용은 여기 남기지 않음
create table if not exists public.ai_chat_usage (
  user_id uuid not null, day date not null, n int not null default 0, errs int not null default 0,
  tok_in bigint not null default 0, tok_out bigint not null default 0, cost_usd numeric not null default 0,
  primary key (user_id, day)
);
create index if not exists ai_chat_usage_day on public.ai_chat_usage (day);
alter table public.ai_chat_usage enable row level security;

-- 앱: 동의 보기(p_on 없이) / 켜기 / 끄기
create or replace function public.ai_consent(p_on boolean default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r ai_consents;
begin
  if auth.uid() is null then return null; end if;
  if p_on is not null then
    insert into ai_consents (user_id, chat, on_at, off_at) values (auth.uid(), p_on, case when p_on then now() end, case when not p_on then now() end)
    on conflict (user_id) do update set chat = p_on,
      on_at = case when p_on and not ai_consents.chat then now() else ai_consents.on_at end,
      off_at = case when not p_on and ai_consents.chat then now() else ai_consents.off_at end, updated_at = now();
  end if;
  select * into r from ai_consents where user_id = auth.uid();
  return jsonb_build_object('chat', coalesce(r.chat, false), 'asked', r.user_id is not null, 'at', r.on_at);
end $$;

-- gia-ai 함수만 부름: 동의·한도 확인 + 답에 쓸 자료. 이름은 가리는 데만 쓰고 AI에는 보내지 않음
create or replace function public.ai_chat_begin(p_user uuid, p_family uuid, p_baby uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c ai_chat_config; d date := (now() at time zone 'Asia/Seoul')::date; b record; v_n int; g record;
begin
  select * into c from ai_chat_config where id = 1;
  if c.id is null or not c.enabled then return jsonb_build_object('ok', false, 'why', 'off'); end if;
  if not exists (select 1 from members where user_id = p_user and family_id = p_family and role = 'parent') then return jsonb_build_object('ok', false, 'why', 'member'); end if;
  if not exists (select 1 from ai_consents where user_id = p_user and chat) then return jsonb_build_object('ok', false, 'why', 'consent'); end if;
  select coalesce(sum(n), 0) as n, coalesce(sum(cost_usd), 0) as usd into g from ai_chat_usage where day = d;
  if g.n >= c.global_daily or g.usd >= c.usd_daily then return jsonb_build_object('ok', false, 'why', 'busy'); end if;
  insert into ai_chat_usage (user_id, day, n) values (p_user, d, 1)
    on conflict (user_id, day) do update set n = ai_chat_usage.n + 1 where ai_chat_usage.n < c.user_daily returning n into v_n;
  if v_n is null then return jsonb_build_object('ok', false, 'why', 'daily', 'max', c.user_daily); end if;
  select id, baby_birth, due_date, baby_gender into b from babies where family_id = p_family order by (id = p_baby) desc nulls last, sort nulls last, created_at limit 1;
  return jsonb_build_object('ok', true, 'model', c.model, 'price_in', c.price_in, 'price_out', c.price_out, 'left', c.user_daily - v_n,
    'days', case when b.baby_birth is not null then d - b.baby_birth end,
    'due_in', case when b.baby_birth is null and b.due_date is not null then b.due_date - d end,
    'day1', case when b.baby_birth is not null then private.ai_stats(p_family, b.id, now() - interval '24 hours', now()) - 'last_feed' end,
    'week', case when b.baby_birth is not null then private.ai_stats(p_family, b.id, now() - interval '7 days', now()) - 'last_feed' end,
    'baby_names', (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from (select unnest(array[baby_first, baby_name, coalesce(baby_surname, '') || coalesce(baby_first, '')]) x from babies where family_id = p_family) t where length(x) >= 2),
    'names', (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from (select unnest(array[nickname, real_name]) x from members where family_id = p_family) t where length(x) >= 2),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('role', role, 'body', left(body, 500)) order by id), '[]'::jsonb) from (
      select id, role, body from ai_msgs where user_id = p_user and family_id = p_family and kind = 'text' and created_at > now() - interval '30 minutes' order by id desc limit 6) x));
end $$;

create or replace function public.ai_chat_done(p_user uuid, p_in int, p_out int, p_cost numeric, p_err boolean default false) returns void
language sql security definer set search_path = public, pg_temp as $$
  update ai_chat_usage set tok_in = tok_in + coalesce(p_in, 0), tok_out = tok_out + coalesce(p_out, 0), cost_usd = cost_usd + coalesce(p_cost, 0),
    errs = errs + p_err::int, n = greatest(0, n - p_err::int)   -- 답을 못 받은 질문은 횟수에서 뺌
  where user_id = p_user and day = (now() at time zone 'Asia/Seoul')::date
$$;


revoke all on function private.home_sync_kick(), private.home_regions(text), private.home_items(text, timestamptz, int) from public, anon, authenticated;
revoke all on function public.home_list(), public.ai_consent(boolean) from public, anon;
grant execute on function public.home_list(), public.ai_consent(boolean) to authenticated;
revoke all on function public.ai_chat_begin(uuid, uuid, uuid), public.ai_chat_done(uuid, int, int, numeric, boolean) from public, anon, authenticated;
grant execute on function public.ai_chat_begin(uuid, uuid, uuid), public.ai_chat_done(uuid, int, int, numeric, boolean) to service_role;

select cron.schedule('gia-home-sync', '20 19 * * *', 'select private.home_sync_kick()');

-- 아침 브리핑에 '새 청약 공고'를 더함 (나머지는 그대로)
create or replace function private.ai_brief_run() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare p record; b record; v_now timestamptz := now(); v_kst timestamp := (now() at time zone 'Asia/Seoul');
  v_today date := (now() at time zone 'Asia/Seoul')::date; v_min int; v_from timestamptz; st jsonb; v_cards jsonb; v_due jsonb; v_left int; v_push boolean;
  v_title text; v_body text; v_name text; n int := 0; v_days int; v_any boolean; v_gov jsonb; g record; pp ai_prefs; v_vax jsonb; v_home jsonb;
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
      -- 새로 올라온 청약 공고 (사는 시·도를 알려준 사람에게만, 지난번에 알려준 뒤에 새로 나타난 것만)
      v_home := null;
      if p.due and p.sido is not null then
        v_home := private.home_items(p.sido, coalesce(p.home_seen, v_now - interval '1 day'), 4);
        if jsonb_array_length(v_home) = 0 then v_home := null; end if;
      end if;
      -- 접종·검진: 이번 주에 받을 것과, 시기가 지났는데 기록이 없는 것 (같은 것을 날마다 묻지 않음)
      v_vax := case when p.brief then private.vax_due(p.user_id, p.family_id) end;
      if p.brief and (v_any or v_vax is not null or (v_cards -> 0 ->> 'dday') is not null) then
        insert into ai_msgs (family_id, user_id, role, kind, body, data)
          values (p.family_id, p.user_id, 'ai', 'brief', '오늘 ' || v_name || '의 육아 브리핑이 도착했어요',
            jsonb_build_object('cards', v_cards, 'due', case when p.due then v_due end, 'day', v_today, 'gov', v_gov, 'vax', v_vax, 'home', v_home));
        if p.due and p.sido is not null then update ai_prefs set home_seen = v_now where user_id = p.user_id and family_id = p.family_id; end if;   -- 실제로 보낸 날만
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
