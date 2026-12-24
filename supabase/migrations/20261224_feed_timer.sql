-- 수유 타이머를 서버에도 둠: 위젯에서 왼쪽·오른쪽·분유를 골라 타이머를 켜고, 앱·다른 폰에서도 같은 타이머가 보이게.
-- state 는 앱의 타이머(BT)와 같은 모양: start·sideAt·lastAt = 1970년부터의 밀리초, L·R·B = 쌓인 초, side = 지금 도는 쪽(L·R·B, 멈춤이면 없음)
create table if not exists public.feed_timers (
  baby_id uuid primary key,
  family_id uuid not null,
  state jsonb not null default '{}'::jsonb,
  last_tap uuid,                          -- 위젯이 같은 누름을 두 번 보내도 한 번만
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.feed_timers enable row level security;

create or replace function private.ft_ms(t timestamptz) returns bigint
language sql immutable set search_path = '' as $$ select floor(extract(epoch from t) * 1000)::bigint $$;

-- 가족에게 "타이머가 바뀌었어요" 신호 (앱이 받아서 다시 읽음)
create or replace function private.ft_ping(p_family uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin perform realtime.send(jsonb_build_object('t', 'feed_timers', 'op', 'u'), 'chg', 'fam:' || p_family::text, true);
  exception when others then null; end;
end $$;

-- 쓸 수 있는 값만 남김 (앱이 보낸 것을 그대로 믿지 않음)
create or replace function private.ft_clean(s jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare v_start numeric; o jsonb;
begin
  if s is null or jsonb_typeof(s) <> 'object' or jsonb_typeof(s -> 'start') is distinct from 'number' then return '{}'::jsonb; end if;
  v_start := (s ->> 'start')::numeric;
  if v_start < 1600000000000 or v_start > 4102444800000 then return '{}'::jsonb; end if;
  o := jsonb_build_object('start', floor(v_start),
    'L', least(greatest(case when jsonb_typeof(s -> 'L') = 'number' then (s ->> 'L')::numeric else 0 end, 0), 86400),
    'R', least(greatest(case when jsonb_typeof(s -> 'R') = 'number' then (s ->> 'R')::numeric else 0 end, 0), 86400),
    'B', least(greatest(case when jsonb_typeof(s -> 'B') = 'number' then (s ->> 'B')::numeric else 0 end, 0), 86400),
    'side', case when s ->> 'side' in ('L', 'R', 'B') then s ->> 'side' end,
    'sideAt', case when s ->> 'side' in ('L', 'R', 'B') and jsonb_typeof(s -> 'sideAt') = 'number' then floor((s ->> 'sideAt')::numeric) end,
    'last', case when s ->> 'last' in ('L', 'R') then s ->> 'last' end,
    'lastAt', case when jsonb_typeof(s -> 'lastAt') = 'number' then floor((s ->> 'lastAt')::numeric) end,
    'botKind', case when s ->> 'botKind' in ('formula', 'pumped') then s ->> 'botKind' else 'formula' end,
    'botMl', case when jsonb_typeof(s -> 'botMl') = 'number' and (s ->> 'botMl')::numeric between 1 and 1000 then round((s ->> 'botMl')::numeric) end,
    'botOn', coalesce(s ->> 'botOn', '') = 'true');
  if o ->> 'side' is not null and o ->> 'sideAt' is null then o := o || jsonb_build_object('side', null); end if;
  return o;
end $$;

-- 타이머 누름 한 번. p_act: L·R·B(그쪽 시작 / 같은 쪽이면 잠깐 멈춤) · stop(끝내고 기록) · cancel(기록 없이 끔)
-- 돌려주는 것: did(바뀜) · saved(기록함) · why(안 된 까닭)
create or replace function private.ft_act(p_family uuid, p_baby uuid, p_user uuid, p_act text, p_tap uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r feed_timers; s jsonb; v_now bigint := private.ft_ms(clock_timestamp());
  v_side text; v_l numeric; v_r numeric; v_b numeric; v_start bigint; v_kind text; v_saved boolean := false; v_botml int; v_boton boolean;
begin
  if p_act is null or p_act not in ('L', 'R', 'B', 'stop', 'cancel') then return jsonb_build_object('did', false, 'why', 'bad'); end if;
  insert into feed_timers (baby_id, family_id) values (p_baby, p_family) on conflict (baby_id) do nothing;
  select * into r from feed_timers where baby_id = p_baby for update;
  if r.family_id <> p_family then return jsonb_build_object('did', false, 'why', 'baby'); end if;
  if p_tap is not null and r.last_tap = p_tap then return jsonb_build_object('did', true, 'again', true); end if;
  s := private.ft_clean(r.state);
  -- 3시간 넘게 멈춰 있던 타이머는 새 수유로 봄 (앱과 같은 규칙)
  if s ->> 'start' is not null and s ->> 'side' is null and v_now - coalesce((s ->> 'lastAt')::bigint, (s ->> 'start')::bigint) > 3 * 3600000 and p_act in ('L', 'R', 'B') then s := '{}'::jsonb; end if;
  if s ->> 'start' is null and p_act in ('stop', 'cancel') then return jsonb_build_object('did', false, 'why', 'off'); end if;
  v_side := s ->> 'side';
  v_l := coalesce((s ->> 'L')::numeric, 0); v_r := coalesce((s ->> 'R')::numeric, 0); v_b := coalesce((s ->> 'B')::numeric, 0);
  -- 돌던 쪽의 시간을 더해 둠
  if v_side is not null then
    if v_side = 'L' then v_l := v_l + greatest(v_now - (s ->> 'sideAt')::bigint, 0) / 1000.0;
    elsif v_side = 'R' then v_r := v_r + greatest(v_now - (s ->> 'sideAt')::bigint, 0) / 1000.0;
    else v_b := v_b + greatest(v_now - (s ->> 'sideAt')::bigint, 0) / 1000.0; end if;
    s := s || jsonb_build_object('L', v_l, 'R', v_r, 'B', v_b, 'side', null, 'sideAt', null, 'lastAt', v_now);
  end if;
  if p_act = 'cancel' then
    s := '{}'::jsonb;
  elsif p_act = 'stop' then
    if v_l + v_r + v_b > 3 * 3600 then   -- 끄는 걸 잊은 타이머: 엉뚱한 기록이 남지 않게 앱에서 확인하도록
      update feed_timers set state = s, updated_by = p_user, updated_at = clock_timestamp(), last_tap = coalesce(p_tap, last_tap) where baby_id = p_baby;
      perform private.ft_ping(p_family);
      return jsonb_build_object('did', false, 'why', 'long');
    end if;
    v_start := (s ->> 'start')::bigint; v_boton := coalesce((s ->> 'botOn')::boolean, false); v_botml := (s ->> 'botMl')::int;
    if v_l + v_r >= 5 then
      insert into baby_logs (kind, started_at, ended_at, left_sec, right_sec, detail, created_by, family_id, baby_id, max_chon)
        values ('breast', to_timestamp(v_start / 1000.0), to_timestamp(v_now / 1000.0), round(v_l), round(v_r), s ->> 'last', p_user, p_family, p_baby, 99);
      v_saved := true;
    end if;
    if v_boton or v_b >= 5 then
      insert into baby_logs (kind, started_at, ended_at, amount_ml, created_by, family_id, baby_id, max_chon)
        values (coalesce(s ->> 'botKind', 'formula'), to_timestamp(v_start / 1000.0),
          case when v_b > 0 then to_timestamp((v_start + round(v_b) * 1000) / 1000.0) else to_timestamp(v_now / 1000.0) end, v_botml, p_user, p_family, p_baby, 99);
      v_saved := true;
    end if;
    s := '{}'::jsonb;
  else
    if v_side is distinct from p_act then   -- 다른 쪽(또는 멈춰 있다가) → 그쪽 시작. 같은 쪽을 또 누른 것은 위에서 이미 멈춤
      if s ->> 'start' is null then
        s := jsonb_build_object('start', v_now, 'L', 0, 'R', 0, 'B', 0, 'botKind', 'formula', 'botOn', false);
      end if;
      s := s || jsonb_build_object('side', p_act, 'sideAt', v_now, 'lastAt', v_now);
      if p_act <> 'B' then s := s || jsonb_build_object('last', p_act); end if;
    end if;
    if p_act = 'B' and not coalesce((s ->> 'botOn')::boolean, false) then   -- 젖병: 지난번에 먹인 종류(분유·유축)로. 양은 위젯에서 못 고르니 비워 둠
      select l.kind into v_kind from baby_logs l where l.baby_id = p_baby and l.kind in ('formula', 'pumped') order by l.started_at desc limit 1;
      s := s || jsonb_build_object('botOn', true, 'botKind', coalesce(v_kind, 'formula'), 'botMl', null);
    end if;
  end if;
  update feed_timers set state = s, updated_by = p_user, updated_at = clock_timestamp(), last_tap = coalesce(p_tap, last_tap) where baby_id = p_baby;
  perform private.ft_ping(p_family);
  return jsonb_build_object('did', true, 'saved', v_saved);
end $$;

-- 위젯에 보여줄 타이머 (없으면 null)
create or replace function private.ft_view(p_family uuid, p_baby uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when s ->> 'start' is null then null else jsonb_build_object(
    'start', (s ->> 'start')::bigint, 'side', s ->> 'side', 'sideAt', (s ->> 'sideAt')::bigint,
    'L', round((s ->> 'L')::numeric), 'R', round((s ->> 'R')::numeric), 'B', round((s ->> 'B')::numeric),
    'bottle', coalesce((s ->> 'botOn')::boolean, false), 'botKind', s ->> 'botKind') end
  from (select private.ft_clean(t.state) s from feed_timers t where t.baby_id = p_baby and t.family_id = p_family) x
  where s ->> 'start' is null or s ->> 'side' is not null
     or private.ft_ms(now()) - coalesce((s ->> 'lastAt')::bigint, (s ->> 'start')::bigint) <= 3 * 3600000   -- 오래 멈춰 둔 것은 안 보여줌
$$;

-- 위젯에 보여줄 것에 타이머를 더함 (나머지는 그대로)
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
    'undo', v_undo,
    'timer', case when p_parent or p_chon <= 1 then private.ft_view(p_family, b.id) end);
end $$;

-- 위젯: 타이머 누름 (로그인 없이 열쇠로)
create or replace function public.widget_feed(p_token text, p_baby uuid, p_tap uuid, p_act text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; a jsonb;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  if not (c.is_parent or c.chon <= 1) then return jsonb_build_object('ok', false, 'why', 'role'); end if;
  if p_baby is null or not exists (select 1 from babies where id = p_baby and family_id = c.family_id) then return jsonb_build_object('ok', false, 'why', 'baby'); end if;
  a := private.ft_act(c.family_id, p_baby, c.user_id, p_act, p_tap);
  return private.widget_view(c.token_id, c.user_id, c.family_id, c.is_parent, c.chon, c.side, p_baby) || jsonb_build_object('act', a);
end $$;

-- 앱: 타이머 읽기 / 쓰기
create or replace function public.feed_timer_get(p_baby uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_fam uuid := active_family(); m record; r feed_timers;
begin
  if auth.uid() is null or v_fam is null then return null; end if;
  select role = 'parent' as par, coalesce(chon, 99) as chon into m from members where user_id = auth.uid() and family_id = v_fam;
  if m.par is null or not (m.par or m.chon <= 1) then return null; end if;
  if not exists (select 1 from babies where id = p_baby and family_id = v_fam) then return null; end if;
  select * into r from feed_timers where baby_id = p_baby and family_id = v_fam;
  if r.baby_id is null then return jsonb_build_object('at', 0, 'state', '{}'::jsonb); end if;
  return jsonb_build_object('at', private.ft_ms(r.updated_at), 'state', private.ft_clean(r.state), 'mine', r.updated_by = auth.uid());
end $$;

-- p_base: 앱이 마지막으로 본 서버 시각(at). 그 뒤에 다른 곳(위젯·다른 폰)에서 바뀌었으면 쓰지 않고 지금 것을 돌려줌
create or replace function public.feed_timer_set(p_baby uuid, p_state jsonb, p_base bigint default 0) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fam uuid := active_family(); m record; r feed_timers; s jsonb := private.ft_clean(p_state); v_at timestamptz := clock_timestamp();
begin
  if auth.uid() is null or v_fam is null then return null; end if;
  select role = 'parent' as par, coalesce(chon, 99) as chon into m from members where user_id = auth.uid() and family_id = v_fam;
  if m.par is null or not (m.par or m.chon <= 1) then return null; end if;
  if not exists (select 1 from babies where id = p_baby and family_id = v_fam) then return null; end if;
  insert into feed_timers (baby_id, family_id, updated_at) values (p_baby, v_fam, 'epoch') on conflict (baby_id) do nothing;
  select * into r from feed_timers where baby_id = p_baby for update;
  if r.family_id <> v_fam then return null; end if;
  if private.ft_ms(r.updated_at) > coalesce(p_base, 0) then
    return jsonb_build_object('ok', false, 'at', private.ft_ms(r.updated_at), 'state', private.ft_clean(r.state));
  end if;
  if private.ft_clean(r.state) = s then return jsonb_build_object('ok', true, 'at', private.ft_ms(r.updated_at)); end if;
  update feed_timers set state = s, updated_by = auth.uid(), updated_at = v_at where baby_id = p_baby;
  perform private.ft_ping(v_fam);
  return jsonb_build_object('ok', true, 'at', private.ft_ms(v_at));
end $$;

revoke all on function private.ft_ms(timestamptz), private.ft_ping(uuid), private.ft_clean(jsonb), private.ft_act(uuid, uuid, uuid, text, uuid), private.ft_view(uuid, uuid) from public, anon, authenticated;
revoke all on function public.widget_feed(text, uuid, uuid, text), public.feed_timer_get(uuid), public.feed_timer_set(uuid, jsonb, bigint) from public;
grant execute on function public.widget_feed(text, uuid, uuid, text) to anon, authenticated;
grant execute on function public.feed_timer_get(uuid), public.feed_timer_set(uuid, jsonb, bigint) to authenticated;
