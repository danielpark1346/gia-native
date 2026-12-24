-- 수유 알람·위젯: 마지막으로 입력한 것이 아니라 '지금 남아 있는 기록'만 봄. 지우거나 고친 뒤 이미 때가 지났으면 바로 알림
alter table public.babies add column if not exists feed_due_set timestamptz;
create or replace function public.feed_due_recalc(p_baby uuid) returns void language sql security definer set search_path to 'public' as $$
  update babies b set
    feed_due_log = l.id,
    feed_due_at = l.started_at + make_interval(mins => coalesce(b.feed_interval_min, 180))
  from (select null::int as k) z
  left join lateral (
    select id, started_at from baby_logs
    where baby_id = p_baby and kind in ('breast', 'formula', 'pumped') and started_at <= now() + interval '5 minutes'   -- 앞날로 잘못 적은 것은 세지 않음
    order by started_at desc limit 1) l on true
  where b.id = p_baby;
$$;
create or replace function public.feed_due_on_log() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.baby_id is not null and old.kind in ('breast', 'formula', 'pumped') then
    perform feed_due_recalc(old.baby_id);
    if tg_op = 'DELETE' or new.started_at is distinct from old.started_at or new.kind is distinct from old.kind then update babies set feed_due_set = now() where id = old.baby_id; end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.baby_id is not null and new.kind in ('breast', 'formula', 'pumped')
     and (tg_op = 'INSERT' or new.baby_id is distinct from old.baby_id or new.started_at is distinct from old.started_at or new.kind is distinct from old.kind) then
    perform feed_due_recalc(new.baby_id);
  end if;
  return null;
end $$;
create or replace function public.feed_due_claim() returns table(baby_id uuid, family_id uuid, baby_first text, baby_name text, interval_min integer, last_at timestamptz) language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
begin
  -- 보내기 직전에 남아 있는 기록으로 한 번 더 셈
  perform feed_due_recalc(x.id) from (select id from babies where feed_alarm and feed_due_at between now() - interval '6 hours' and now() and last_feed_notified is distinct from feed_due_log) x;
  return query
  update babies b set last_feed_notified = b.feed_due_log
  where b.feed_alarm and b.feed_due_at <= now()
    and (b.feed_due_at >= now() - interval '60 minutes'
      or (b.feed_due_at >= now() - interval '6 hours' and b.feed_due_set between now() - interval '60 minutes' and now() - interval '2 minutes'))   -- 잘못 적은 것을 지웠더니 이미 때가 지난 경우. 바로 다시 적는 중일 수 있어 2분은 기다림
    and b.feed_due_log is not null and b.last_feed_notified is distinct from b.feed_due_log
  returning b.id, b.family_id, b.baby_first, b.baby_name, coalesce(b.feed_interval_min, 180),
            b.feed_due_at - make_interval(mins => coalesce(b.feed_interval_min, 180));
end $$;
do $do$
declare s text := pg_get_functiondef('private.widget_view(uuid,uuid,uuid,boolean,integer,text,uuid)'::regprocedure); t text;
begin
  if position('interval ''5 minutes''' in s) > 0 then return; end if;
  t := replace(s, $a$l.started_at > now() - interval '7 days'$a$, $a$l.started_at > now() - interval '7 days' and l.started_at <= now() + interval '5 minutes'$a$);
  if t = s then raise exception 'widget_view 모양이 달라서 고치지 않음'; end if;
  execute t;
end $do$;
