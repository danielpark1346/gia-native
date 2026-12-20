-- 알림 처리를 동시에 최대 4곳에서: 평소엔 1곳만 돌고, 처리 못 한 알림이 50개 넘게 밀리면 하나씩 더 깨움.
-- (같은 알림을 두 곳이 가져가는 일은 notify_claim의 skip locked로 막혀 있음)
create table if not exists public.notify_workers (slot int primary key check (slot between 1 and 4), running_until timestamptz);
insert into public.notify_workers (slot) values (1), (2), (3), (4) on conflict do nothing;
alter table public.notify_workers enable row level security;
grant select, insert, update on public.notify_workers to service_role;

create or replace function public.notify_kick_now()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_secret text; v_run int; v_backlog int; v_slot int;
begin
  select count(*) into v_run from notify_workers where running_until > now();
  if v_run >= 4 then return; end if;
  if v_run > 0 then   -- 이미 돌고 있으면, 많이 밀렸을 때만 하나 더
    select count(*) into v_backlog from (select 1 from notify_queue
      where done_at is null and claimed_at is null and run_after <= now() and attempts < 3 limit 50) z;
    if v_backlog < 50 then return; end if;
  end if;
  for v_slot in select slot from notify_workers where running_until is null or running_until < now() order by slot loop
    if pg_try_advisory_xact_lock(hashtext('notify_slot'), v_slot) then   -- 기다리지 않는 잠금: 동시에 쓰는 사람들이 줄 서지 않게
      update notify_workers set running_until = now() + interval '20 seconds' where slot = v_slot;
      select hook_secret into v_secret from push_config where id = 1;
      if v_secret is null then return; end if;
      perform net.http_post(
        url := 'https://nisdhfbrswznycpozprl.supabase.co/functions/v1/notify',
        body := jsonb_build_object('table', 'drain', 'slot', v_slot),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
        timeout_milliseconds := 10000);
      return;
    end if;
  end loop;
end $$;
revoke all on function public.notify_kick_now() from public, anon, authenticated;
grant execute on function public.notify_kick_now() to service_role;

create or replace function public.notify_sweep()
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from notify_queue where done_at is null and run_after <= now() and attempts < 3
             and (claimed_at is null or claimed_at < now() - interval '2 minutes')) then
    perform notify_kick_now();
  end if;
end $$;
revoke all on function public.notify_sweep() from public, anon, authenticated;
