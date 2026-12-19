-- 1) 메모·일기는 쓴 사람만 수정·삭제 (다른 기록은 엄마·아빠)
drop policy if exists logs_update on public.baby_logs;
drop policy if exists logs_delete on public.baby_logs;
create policy logs_update on public.baby_logs for update
  using (is_parent() and (kind <> 'note' or is_my_uid(created_by)))
  with check (is_parent() and (kind <> 'note' or is_my_uid(created_by)));
create policy logs_delete on public.baby_logs for delete
  using (is_parent() and (kind <> 'note' or is_my_uid(created_by)));

-- 2) 지아 캘린더
create table if not exists public.baby_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 60),
  kind text not null default 'etc' check (kind in ('vaccine','hospital','checkup','anniv','family','etc')),
  starts_at timestamptz not null,
  all_day boolean not null default false,
  memo text,
  remind_min int check (remind_min is null or remind_min between 0 and 10080),
  notify_scope text not null default 'all' check (notify_scope in ('parents','all')),
  done boolean not null default false,
  ref text,                                   -- 권장 접종 항목에서 만든 경우 그 키
  notified_at timestamptz,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists baby_events_starts_idx on public.baby_events(starts_at);
alter table public.baby_events enable row level security;
create policy ev_select on public.baby_events for select using (is_member());
create policy ev_insert on public.baby_events for insert with check (is_member() and created_by = auth.uid());
create policy ev_update on public.baby_events for update using (is_parent() or is_my_uid(created_by)) with check (is_parent() or is_my_uid(created_by));
create policy ev_delete on public.baby_events for delete using (is_parent() or is_my_uid(created_by));
grant select, insert, update, delete on public.baby_events to authenticated;
grant all on public.baby_events to service_role;
alter publication supabase_realtime add table public.baby_events;

-- 알림 시각이 바뀌면 다시 알릴 수 있게
create or replace function public.ev_reset_notified() returns trigger language plpgsql as $$
begin
  if new.starts_at is distinct from old.starts_at or new.remind_min is distinct from old.remind_min then new.notified_at := null; end if;
  return new;
end $$;
drop trigger if exists ev_reset on public.baby_events;
create trigger ev_reset before update on public.baby_events for each row execute function public.ev_reset_notified();

-- 3) 캘린더 알림 on/off
alter table public.push_subscriptions add column if not exists notify_cal boolean not null default true;
