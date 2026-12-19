alter table public.baby_events drop constraint if exists baby_events_notify_scope_check;
alter table public.baby_events add constraint baby_events_notify_scope_check check (notify_scope in ('all','me','parents','chon','people'));
alter table public.baby_events add column if not exists notify_chon int check (notify_chon is null or notify_chon between 0 and 99);
alter table public.baby_events add column if not exists notify_phones text[] not null default '{}';
