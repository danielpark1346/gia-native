-- 친구(99촌)는 가족방에서 나간 사람 목록(전화번호 포함)과 방문 기록을 못 보게
alter policy fro_select on public.family_room_out using ((select is_member()) and not (select is_friend()));
alter policy vlog_sel on public.visit_log using ((select is_member()) and not (select is_friend()));
-- 로그인 안 한 사람(anon)에게 남아 있던 표 권한 정리 (규칙으로 이미 막혀 있었지만 이중으로)
revoke all on public.baby_growth, public.msg_votes, public.post_votes, public.stories, public.story_comments, public.story_likes, public.story_views, public.visit_log from anon;
