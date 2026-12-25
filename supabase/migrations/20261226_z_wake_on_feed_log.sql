-- 직접 입력하거나 말로 남긴 수유도, 자는 중이었다면 그 시각에 깬 것으로 봄 (타이머로 켠 수유는 wake_on_feed 가 이미 처리)
-- 수유 시작이 잠든 시각보다 뒤일 때만. 먹다가 잠든 경우(잠든 시각이 더 뒤)와 16시간 넘게 켜진 수면은 그대로 둠
create or replace function private.wake_on_feed_log() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  update baby_logs l set ended_at = new.started_at
    where l.baby_id = new.baby_id and l.family_id = new.family_id and l.kind = 'sleep' and l.ended_at is null
      and l.started_at < new.started_at and l.started_at > new.started_at - interval '16 hours' and new.started_at <= now() + interval '5 minutes';
  return null;
exception when others then return null;   -- 수유 기록은 어떤 경우에도 저장돼야 함
end $function$;
revoke all on function private.wake_on_feed_log() from public, anon, authenticated;
create or replace trigger wake_on_feed_log after insert on public.baby_logs for each row when (new.kind in ('breast', 'formula', 'pumped', 'solid')) execute function private.wake_on_feed_log();
