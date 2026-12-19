alter table public.baby_events drop constraint if exists baby_events_notify_scope_check;
alter table public.baby_events add constraint baby_events_notify_scope_check
  check (notify_scope in ('me','parents','all','people') or notify_scope ~ '^chon:[0-6]$');
alter table public.baby_events add column if not exists notify_phones text[] not null default '{}';
