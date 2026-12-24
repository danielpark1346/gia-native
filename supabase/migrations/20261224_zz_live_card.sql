-- 아이폰 잠금화면 큰 카드(실시간 현황): 수유 타이머가 돌면 엄마·아빠 폰에 뜨고, 기록이 바뀌면 같이 바뀜
create table if not exists public.live_tokens (
  id uuid primary key default gen_random_uuid(), token_id uuid not null references public.widget_tokens(id) on delete cascade, user_id uuid not null, family_id uuid not null,
  kind text not null check (kind in ('start', 'update')), baby_id uuid, apns text not null unique, os integer, last_start bigint,
  created_at timestamptz not null default now(), off_at timestamptz);
alter table public.live_tokens enable row level security;
create index if not exists live_tokens_fam on public.live_tokens (family_id) where off_at is null;
create or replace function private.live_ping(p_family uuid, p_baby uuid) returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if p_family is null or p_baby is null or not exists (select 1 from live_tokens where family_id = p_family and off_at is null) then return; end if;
  if exists (select 1 from notify_queue where tbl = 'live' and done_at is null and claimed_at is null and record->>'baby_id' = p_baby::text and created_at > now() - interval '1 minute') then return; end if;
  insert into notify_queue (tbl, record, run_after) values ('live', jsonb_build_object('family_id', p_family, 'baby_id', p_baby), now());
  perform notify_kick_now();
exception when others then null;
end $function$;
create or replace function private.live_on_change() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  if tg_table_name = 'baby_logs' and coalesce(r->>'kind', '') not in ('breast', 'formula', 'pumped', 'sleep', 'diaper') then return null; end if;
  if tg_table_name = 'feed_timers' then
    if tg_op = 'UPDATE' and old.state is not distinct from new.state then return null; end if;
    if not exists (select 1 from babies where id = (r->>'baby_id')::uuid) then return null; end if;   -- 가족이 각자 쓰는 타이머는 카드가 없음
  end if;
  perform private.live_ping((r->>'family_id')::uuid, (r->>'baby_id')::uuid);
  return null;
exception when others then return null;
end $function$;
create or replace trigger live_card after insert or update on public.feed_timers for each row execute function private.live_on_change();
create or replace trigger live_card after insert or update or delete on public.baby_logs for each row execute function private.live_on_change();
create or replace trigger live_card after insert or update of state on public.widget_taps for each row execute function private.live_on_change();
-- 앱이 애플에서 받은 카드 열쇠를 알려 줌. start 새 카드를 띄우는 열쇠 · update 떠 있는 카드를 바꾸는 열쇠 · gone 카드를 치움 · off 카드 안 쓰기
create or replace function public.live_token(p_token text, p_kind text, p_apns text default null, p_baby uuid default null, p_os integer default null) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare c record;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  if p_kind = 'off' then update live_tokens set off_at = now() where token_id = c.token_id and off_at is null; return jsonb_build_object('ok', true); end if;
  if p_apns is null or length(p_apns) not between 32 and 400 or p_apns !~ '^[0-9a-f]+$' then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if p_kind = 'gone' then update live_tokens set off_at = now() where apns = p_apns and token_id = c.token_id and off_at is null; return jsonb_build_object('ok', true); end if;
  if p_kind not in ('start', 'update') then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if not c.is_parent then return jsonb_build_object('ok', false, 'why', 'role'); end if;
  if p_kind = 'update' and not exists (select 1 from babies where id = p_baby and family_id = c.family_id) then return jsonb_build_object('ok', false, 'why', 'baby'); end if;
  update live_tokens set off_at = now() where token_id = c.token_id and kind = p_kind and apns <> p_apns and off_at is null and (p_kind = 'start' or baby_id = p_baby);
  insert into live_tokens (token_id, user_id, family_id, kind, baby_id, apns, os) values (c.token_id, c.user_id, c.family_id, p_kind, case when p_kind = 'update' then p_baby end, p_apns, p_os)
    on conflict (apns) do update set token_id = excluded.token_id, user_id = excluded.user_id, family_id = excluded.family_id, baby_id = excluded.baby_id, os = excluded.os, off_at = null;
  if p_kind = 'update' then perform private.live_ping(c.family_id, p_baby); end if;   -- 카드가 뜨는 사이에 바뀐 것을 바로 맞춤
  return jsonb_build_object('ok', true);
end $function$;
-- 보낼 것 정하기 (notify 함수만 부름): 떠 있는 카드는 바꾸고, 없으면 타이머가 돌 때만 새로 띄움(한 번 먹일 때 한 번만)
create or replace function public.live_plan(p_family uuid, p_baby uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare t record; u record; s record; v jsonb; out jsonb := '[]'; st bigint; ml int; nm text;
begin
  for t in select w.id, w.user_id, m.side from widget_tokens w join members m on m.user_id = w.user_id and m.family_id = w.family_id and m.role = 'parent'
            where w.family_id = p_family and w.revoked_at is null and exists (select 1 from live_tokens l where l.token_id = w.id and l.off_at is null) loop
    v := private.widget_view(t.id, t.user_id, p_family, true, 0, coalesce(t.side, 'B'), p_baby) - 'babies' - 'undo' - 'v' - 'now';
    if coalesce((v->>'ok')::boolean, false) is not true then continue; end if;
    st := (v->'timer'->>'start')::bigint; ml := least(300, greatest(10, coalesce((round((v->'bottle'->>'ml')::numeric / 10) * 10)::int, 60))); nm := v->'baby'->>'name';
    select * into u from live_tokens where token_id = t.id and kind = 'update' and baby_id = p_baby and off_at is null and created_at > now() - interval '8 hours' order by created_at desc limit 1;
    if u.id is not null then
      out := out || jsonb_build_object('apns', u.apns, 'event', 'update', 'baby', p_baby, 'state', jsonb_build_object('j', v::text, 'ml', ml));
      continue;
    end if;
    if st is null or st < (extract(epoch from now()) * 1000)::bigint - 3 * 3600000 then continue; end if;
    select * into s from live_tokens where token_id = t.id and kind = 'start' and off_at is null order by created_at desc limit 1;
    if s.id is null or s.last_start is not distinct from st then continue; end if;
    update live_tokens set last_start = st where id = s.id;
    out := out || jsonb_build_object('apns', s.apns, 'event', 'start', 'baby', p_baby, 'os', s.os, 'name', nm, 'state', jsonb_build_object('j', v::text, 'ml', ml));
  end loop;
  return out;
end $function$;
create or replace function public.live_gone(p_apns text) returns void language sql security definer set search_path to 'public' as $function$ update live_tokens set off_at = now() where apns = p_apns; $function$;
revoke all on function public.live_token(text, text, text, uuid, integer), public.live_plan(uuid, uuid), public.live_gone(text) from public, anon, authenticated;
grant execute on function public.live_token(text, text, text, uuid, integer) to anon, authenticated;
grant execute on function public.live_plan(uuid, uuid), public.live_gone(text) to service_role;
revoke all on function private.live_ping(uuid, uuid), private.live_on_change() from public, anon, authenticated;
