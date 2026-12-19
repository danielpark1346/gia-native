-- 채팅 실시간을 '가족 채널 신호' 방식으로:
-- 메시지가 생기거나·고쳐지거나·지워지면 그 가족의 비공개 채널(fam:<가족id>)에 'chg' 신호만 보냄.
-- 신호에는 내용·방 이름을 넣지 않음(1:1·친가/외가 방은 가족 전원이 보면 안 되므로).
-- 신호를 받은 앱은 msgs_sync(권한 검사 적용)로 바뀐 것만 받아감.
-- 신호 보내기가 실패해도 메시지 저장은 막지 않음.

create or replace function public.rt_msg_ping()
returns trigger language plpgsql security definer set search_path = public as $$
declare fid uuid := coalesce(case when tg_op = 'DELETE' then old.family_id else new.family_id end, null);
begin
  if fid is not null then
    begin
      perform realtime.send(jsonb_build_object('t', 'msg'), 'chg', 'fam:' || fid::text, true);
    exception when others then null;
    end;
  end if;
  return null;
end $$;
revoke all on function public.rt_msg_ping() from public, anon, authenticated;

drop trigger if exists rt_msg_ping on public.messages;
create trigger rt_msg_ping after insert or update or delete on public.messages
  for each row execute function public.rt_msg_ping();
