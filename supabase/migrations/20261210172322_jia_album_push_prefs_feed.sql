-- 기기별 알림 종류 on/off
alter table public.push_subscriptions add column if not exists notify_feed boolean not null default false;
alter table public.push_subscriptions add column if not exists notify_msg  boolean not null default true;
alter table public.push_subscriptions add column if not exists notify_cmt  boolean not null default true;
alter table public.push_subscriptions add column if not exists notify_post boolean not null default true;

-- 같은 수유 기록으로 두 번 알리지 않게
alter table public.push_config add column if not exists last_feed_notified uuid;

-- 5분마다 수유 시간 확인 → notify 함수
create extension if not exists pg_cron;
create or replace function public.push_feed_check() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_secret text;
begin
  select hook_secret into v_secret from push_config where id = 1;
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://nisdhfbrswznycpozprl.supabase.co/functions/v1/notify',
    body := jsonb_build_object('table', 'feed_check'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 10000);
end $$;
revoke execute on function public.push_feed_check() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'jia-feed-check';
select cron.schedule('jia-feed-check', '*/5 * * * *', $$select public.push_feed_check()$$);
