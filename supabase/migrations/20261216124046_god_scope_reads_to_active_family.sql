-- tenant_isolation을 원래대로(family_id=my_family())로 되돌림.
-- god은 active_family()가 헤더 가족(X)을 반환 → my_family()=X → 읽기가 '현재 보는 가족'으로만 스코프.
-- 쓰기는 member_of(family_id)가 막음(비멤버 가족엔 불가).
do $$
declare t text;
  tbls text[] := array[
    'baby_events','baby_growth','baby_logs','chat_reads','chat_rooms','chat_state',
    'family_room_out','invites','members','message_reactions','messages','msg_votes',
    'post_comments','post_likes','post_photos','post_votes','posts','push_subscriptions',
    'stories','story_comments','story_likes','story_views','visit_log'];
begin
  foreach t in array tbls loop
    execute format('alter policy tenant_isolation on public.%I using (family_id = my_family())', t);
  end loop;
end $$;
