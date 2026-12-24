-- 위젯 젖병 칸: 타이머 대신 양(ml)을 −/＋로 맞춰 바로 기록. 누름 기록에 양을 함께 남기고, 확정할 때 그 양으로 기록함
alter table public.widget_taps add column if not exists ml int;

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
        if t.ml is not null then   -- 젖병: 위젯에서 고른 양으로. 종류는 지난번에 먹인 것(분유·유축)
          select l.kind into v_kind from baby_logs l where l.baby_id = t.baby_id and l.kind in ('formula', 'pumped') order by l.started_at desc limit 1;
          insert into baby_logs (kind, started_at, amount_ml, created_by, family_id, baby_id, max_chon)
            values (coalesce(v_kind, 'formula'), t.at, t.ml, t.user_id, t.family_id, t.baby_id, 99) returning id into v_log;
        else
          select l.kind into v_kind from baby_logs l where l.baby_id = t.baby_id and l.kind in ('breast', 'formula', 'pumped') order by l.started_at desc limit 1;
          insert into baby_logs (kind, started_at, created_by, family_id, baby_id, max_chon)
            values (coalesce(v_kind, 'breast'), t.at, t.user_id, t.family_id, t.baby_id, 99) returning id into v_log;
        end if;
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

-- 위젯에 보여줄 것에 '지난번 젖병 양'을 더함 (처음 뜨는 양)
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
    'timer', case when p_parent or p_chon <= 1 then private.ft_view(p_family, b.id) end,
    'bottle', (select jsonb_build_object('ml', l.amount_ml, 'kind', l.kind) from baby_logs l where l.baby_id = b.id and l.kind in ('formula', 'pumped') and l.amount_ml > 0
      and (p_parent or p_chon <= 1) order by l.started_at desc limit 1));
end $$;

-- 위젯: 젖병을 이 양으로 기록 (되돌리기·확정은 다른 누름과 같음)
create or replace function public.widget_bottle(p_token text, p_baby uuid, p_tap uuid, p_ml int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; v_did boolean := false;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  if p_tap is null or p_ml is null or p_ml < 5 or p_ml > 500 then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if not (c.is_parent or c.chon <= 1) then return jsonb_build_object('ok', false, 'why', 'role'); end if;
  if not exists (select 1 from babies where id = p_baby and family_id = c.family_id) then return jsonb_build_object('ok', false, 'why', 'baby'); end if;
  if exists (select 1 from widget_taps where id = p_tap) then   -- 같은 누름이 다시 온 것
    return private.widget_view(c.token_id, c.user_id, c.family_id, c.is_parent, c.chon, c.side, p_baby) || jsonb_build_object('did', true);
  end if;
  if (select count(*) from widget_taps where token_id = c.token_id and created_at > now() - interval '1 hour') >= 60 then return jsonb_build_object('ok', false, 'why', 'rate'); end if;
  if exists (select 1 from widget_taps where token_id = c.token_id and baby_id = p_baby and kind = 'feed' and state <> 'undone' and created_at > now() - interval '3 seconds') then
    null;   -- 연달아 두 번 누름
  else
    perform private.widget_commit(c.family_id, c.token_id);   -- 앞서 누른 것은 지금 확정 (되돌리기는 마지막 하나만)
    insert into widget_taps (id, token_id, user_id, family_id, baby_id, kind, ml) values (p_tap, c.token_id, c.user_id, c.family_id, p_baby, 'feed', p_ml);
    v_did := true;
  end if;
  return private.widget_view(c.token_id, c.user_id, c.family_id, c.is_parent, c.chon, c.side, p_baby) || jsonb_build_object('did', v_did);
end $$;

revoke all on function public.widget_bottle(text, uuid, uuid, int) from public;
grant execute on function public.widget_bottle(text, uuid, uuid, int) to anon, authenticated;
