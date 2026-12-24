-- 홈 화면 위젯: 기기마다 따로 주는 열쇠(로그인 정보와 별개, 위젯이 할 수 있는 일만 됨)와 누름 기록
create table if not exists public.widget_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  family_id uuid not null,
  hash text not null unique,              -- 열쇠는 저장하지 않고 지문(sha256)만
  platform text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists widget_tokens_user on public.widget_tokens (user_id, family_id) where revoked_at is null;
alter table public.widget_tokens enable row level security;

-- 위젯에서 누른 것: 바로 기록하지 않고 잠깐(10초~1분) 두었다가 확정 → 그 사이엔 되돌릴 수 있고, 가족 알림도 확정 뒤에 감
create table if not exists public.widget_taps (
  id uuid primary key,                    -- 기기가 만든 번호: 같은 누름이 두 번 와도 한 번만
  token_id uuid not null references public.widget_tokens (id),
  user_id uuid not null,
  family_id uuid not null,
  baby_id uuid not null,
  kind text not null check (kind in ('feed', 'sleep_start', 'sleep_end', 'diaper')),
  at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  state text not null default 'pending' check (state in ('pending', 'done', 'undone', 'failed')),
  log_id uuid
);
create index if not exists widget_taps_pending on public.widget_taps (created_at) where state = 'pending';
create index if not exists widget_taps_token on public.widget_taps (token_id, created_at desc);
alter table public.widget_taps enable row level security;

create or replace function private.widget_hash(p_token text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') $$;

-- 열쇠 → 누구인지. 그 가족에서 나갔거나 친구면 아무것도 안 나옴
create or replace function private.widget_ctx(p_token text, out token_id uuid, out user_id uuid, out family_id uuid, out is_parent boolean, out chon int, out side text)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_token is null or length(p_token) < 40 then return; end if;
  select t.id, t.user_id, t.family_id, m.role = 'parent', coalesce(m.chon, 99), m.side
    into token_id, user_id, family_id, is_parent, chon, side
  from widget_tokens t join members m on m.user_id = t.user_id and m.family_id = t.family_id
  where t.hash = private.widget_hash(p_token) and t.revoked_at is null;
  if token_id is null then return; end if;
  if not is_parent and chon >= 99 then token_id := null; return; end if;   -- 친구는 기록을 못 봄
  update widget_tokens w set last_used_at = now() where w.id = widget_ctx.token_id and (w.last_used_at is null or w.last_used_at < now() - interval '1 hour');
end $$;

-- 잠깐 둔 누름을 진짜 기록으로 옮김. p_family: 그 가족 것만 / p_token: 이 열쇠 것은 기다리지 않고 바로
create or replace function private.widget_commit(p_family uuid default null, p_token uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare t record; m record; v_log uuid; v_kind text; n int := 0;
begin
  for t in
    select * from widget_taps
    where state = 'pending' and (created_at < now() - interval '10 seconds' or (p_token is not null and token_id = p_token))
      and (p_family is null or family_id = p_family)
    order by at, created_at for update skip locked
  loop
    begin
      v_log := null; v_kind := null;
      select role = 'parent' as par, coalesce(chon, 99) as chon into m from members where user_id = t.user_id and family_id = t.family_id;
      if m.par is null or not exists (select 1 from babies b where b.id = t.baby_id and b.family_id = t.family_id)
         or not (m.par or (m.chon <= 1 and t.kind = 'feed')) then
        update widget_taps set state = 'failed' where id = t.id; continue;
      end if;
      if t.kind = 'feed' then   -- 지난번과 같은 종류로(모유·분유·유축), 시각만 남김. 양·시간은 앱에서 고침
        select l.kind into v_kind from baby_logs l where l.baby_id = t.baby_id and l.kind in ('breast', 'formula', 'pumped') order by l.started_at desc limit 1;
        insert into baby_logs (kind, started_at, created_by, family_id, baby_id, max_chon)
          values (coalesce(v_kind, 'breast'), t.at, t.user_id, t.family_id, t.baby_id, 99) returning id into v_log;
      elsif t.kind = 'diaper' then
        insert into baby_logs (kind, started_at, created_by, family_id, baby_id, max_chon)
          values ('diaper', t.at, t.user_id, t.family_id, t.baby_id, 99) returning id into v_log;
      elsif t.kind = 'sleep_start' then
        select l.id into v_log from baby_logs l where l.baby_id = t.baby_id and l.kind = 'sleep' and l.ended_at is null and l.started_at > t.at - interval '24 hours' order by l.started_at desc limit 1;
        if v_log is null then
          insert into baby_logs (kind, started_at, created_by, family_id, baby_id, max_chon)
            values ('sleep', t.at, t.user_id, t.family_id, t.baby_id, 99) returning id into v_log;
        end if;
      else   -- sleep_end
        select l.id into v_log from baby_logs l where l.baby_id = t.baby_id and l.kind = 'sleep' and l.ended_at is null and l.started_at > t.at - interval '24 hours' and l.started_at < t.at order by l.started_at desc limit 1;
        if v_log is null then update widget_taps set state = 'failed' where id = t.id; continue; end if;
        update baby_logs set ended_at = t.at where id = v_log;
      end if;
      update widget_taps set state = 'done', log_id = v_log where id = t.id;
      n := n + 1;
    exception when others then
      update widget_taps set state = 'failed' where id = t.id;
    end;
  end loop;
  return n;
end $$;

-- 위젯에 보여줄 것. 시각은 모두 1970년부터의 밀리초(기기에서 다루기 쉽게)
create or replace function private.widget_view(p_token_id uuid, p_user uuid, p_family uuid, p_parent boolean, p_chon int, p_side text, p_baby uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b record; f record; s record; d record; t record;
  v_feed timestamptz; v_feed_kind text; v_sleep_on boolean := false; v_sleep_at timestamptz; v_diaper timestamptz; v_undo jsonb; v_iv int;
begin
  select id, coalesce(nullif(baby_first, ''), nullif(baby_name, ''), '아기') as name, baby_gender, coalesce(nullif(feed_interval_min, 0), 180) as iv
    into b from babies where family_id = p_family and (p_baby is null or id = p_baby) order by sort nulls last, created_at limit 1;
  if b.id is null then return jsonb_build_object('ok', false, 'why', 'baby'); end if;
  v_iv := b.iv;
  -- 앱과 같은 공개 범위: 내가 쓴 것, 또는 나에게 공개된 것
  select l.started_at, l.kind into f from baby_logs l where l.baby_id = b.id and l.kind in ('breast', 'formula', 'pumped') and l.started_at > now() - interval '7 days'
    and (l.created_by = p_user or (l.max_chon >= 0 and l.max_chon >= p_chon and (l.vis_side is null or p_side = 'B' or p_side = l.vis_side))) order by l.started_at desc limit 1;
  select l.started_at, l.ended_at into s from baby_logs l where l.baby_id = b.id and l.kind = 'sleep' and l.started_at > now() - interval '7 days'
    and (l.created_by = p_user or (l.max_chon >= 0 and l.max_chon >= p_chon and (l.vis_side is null or p_side = 'B' or p_side = l.vis_side))) order by l.started_at desc limit 1;
  select l.started_at into d from baby_logs l where l.baby_id = b.id and l.kind = 'diaper' and l.started_at > now() - interval '7 days'
    and (l.created_by = p_user or (l.max_chon >= 0 and l.max_chon >= p_chon and (l.vis_side is null or p_side = 'B' or p_side = l.vis_side))) order by l.started_at desc limit 1;
  v_feed := f.started_at; v_feed_kind := f.kind; v_diaper := d.started_at;
  if s.started_at is not null then
    v_sleep_on := s.ended_at is null and s.started_at > now() - interval '24 hours';
    v_sleep_at := case when v_sleep_on then s.started_at else coalesce(s.ended_at, s.started_at) end;
  end if;
  -- 아직 확정 전인 누름도 이미 된 것처럼 보여줌
  for t in select * from widget_taps where family_id = p_family and baby_id = b.id and state = 'pending' order by at, created_at loop
    if t.kind = 'feed' and (v_feed is null or t.at > v_feed) then v_feed := t.at;
    elsif t.kind = 'diaper' and (v_diaper is null or t.at > v_diaper) then v_diaper := t.at;
    elsif t.kind = 'sleep_start' and not v_sleep_on then v_sleep_on := true; v_sleep_at := t.at;
    elsif t.kind = 'sleep_end' and v_sleep_on then v_sleep_on := false; v_sleep_at := t.at;
    end if;
    if t.token_id = p_token_id then v_undo := jsonb_build_object('tap', t.id, 'kind', t.kind); end if;
  end loop;
  return jsonb_build_object('ok', true, 'v', 1,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'baby', jsonb_build_object('id', b.id, 'name', b.name, 'gender', b.baby_gender),
    'can', jsonb_build_object('feed', p_parent or p_chon <= 1, 'sleep', p_parent, 'diaper', p_parent),
    'feed', case when v_feed is null then null else jsonb_build_object('at', (extract(epoch from v_feed) * 1000)::bigint, 'kind', v_feed_kind,
      'next', (extract(epoch from v_feed + make_interval(mins => v_iv)) * 1000)::bigint) end,
    'sleep', case when v_sleep_at is null then null else jsonb_build_object('on', v_sleep_on, 'at', (extract(epoch from v_sleep_at) * 1000)::bigint) end,
    'diaper', case when v_diaper is null then null else jsonb_build_object('at', (extract(epoch from v_diaper) * 1000)::bigint) end,
    'undo', v_undo);
end $$;

-- 위젯이 부르는 것 셋 (로그인 없이 열쇠로). 열쇠가 틀리면 아무것도 안 알려줌
create or replace function public.widget_state(p_token text, p_baby uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  perform private.widget_commit(c.family_id, null);
  return private.widget_view(c.token_id, c.user_id, c.family_id, c.is_parent, c.chon, c.side, p_baby);
end $$;

create or replace function public.widget_tap(p_token text, p_baby uuid, p_tap uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; v jsonb; v_did boolean := false; v_on boolean;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  if p_tap is null or p_kind is null or p_kind not in ('feed', 'sleep_start', 'sleep_end', 'diaper') then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if not (c.is_parent or (c.chon <= 1 and p_kind = 'feed')) then return jsonb_build_object('ok', false, 'why', 'role'); end if;
  if not exists (select 1 from babies where id = p_baby and family_id = c.family_id) then return jsonb_build_object('ok', false, 'why', 'baby'); end if;
  if exists (select 1 from widget_taps where id = p_tap) then   -- 같은 누름이 다시 온 것
    return private.widget_view(c.token_id, c.user_id, c.family_id, c.is_parent, c.chon, c.side, p_baby) || jsonb_build_object('did', true);
  end if;
  if (select count(*) from widget_taps where token_id = c.token_id and created_at > now() - interval '1 hour') >= 60 then return jsonb_build_object('ok', false, 'why', 'rate'); end if;
  v := private.widget_view(c.token_id, c.user_id, c.family_id, c.is_parent, c.chon, c.side, p_baby);
  v_on := coalesce((v -> 'sleep' ->> 'on')::boolean, false);
  if (p_kind = 'sleep_start' and v_on) or (p_kind = 'sleep_end' and not v_on) then
    null;   -- 화면이 옛것이었음(다른 사람이 이미 재웠거나 깨움): 아무것도 안 하고 지금 상태만 돌려줌
  elsif exists (select 1 from widget_taps where token_id = c.token_id and baby_id = p_baby and kind = p_kind and state <> 'undone' and created_at > now() - interval '3 seconds') then
    null;   -- 연달아 두 번 누름
  else
    perform private.widget_commit(c.family_id, c.token_id);   -- 앞서 누른 것은 지금 확정 (되돌리기는 마지막 하나만)
    insert into widget_taps (id, token_id, user_id, family_id, baby_id, kind) values (p_tap, c.token_id, c.user_id, c.family_id, p_baby, p_kind);
    v_did := true;
  end if;
  return private.widget_view(c.token_id, c.user_id, c.family_id, c.is_parent, c.chon, c.side, p_baby) || jsonb_build_object('did', v_did);
end $$;

create or replace function public.widget_undo(p_token text, p_baby uuid, p_tap uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; n int;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  update widget_taps set state = 'undone' where id = p_tap and token_id = c.token_id and state = 'pending';
  get diagnostics n = row_count;
  return private.widget_view(c.token_id, c.user_id, c.family_id, c.is_parent, c.chon, c.side, p_baby) || jsonb_build_object('undone', n > 0);
end $$;

-- 앱(로그인한 사람)이 부르는 것: 이 기기용 열쇠 받기 / 버리기 / 내가 누른 것 바로 확정
create or replace function public.widget_token_issue(p_platform text default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fam uuid := active_family(); v_tok text; m record;
begin
  if auth.uid() is null or v_fam is null then return null; end if;
  select role = 'parent' as par, coalesce(chon, 99) as chon into m from members where user_id = auth.uid() and family_id = v_fam;
  if m.par is null or (not m.par and m.chon >= 99) then return null; end if;
  v_tok := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into widget_tokens (user_id, family_id, hash, platform) values (auth.uid(), v_fam, private.widget_hash(v_tok), left(p_platform, 20));
  -- 한 사람이 이 가족에서 쓰는 열쇠는 최근 5개까지 (옛 기기 것은 끔)
  update widget_tokens set revoked_at = now() where user_id = auth.uid() and family_id = v_fam and revoked_at is null
    and id not in (select id from widget_tokens where user_id = auth.uid() and family_id = v_fam and revoked_at is null order by created_at desc limit 5);
  return v_tok;
end $$;

create or replace function public.widget_token_revoke(p_token text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update widget_tokens set revoked_at = now() where hash = private.widget_hash(p_token) and user_id = auth.uid() and revoked_at is null;
$$;

create or replace function public.widget_flush() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fam uuid := active_family(); n int := 0; r record;
begin
  if auth.uid() is null or v_fam is null or not exists (select 1 from members where user_id = auth.uid() and family_id = v_fam) then return 0; end if;
  for r in select distinct token_id from widget_taps where state = 'pending' and user_id = auth.uid() and family_id = v_fam loop
    n := n + private.widget_commit(v_fam, r.token_id);   -- 앱을 열었으면 내가 누른 건 바로 확정
  end loop;
  return n + private.widget_commit(v_fam, null);
end $$;

revoke all on function private.widget_commit(uuid, uuid), private.widget_view(uuid, uuid, uuid, boolean, int, text, uuid), private.widget_ctx(text) from public, anon, authenticated;
revoke all on function public.widget_token_issue(text), public.widget_token_revoke(text), public.widget_flush() from public, anon;
grant execute on function public.widget_token_issue(text), public.widget_token_revoke(text), public.widget_flush() to authenticated;
grant execute on function public.widget_state(text, uuid), public.widget_tap(text, uuid, uuid, text), public.widget_undo(text, uuid, uuid) to anon, authenticated;

-- 잠깐 둔 누름을 1분마다 확정 (위젯·앱이 먼저 확정하지 않은 것의 안전망)
select cron.schedule('gia-widget-commit', '* * * * *', 'select private.widget_commit()');
