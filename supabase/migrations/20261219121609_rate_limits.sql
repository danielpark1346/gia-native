-- 남용 제한(rate limit) 공용 장치 + 관리자 키 보호
-- 1) private.rate_hits: "무엇을(key) 언제(at)" 기록. 앱(anon/authenticated)에서는 안 보임.
-- 2) private.rate_take(key, max, window): 기간 안 횟수가 max 미만이면 1회 기록하고 true, 아니면 false.
-- 3) public.rate_take_srv: Edge Function(service_role)만 부를 수 있는 같은 기능.
-- 4) 관리자 키: 함수 안에 적힌 값 → private.app_secrets 에 해시로 보관 + 10분에 틀린 시도 10회 넘으면 잠금.
-- 5) 신고·차단·초대코드 발급에 사람당 횟수 제한.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.rate_hits (
  key text not null,
  at  timestamptz not null default now()
);
create index if not exists rate_hits_key_at on private.rate_hits (key, at desc);

create or replace function private.rate_take(p_key text, p_max int, p_window interval)
returns boolean language plpgsql security definer set search_path = private, pg_temp as $$
declare n int;
begin
  -- 같은 key 동시 요청이 함께 통과하지 않게 key 단위로 잠금
  perform pg_advisory_xact_lock(hashtext('rate:' || p_key));
  select count(*) into n from private.rate_hits where key = p_key and at > now() - p_window;
  if n >= p_max then return false; end if;
  insert into private.rate_hits(key) values (p_key);
  return true;
end $$;
revoke all on function private.rate_take(text,int,interval) from public, anon, authenticated;

-- Edge Function 용 (service_role 전용)
create or replace function public.rate_take_srv(p_key text, p_max int, p_window_sec int)
returns boolean language sql security definer set search_path = private, pg_temp as $$
  select private.rate_take(p_key, p_max, make_interval(secs => p_window_sec));
$$;
revoke all on function public.rate_take_srv(text,int,int) from public, anon, authenticated;
grant execute on function public.rate_take_srv(text,int,int) to service_role;

-- 오래된 기록 정리 (하루 지난 것) — 수유 알림 점검과 같은 cron에 얹지 않고 따로 매시간
create or replace function private.rate_gc() returns void language sql security definer set search_path = private, pg_temp as $$
  delete from private.rate_hits where at < now() - interval '2 days';
$$;
revoke all on function private.rate_gc() from public, anon, authenticated;
select cron.schedule('gia-rate-gc', '17 * * * *', 'select private.rate_gc()')
where not exists (select 1 from cron.job where jobname = 'gia-rate-gc');

-- ── 관리자 키: 해시로 보관 + 틀린 시도 제한 ──
create extension if not exists pgcrypto with schema extensions;
create table if not exists private.app_secrets (name text primary key, value text not null);
-- 값은 마이그레이션 파일에 쓰지 않음. (적용 시 지금 키의 해시를 옮겨 담음 — 아래 _admin_ok 교체 전에 따로 실행)

create or replace function public._admin_ok(p_key text)
returns boolean language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
declare h text;
begin
  -- 10분 안에 틀린 시도가 10번 넘으면 맞는 키여도 잠깐 거절
  if (select count(*) from private.rate_hits where key = 'admin:fail' and at > now() - interval '10 minutes') >= 10 then
    return false;
  end if;
  select value into h from private.app_secrets where name = 'admin_key_sha256';
  if h is not null and p_key is not null and encode(extensions.digest(p_key, 'sha256'), 'hex') = h then
    return true;
  end if;
  insert into private.rate_hits(key) values ('admin:fail');
  return false;
end $$;
revoke all on function public._admin_ok(text) from public, anon, authenticated;

-- ── 신고·차단·초대코드: 사람당 횟수 제한 ──
create or replace function public.report_content(p_type text, p_id text, p_target_phone text, p_reason text, p_family_id uuid default null)
returns json language plpgsql security definer set search_path = public as $$
declare me text := my_phone();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  -- 같은 대상 중복 신고는 조용히 성공 처리, 사람당 하루 30건
  if exists (select 1 from reports where reporter_phone = me and target_type = p_type and target_id = p_id) then
    return json_build_object('ok', true, 'dup', true);
  end if;
  if not private.rate_take('report:' || me, 30, interval '1 day') then raise exception 'too_many_attempts'; end if;
  insert into reports(reporter_phone, target_type, target_id, target_phone, family_id, reason)
  values (me, p_type, p_id, regexp_replace(coalesce(p_target_phone,''),'\D','','g'), p_family_id, left(coalesce(p_reason,''),500));
  return json_build_object('ok', true);
end $$;

create or replace function public.block_user(p_phone text)
returns json language plpgsql security definer set search_path = public as $$
declare me text := my_phone(); t text := regexp_replace(coalesce(p_phone,''),'\D','','g');
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if t = '' or t = me then raise exception 'bad_target'; end if;
  if not private.rate_take('block:' || me, 60, interval '1 hour') then raise exception 'too_many_attempts'; end if;
  insert into blocks(blocker_phone, blocked_phone, active) values (me, t, true)
    on conflict (blocker_phone, blocked_phone) do update set active = true;
  return json_build_object('ok', true);
end $$;

create or replace function public.issue_invite_code(p_chon integer, p_side text default 'B', p_label text default null)
returns json language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_fid uuid := active_family(); v_code text; v_role text; v_side text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if v_fid is null then raise exception 'no_family'; end if;
  if not exists (select 1 from members where user_id=v_uid and family_id=v_fid and role='parent') then raise exception 'not_parent'; end if;
  if not private.rate_take('invcode:' || v_fid, 50, interval '1 day') then raise exception 'too_many_attempts'; end if;
  v_role := case when p_chon = 0 then 'parent' else 'family' end;
  v_side := case when p_chon = 0 then 'B' else coalesce(nullif(p_side,''),'B') end;
  loop
    v_code := upper(substr(md5(random()::text),1,6));
    exit when not exists (select 1 from invite_codes where code=v_code) and not exists (select 1 from families where invite_code=v_code);
  end loop;
  insert into invite_codes(code, family_id, chon, side, role, label, created_by)
  values (v_code, v_fid, coalesce(p_chon,99), v_side, v_role, nullif(trim(coalesce(p_label,'')),''), v_uid);
  return json_build_object('code', v_code, 'chon', coalesce(p_chon,99), 'side', v_side, 'label', nullif(trim(coalesce(p_label,'')),''));
end $$;

-- admin_overview(p_key)도 함수 안에 적힌 키 대신 _admin_ok 사용 (본문은 그대로, 키 확인 두 줄만 바꿈)
do $$
declare d text := pg_get_functiondef('public.admin_overview(text)'::regprocedure);
begin
  d := regexp_replace(d, E'declare v_secret text := ''[^'']*'';\\n', '');
  d := replace(d, 'if p_key is distinct from v_secret then', 'if not public._admin_ok(p_key) then');
  if position('_admin_ok' in d) = 0 or position('v_secret' in d) > 0 then raise exception 'admin_overview patch failed'; end if;
  execute d;
end $$;
