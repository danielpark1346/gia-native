-- 실시간을 '가족 채널 신호' 방식으로 (17개 표)
-- 표가 바뀌면 그 가족의 비공개 채널(fam:<가족id>)에 'chg' 신호만 보냄. 받은 앱은 권한 검사되는 조회로 다시 받아감.
-- 신호에는 글·댓글 내용, 1:1 방 이름(전화번호가 들어감)을 넣지 않음. id·종류만.
-- 예전 방식(postgres_changes)은 바뀐 줄마다 서버가 접속자 전원의 권한을 하나하나 검사해서 사람이 늘면 무거워짐.
-- 신호 보내기가 실패해도 원래 저장은 막지 않음.
-- 옛 앱(v366 이하)이 아직 postgres_changes를 쓰므로 realtime 발행 목록은 이번엔 그대로 둠.

create or replace function public.rt_ping()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  fid uuid;
  p jsonb := jsonb_build_object('t', tg_table_name, 'op', lower(left(tg_op, 1)));
begin
  -- 접속 기록(마지막 접속·방문수·머문 시간)만 바뀐 건 화면에 안 보이니 신호 안 보냄 (자주 바뀜)
  if tg_table_name = 'members' and tg_op = 'UPDATE'
     and (to_jsonb(new) - 'last_seen' - 'visit_count' - 'active_sec') = (to_jsonb(old) - 'last_seen' - 'visit_count' - 'active_sec') then
    return null;
  end if;
  if tg_table_name = 'chat_room_members' then
    select family_id into fid from chat_rooms where id = r->>'room';
  else
    fid := (r->>'family_id')::uuid;
  end if;
  if fid is null then return null; end if;
  case tg_table_name
    when 'post_likes' then p := p || jsonb_build_object('pid', r->'post_id', 'uid', r->'user_id');
    when 'post_votes' then p := p || jsonb_build_object('pid', r->'post_id', 'uid', r->'user_id', 'oid', r->'option_id');
    when 'msg_votes' then p := p || jsonb_build_object('mid', r->'message_id', 'uid', r->'user_id', 'oid', r->'option_id');
    when 'post_comments' then p := p || jsonb_build_object('pid', r->'post_id', 'id', r->'id');
    when 'chat_reads' then
      p := p || jsonb_build_object('uid', r->'user_id', 'rid', r->'last_read_id');
      if coalesce(r->>'room', 'family') not like 'dm:%' then p := p || jsonb_build_object('room', coalesce(r->>'room', 'family')); end if;
    else null;
  end case;
  begin
    perform realtime.send(p, 'chg', 'fam:' || fid::text, true);
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public.rt_ping() from public, anon, authenticated;

create trigger rt_ping after insert or update or delete on public.messages for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.chat_rooms for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.chat_room_members for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.chat_reads for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.message_reactions for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.msg_votes for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.posts for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.post_photos for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.post_likes for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.post_votes for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.post_comments for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.stories for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.story_likes for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.story_comments for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.baby_logs for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.baby_events for each row execute function public.rt_ping();
create trigger rt_ping after insert or update or delete on public.members for each row execute function public.rt_ping();
