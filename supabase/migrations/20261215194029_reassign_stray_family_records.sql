-- 9개 가족 번호에 안 묶인 떠돌이 uid가 들고 있는 "의미있는" 가족 기록을 지아아빠(a082fc95)로 귀속
do $$
declare v_keep uuid[];
  v_dad uuid := 'a082fc95-71b2-48f0-b3ce-1d13c47507aa';
begin
  select array_agg(distinct uid) into v_keep from (
    select user_id uid from members where phone in ('<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>')
    union
    select user_id from identity_log where phone in ('<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>','<PHONE>')
  ) q;

  update baby_events set created_by = v_dad where not (created_by = any(v_keep));
  update baby_growth set created_by = v_dad where not (created_by = any(v_keep));
  update chat_rooms  set created_by = v_dad where not (created_by = any(v_keep));

  -- 좋아요·투표·반응: 지아아빠가 이미 같은 대상에 없으면 귀속(충돌 회피)
  update post_likes t set user_id = v_dad where not (t.user_id = any(v_keep))
    and not exists (select 1 from post_likes x where x.post_id=t.post_id and x.user_id=v_dad);
  update post_votes t set user_id = v_dad where not (t.user_id = any(v_keep))
    and not exists (select 1 from post_votes x where x.post_id=t.post_id and x.option_id=t.option_id and x.user_id=v_dad);
  update message_reactions t set user_id = v_dad where not (t.user_id = any(v_keep))
    and not exists (select 1 from message_reactions x where x.message_id=t.message_id and x.user_id=v_dad);
  update msg_votes t set user_id = v_dad where not (t.user_id = any(v_keep))
    and not exists (select 1 from msg_votes x where x.message_id=t.message_id and x.option_id=t.option_id and x.user_id=v_dad);
end $$;
