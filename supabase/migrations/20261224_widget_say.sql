-- 위젯에서 말로 기록 (안드로이드): 앱을 열지 않고 홈 화면 위 작은 창에서 말하면 기록. 글을 읽는 것은 widget-voice 함수(앱과 같은 규칙), 저장은 여기서
-- 말한 것은 바로 저장하지 않고 잠깐 두었다가 확정 → 그 사이 '되돌리기'를 누르면 기록되지 않음
create table if not exists public.widget_says (
  id uuid primary key,
  token_id uuid not null references public.widget_tokens (id),
  user_id uuid not null,
  family_id uuid not null,
  baby_id uuid not null,
  items jsonb not null,
  created_at timestamptz not null default now(),
  state text not null default 'pending' check (state in ('pending', 'done', 'undone', 'failed'))
);
create index if not exists widget_says_pending on public.widget_says (created_at) where state = 'pending';
create index if not exists widget_says_token on public.widget_says (token_id, created_at desc);
alter table public.widget_says enable row level security;
revoke all on public.widget_says from anon, authenticated;

-- 확정. p_id: 이것은 기다리지 않고 바로
create or replace function private.widget_say_commit(p_id uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare t record; x jsonb; v_kind text; v_at timestamptz; v_end timestamptz; v_vis record; v_sl uuid; n int := 0;
begin
  for t in select * from widget_says where state = 'pending' and (id = p_id or created_at < now() - interval '25 seconds') order by created_at for update skip locked loop
    begin
      if not exists (select 1 from members where user_id = t.user_id and family_id = t.family_id and role = 'parent')
         or not exists (select 1 from babies b where b.id = t.baby_id and b.family_id = t.family_id) then
        update widget_says set state = 'failed' where id = t.id; continue;
      end if;
      for x in select * from jsonb_array_elements(t.items) loop
        v_at := to_timestamp((x ->> 'at')::numeric / 1000); v_end := case when x ->> 'end' is null then null else to_timestamp((x ->> 'end')::numeric / 1000) end; v_kind := x ->> 'kind';
        if x ->> 't' = 'growth' then
          insert into baby_growth (created_by, measured_on, weight_kg, height_cm, memo, family_id, baby_id)
            values (t.user_id, (x ->> 'day')::date, (x ->> 'w')::numeric, (x ->> 'h')::numeric, x ->> 'memo', t.family_id, t.baby_id);
        elsif x ->> 't' = 'sleepEnd' then
          select l.id into v_sl from baby_logs l where l.baby_id = t.baby_id and l.kind = 'sleep' and l.ended_at is null and l.started_at > v_at - interval '24 hours' and l.started_at < v_at order by l.started_at desc limit 1;
          if v_sl is not null then update baby_logs set ended_at = v_at where id = v_sl; end if;
        elsif x ->> 't' = 'sleepStart' then
          if not exists (select 1 from baby_logs l where l.baby_id = t.baby_id and l.kind = 'sleep' and l.ended_at is null and l.started_at > v_at - interval '24 hours') then
            insert into baby_logs (kind, started_at, created_by, family_id, baby_id, max_chon) values ('sleep', v_at, t.user_id, t.family_id, t.baby_id, 99);
          end if;
        else   -- 공개 범위: 먹은 것은 모두, 그 밖에는 이 사람이 같은 종류를 마지막으로 남긴 범위(없으면 기저귀·체온·약은 엄마·아빠만)
          select l.max_chon, l.vis_side into v_vis from baby_logs l where l.family_id = t.family_id and l.created_by = t.user_id and l.kind = v_kind order by l.created_at desc limit 1;
          insert into baby_logs (kind, started_at, ended_at, left_sec, right_sec, amount_ml, value, detail, memo, created_by, family_id, baby_id, max_chon, vis_side)
            values (v_kind, v_at, v_end, (x ->> 'left')::int, (x ->> 'right')::int, (x ->> 'ml')::int, (x ->> 'val')::numeric, left(x ->> 'detail', 1000), left(x ->> 'memo', 2000), t.user_id, t.family_id, t.baby_id,
              case when v_kind in ('breast', 'formula', 'pumped', 'pump') then 99 else coalesce(v_vis.max_chon, case when v_kind in ('diaper', 'temp', 'med') then 0 else 99 end) end,
              case when v_kind in ('breast', 'formula', 'pumped', 'pump') then null else v_vis.vis_side end);
        end if;
      end loop;
      update widget_says set state = 'done' where id = t.id; n := n + 1;
    exception when others then
      update widget_says set state = 'failed' where id = t.id;
    end;
  end loop;
  return n;
end $$;

-- 말을 읽는 데 필요한 것 (widget-voice 함수만 부름): 아기 이름 · 요즘 먹인 종류와 양 · 자는 중인지
create or replace function public.widget_say_ctx(p_token text, p_baby uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  if not c.is_parent then return jsonb_build_object('ok', false, 'why', 'role'); end if;
  if not exists (select 1 from babies where id = p_baby and family_id = c.family_id) then return jsonb_build_object('ok', false, 'why', 'baby'); end if;
  if (select count(*) from widget_says where token_id = c.token_id and created_at > now() - interval '1 hour') >= 60 then return jsonb_build_object('ok', false, 'why', 'rate'); end if;
  return jsonb_build_object('ok', true,
    'babies', (select jsonb_agg(jsonb_build_object('id', id, 'names', jsonb_build_array(baby_name, baby_first)) order by sort nulls last, created_at) from babies where family_id = c.family_id),
    'feeds', (select coalesce(jsonb_agg(jsonb_build_object('kind', q.kind, 'ml', q.amount_ml) order by q.started_at desc), '[]') from (select kind, amount_ml, started_at from baby_logs where baby_id = p_baby and kind in ('breast', 'formula', 'pumped') order by started_at desc limit 12) q),
    'sleeping', exists (select 1 from baby_logs l where l.baby_id = p_baby and l.kind = 'sleep' and l.ended_at is null and l.started_at > now() - interval '24 hours'));
end $$;

create or replace function public.widget_say_put(p_token text, p_baby uuid, p_id uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null or not c.is_parent then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  if p_id is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 12 then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if not exists (select 1 from babies where id = p_baby and family_id = c.family_id) then return jsonb_build_object('ok', false, 'why', 'baby'); end if;
  insert into widget_says (id, token_id, user_id, family_id, baby_id, items) values (p_id, c.token_id, c.user_id, c.family_id, p_baby, p_items) on conflict (id) do nothing;   -- 같은 말이 두 번 와도 한 번만
  return jsonb_build_object('ok', true);
end $$;

-- 창이 닫힐 때: 바로 확정하거나(p_undo=false) 되돌림. 위젯에 보여줄 새 상태를 돌려줌
create or replace function public.widget_say_done(p_token text, p_baby uuid, p_id uuid, p_undo boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; n int := 0;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  if exists (select 1 from widget_says where id = p_id and token_id = c.token_id) then
    if p_undo then update widget_says set state = 'undone' where id = p_id and state = 'pending'; get diagnostics n = row_count;
    else perform private.widget_say_commit(p_id); end if;
  end if;
  return private.widget_view(c.token_id, c.user_id, c.family_id, c.is_parent, c.chon, c.side, p_baby) || jsonb_build_object('undone', n > 0);
end $$;
revoke all on function public.widget_say_ctx(text, uuid), public.widget_say_put(text, uuid, uuid, jsonb), public.widget_say_done(text, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.widget_say_ctx(text, uuid), public.widget_say_put(text, uuid, uuid, jsonb) to service_role;
grant execute on function public.widget_say_done(text, uuid, uuid, boolean) to anon, authenticated, service_role;
-- 창이 닫히기 전에 휴대폰이 꺼져도 1분 안에 확정
select cron.schedule('gia-widget-say-commit', '* * * * *', 'select private.widget_say_commit()');
