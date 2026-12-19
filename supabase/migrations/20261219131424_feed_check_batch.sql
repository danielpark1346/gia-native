-- 수유 알림 점검을 한 번의 질의로: 아기마다 따로 묻던 것(아기 수만큼 왕복) → 알림 보낼 아기만 골라서 "보냄" 표시까지 한 번에.
-- 같은 점검이 겹쳐 돌아도 한 아기에 두 번 가지 않게, 표시(update)와 고르기를 같은 문장에서 함.

create index if not exists baby_logs_feed_last on public.baby_logs (baby_id, started_at desc)
  where kind in ('breast', 'formula', 'pumped');
create index if not exists notifications_read_at_idx on public.notifications (read_at) where read_at is not null;

create or replace function public.feed_due_claim()
returns table (baby_id uuid, family_id uuid, baby_first text, baby_name text, interval_min int, last_at timestamptz)
language sql security definer set search_path = public as $$
  with last as (
    select b.id, l.id as log_id, l.started_at, coalesce(b.feed_interval_min, 180) as iv
    from babies b
    cross join lateral (
      select id, started_at from baby_logs
      where baby_id = b.id and kind in ('breast', 'formula', 'pumped')
      order by started_at desc limit 1
    ) l
  ), due as (
    select * from last
    where now() >= started_at + make_interval(mins => iv)
      and now() - (started_at + make_interval(mins => iv)) <= interval '60 minutes'
  )
  update babies b set last_feed_notified = d.log_id
  from due d
  where b.id = d.id and b.last_feed_notified is distinct from d.log_id
  returning b.id, b.family_id, b.baby_first, b.baby_name, d.iv, d.started_at;
$$;
revoke all on function public.feed_due_claim() from public, anon, authenticated;
grant execute on function public.feed_due_claim() to service_role;
