-- 알림 대기열: 새 글·메시지·댓글 등이 생길 때마다 알림 함수를 한 번씩 부르던 것을
-- 대기열(notify_queue)에 쌓고, 함수 하나가 여러 건을 묶어 처리하도록 바꿈.
--  · 함수가 이미 돌고 있으면 새로 부르지 않음(돌고 있는 함수가 이어서 처리)
--  · 실패하면 최대 3번까지 다시 시도, 혹시 남은 건 1분마다 다시 확인
--  · 새 게시물은 사진이 다 올라갈 시간(5초) 뒤에 처리
create table if not exists public.notify_queue (
  id bigserial primary key,
  tbl text not null,
  record jsonb not null,
  run_after timestamptz not null default now(),
  claimed_at timestamptz,
  attempts int not null default 0,
  done_at timestamptz,
  err text,
  created_at timestamptz not null default now()
);
create index if not exists notify_queue_pending on public.notify_queue (run_after) where done_at is null;
alter table public.notify_queue enable row level security;   -- 규칙 없음 = 앱에서는 못 봄(서버 함수만)

create table if not exists public.notify_kick (id int primary key check (id = 1), running_until timestamptz);
insert into public.notify_kick (id) values (1) on conflict do nothing;
alter table public.notify_kick enable row level security;

-- 알림 함수가 처리할 것 가져가기 (동시에 여러 개가 돌아도 같은 걸 두 번 가져가지 않음)
create or replace function public.notify_claim(p_n int default 20)
returns table (id bigint, tbl text, record jsonb, attempts int)
language sql security definer set search_path = public as $$
  update notify_queue q set claimed_at = now(), attempts = q.attempts + 1
  where q.id in (
    select x.id from notify_queue x
    where x.done_at is null and x.run_after <= now() and x.attempts < 3
      and (x.claimed_at is null or x.claimed_at < now() - interval '2 minutes')
    order by x.id limit greatest(1, least(p_n, 100))
    for update skip locked)
  returning q.id, q.tbl, q.record, q.attempts;
$$;
revoke all on function public.notify_claim(int) from public, anon, authenticated;

-- 함수에게 '일 시작' 신호 (이미 돌고 있으면 안 보냄)
create or replace function public.notify_kick_now()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_secret text; v_until timestamptz;
begin
  -- 줄을 잠그고 기다리면 동시에 쓰는 사람들이 줄 서게 되니, 읽기만 하고 + 안 기다리는 잠금으로 한 명만 신호
  select running_until into v_until from notify_kick where id = 1;
  if v_until is not null and v_until > now() then return; end if;
  if not pg_try_advisory_xact_lock(hashtext('notify_kick')) then return; end if;
  update notify_kick set running_until = now() + interval '20 seconds' where id = 1;
  select hook_secret into v_secret from push_config where id = 1;
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://nisdhfbrswznycpozprl.supabase.co/functions/v1/notify',
    body := jsonb_build_object('table', 'drain'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 10000);
end $$;
revoke all on function public.notify_kick_now() from public, anon, authenticated;

-- 기존 트리거 함수: 바로 부르지 않고 대기열에 넣은 뒤 '일 시작' 신호
create or replace function public.push_notify()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into notify_queue (tbl, record, run_after)
  values (tg_table_name, to_jsonb(new), now() + case when tg_table_name = 'posts' then interval '5 seconds' else interval '0' end);
  perform notify_kick_now();
  return new;
exception when others then return new;
end $$;

-- 안전망: 1분마다 남은 게 있으면 함수 깨우기 (+ 처리 끝난 지 하루 지난 기록 정리는 함수가 함)
create or replace function public.notify_sweep()
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from notify_queue where done_at is null and run_after <= now() and attempts < 3
             and (claimed_at is null or claimed_at < now() - interval '2 minutes')) then
    update notify_kick set running_until = null where id = 1 and running_until < now();
    perform notify_kick_now();
  end if;
end $$;
revoke all on function public.notify_sweep() from public, anon, authenticated;

select cron.unschedule('jia-notify-sweep') where exists (select 1 from cron.job where jobname = 'jia-notify-sweep');
select cron.schedule('jia-notify-sweep', '* * * * *', 'select public.notify_sweep()');

-- 알림 함수(서버 역할)만 쓸 수 있게
grant execute on function public.notify_claim(int) to service_role;
grant execute on function public.notify_kick_now() to service_role;
grant select, insert, update, delete on public.notify_queue, public.notify_kick to service_role;
grant usage, select on sequence public.notify_queue_id_seq to service_role;
