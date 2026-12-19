alter table public.push_subscriptions add column if not exists notify_log boolean not null default true;
drop trigger if exists push_on_log on public.baby_logs;
create trigger push_on_log after insert on public.baby_logs for each row execute function public.push_notify();
