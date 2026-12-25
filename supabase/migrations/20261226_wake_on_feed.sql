-- 자는 중에 수유 타이머를 누르면 깬 것으로 봄: 누른 시각으로 수면 기록을 끝냄 (앱·위젯·잠금화면 어디서 눌러도 같음)
-- 엄마·아빠가 같이 쓰는 타이머만(baby_id 가 진짜 아기). 16시간 넘게 켜져 있던 수면은 끄는 걸 잊은 것일 수 있어 그대로 둠(앱이 물어봄)
create or replace function private.wake_on_feed() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare s jsonb := new.state; v_at timestamptz;
begin
  if s ->> 'side' is null or s ->> 'sideAt' is null then return null; end if;
  if tg_op = 'UPDATE' and old.state ->> 'side' is not distinct from s ->> 'side' and old.state ->> 'sideAt' is not distinct from s ->> 'sideAt' then return null; end if;
  v_at := least(to_timestamp((s ->> 'sideAt')::numeric / 1000.0), clock_timestamp());
  update baby_logs l set ended_at = v_at
    where l.baby_id = new.baby_id and l.family_id = new.family_id and l.kind = 'sleep' and l.ended_at is null
      and l.started_at < v_at and l.started_at > v_at - interval '16 hours';
  return null;
exception when others then return null;   -- 수유 타이머는 어떤 경우에도 켜져야 함
end $function$;
revoke all on function private.wake_on_feed() from public, anon, authenticated;
create or replace trigger wake_on_feed after insert or update of state on public.feed_timers for each row execute function private.wake_on_feed();
