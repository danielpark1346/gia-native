create or replace function public.reclaim_phone(p_phone text)
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_new  uuid := auth.uid();
  v_phone text;
  v_olds uuid[];
begin
  if v_new is null then
    return json_build_object('ok', false, 'reason', 'no_session');
  end if;

  v_phone := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  if left(v_phone, 2) = '82' then v_phone := '0' || substr(v_phone, 3); end if;
  if length(v_phone) < 10 then
    return json_build_object('ok', false, 'reason', 'bad_phone');
  end if;

  -- 보안: 호출자가 이미 그 폰번호로 가입된 멤버일 때만 허용(남의 폰 도용 차단)
  if not exists (select 1 from members where user_id = v_new and phone = v_phone) then
    return json_build_object('ok', false, 'reason', 'not_member');
  end if;

  -- 이 폰번호의 옛 uid들(members + identity_log 원장), 현재 uid 제외
  select array_agg(distinct uid) into v_olds from (
    select user_id as uid from members      where phone = v_phone and user_id <> v_new
    union
    select user_id as uid from identity_log where phone = v_phone and user_id <> v_new
  ) q;

  if v_olds is null then
    return json_build_object('ok', true, 'phone', v_phone, 'moved_from', 0);
  end if;

  -- 1) created_by 콘텐츠 -> 현재 uid
  update posts          set created_by = v_new where created_by = any(v_olds);
  update post_comments  set created_by = v_new where created_by = any(v_olds);
  update messages       set created_by = v_new where created_by = any(v_olds);
  update baby_logs      set created_by = v_new where created_by = any(v_olds);
  update baby_events    set created_by = v_new where created_by = any(v_olds);
  update baby_growth    set created_by = v_new where created_by = any(v_olds);
  update stories        set created_by = v_new where created_by = any(v_olds);
  update story_comments set created_by = v_new where created_by = any(v_olds);
  update broadcasts     set created_by = v_new where created_by = any(v_olds);
  update chat_rooms     set created_by = v_new where created_by = any(v_olds);
  update invite_codes   set created_by = v_new where created_by = any(v_olds);
  update families       set created_by = v_new where created_by = any(v_olds);

  -- 2) 복합키 user_id 콘텐츠 -> 현재 uid (충돌 회피)
  update post_likes t set user_id = v_new
   where t.user_id = any(v_olds)
     and not exists (select 1 from post_likes x where x.post_id=t.post_id and x.user_id=v_new);
  update post_votes t set user_id = v_new
   where t.user_id = any(v_olds)
     and not exists (select 1 from post_votes x where x.post_id=t.post_id and x.option_id=t.option_id and x.user_id=v_new);
  update story_likes t set user_id = v_new
   where t.user_id = any(v_olds)
     and not exists (select 1 from story_likes x where x.story_id=t.story_id and x.user_id=v_new);
  update story_views t set user_id = v_new
   where t.user_id = any(v_olds)
     and not exists (select 1 from story_views x where x.story_id=t.story_id and x.user_id=v_new);
  update message_reactions t set user_id = v_new
   where t.user_id = any(v_olds)
     and not exists (select 1 from message_reactions x where x.message_id=t.message_id and x.user_id=v_new);
  update msg_votes t set user_id = v_new
   where t.user_id = any(v_olds)
     and not exists (select 1 from msg_votes x where x.message_id=t.message_id and x.option_id=t.option_id and x.user_id=v_new);

  insert into chat_reads(family_id, user_id, room, last_read_id, updated_at)
  select cr.family_id, v_new, cr.room, max(cr.last_read_id), now()
  from chat_reads cr
  where cr.user_id = any(v_olds)
  group by cr.family_id, cr.room
  on conflict (family_id, user_id, room)
  do update set last_read_id = greatest(chat_reads.last_read_id, excluded.last_read_id);

  -- 3) 단순 user_id 테이블
  update push_subscriptions set user_id = v_new where user_id = any(v_olds);
  update visit_log          set user_id = v_new where user_id = any(v_olds);
  update join_attempts      set user_id = v_new where user_id = any(v_olds);

  -- 4) 현재 멤버 행에 옛 프로필 채우기(비어있을 때만)
  update members cur set
    avatar_path = coalesce(cur.avatar_path, old.avatar_path),
    nickname    = coalesce(cur.nickname,    old.nickname),
    bio         = coalesce(cur.bio,         old.bio),
    real_name   = coalesce(cur.real_name,   old.real_name)
  from (select distinct on (family_id) family_id, avatar_path, nickname, bio, real_name
        from members where phone = v_phone and user_id <> v_new
        order by family_id, (avatar_path is not null) desc, joined_at desc) old
  where cur.user_id = v_new and cur.family_id = old.family_id;

  -- 5) 원장 기록
  insert into identity_log(phone, user_id, visit_count, active_sec, last_seen, created_at)
  values (v_phone, v_new, 1, 0, now(), now())
  on conflict (phone, user_id) do update set last_seen = now();

  return json_build_object('ok', true, 'phone', v_phone, 'moved_from', array_length(v_olds,1));
end $$;

grant execute on function public.reclaim_phone(text) to anon, authenticated;
