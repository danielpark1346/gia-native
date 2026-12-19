create or replace function public.reclaim_by_phone()
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_new  uuid := auth.uid();
  v_e164 text;
  v_phone text;
  v_olds uuid[];
begin
  if v_new is null then
    return json_build_object('ok', false, 'reason', 'no_session');
  end if;

  select phone into v_e164 from auth.users where id = v_new;
  if v_e164 is null or v_e164 = '' then
    return json_build_object('ok', false, 'reason', 'no_phone');
  end if;

  -- E.164(8210...) -> 국내형(010...)
  v_phone := regexp_replace(v_e164, '\D', '', 'g');
  if left(v_phone, 2) = '82' then
    v_phone := '0' || substr(v_phone, 3);
  end if;

  -- 이 폰번호에 묶인 옛 uid들(members + identity_log 원장), 새 uid 제외
  select array_agg(distinct uid) into v_olds from (
    select user_id as uid from members      where phone = v_phone and user_id <> v_new
    union
    select user_id as uid from identity_log where phone = v_phone and user_id <> v_new
  ) q;

  -- 1) created_by 콘텐츠 -> 새 uid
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

  -- 2) 복합키 user_id 콘텐츠 -> 새 uid (충돌 회피: 이미 새 uid 행 있으면 옛 행 유지)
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

  -- chat_reads: (가족,방)별 최대 읽음으로 병합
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

  -- 4) 새 uid 멤버십 생성(옛 프로필 중 가장 완성된 것)
  insert into members(user_id, phone, role, chon, side, nickname, avatar_path, bio, family_id, real_name)
  select v_new, v_phone, m.role, m.chon, m.side, m.nickname, m.avatar_path, m.bio, m.family_id, m.real_name
  from (select distinct on (family_id) family_id, role, chon, side, nickname, avatar_path, bio, real_name, joined_at
        from members where phone = v_phone and user_id <> v_new
        order by family_id, (avatar_path is not null) desc, joined_at desc) m
  on conflict (user_id, family_id) do nothing;

  -- 기존 내 멤버 행에 옛 프로필 채우기
  update members cur set
    avatar_path = coalesce(cur.avatar_path, old.avatar_path),
    nickname    = coalesce(cur.nickname,    old.nickname),
    bio         = coalesce(cur.bio,         old.bio),
    real_name   = coalesce(cur.real_name,   old.real_name),
    phone       = coalesce(cur.phone,       v_phone)
  from (select distinct on (family_id) family_id, avatar_path, nickname, bio, real_name
        from members where phone = v_phone and user_id <> v_new
        order by family_id, (avatar_path is not null) desc, joined_at desc) old
  where cur.user_id = v_new and cur.family_id = old.family_id;

  -- 5) 원장 기록
  insert into identity_log(phone, user_id, visit_count, active_sec, last_seen, created_at)
  values (v_phone, v_new, 1, 0, now(), now())
  on conflict (phone, user_id) do update set last_seen = now();

  return json_build_object('ok', true, 'phone', v_phone, 'moved_from', coalesce(array_length(v_olds,1),0));
end $$;

grant execute on function public.reclaim_by_phone() to anon, authenticated;
