-- 수유 알림 점검: 5분마다 '모든 아기'의 마지막 수유 기록을 뒤지던 것을
-- 아기마다 '다음 알림 시각(feed_due_at)'을 미리 적어두고, 그 시각이 된 아기만 바로 찾도록 바꿈.
-- 수유 기록이 생기거나·고쳐지거나·지워질 때, 수유 간격을 바꿀 때 다시 계산함.
alter table public.babies add column if not exists feed_due_at timestamptz;
alter table public.babies add column if not exists feed_due_log uuid;
create index if not exists babies_feed_due on public.babies (feed_due_at) where feed_due_at is not null;

create or replace function public.feed_due_recalc(p_baby uuid)
returns void language sql security definer set search_path = public as $$
  update babies b set
    feed_due_log = l.id,
    feed_due_at = l.started_at + make_interval(mins => coalesce(b.feed_interval_min, 180))
  from (select null::int as k) z
  left join lateral (
    select id, started_at from baby_logs
    where baby_id = p_baby and kind in ('breast', 'formula', 'pumped')
    order by started_at desc limit 1) l on true
  where b.id = p_baby;
$$;
revoke all on function public.feed_due_recalc(uuid) from public, anon, authenticated;

create or replace function public.feed_due_on_log()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.baby_id is not null and old.kind in ('breast', 'formula', 'pumped') then
    perform feed_due_recalc(old.baby_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.baby_id is not null and new.kind in ('breast', 'formula', 'pumped')
     and (tg_op = 'INSERT' or new.baby_id is distinct from old.baby_id or new.started_at is distinct from old.started_at or new.kind is distinct from old.kind) then
    perform feed_due_recalc(new.baby_id);
  end if;
  return null;
end $$;
revoke all on function public.feed_due_on_log() from public, anon, authenticated;
drop trigger if exists feed_due on public.baby_logs;
create trigger feed_due after insert or update or delete on public.baby_logs
  for each row execute function public.feed_due_on_log();

create or replace function public.feed_due_on_baby()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.feed_interval_min is distinct from old.feed_interval_min then perform feed_due_recalc(new.id); end if;
  return null;
end $$;
revoke all on function public.feed_due_on_baby() from public, anon, authenticated;
drop trigger if exists feed_due on public.babies;
create trigger feed_due after update of feed_interval_min on public.babies
  for each row execute function public.feed_due_on_baby();

-- 기존 아기들 채우기
select public.feed_due_recalc(id) from public.babies;

-- 점검: 알림 시각이 지난 지 60분 안 된, 아직 안 보낸 아기만 (인덱스로 바로 찾음)
create or replace function public.feed_due_claim()
returns table(baby_id uuid, family_id uuid, baby_first text, baby_name text, interval_min integer, last_at timestamptz)
language sql security definer set search_path = public as $$
  update babies b set last_feed_notified = b.feed_due_log
  where b.feed_due_at <= now() and b.feed_due_at >= now() - interval '60 minutes'
    and b.feed_due_log is not null and b.last_feed_notified is distinct from b.feed_due_log
  returning b.id, b.family_id, b.baby_first, b.baby_name, coalesce(b.feed_interval_min, 180),
            b.feed_due_at - make_interval(mins => coalesce(b.feed_interval_min, 180));
$$;
