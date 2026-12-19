-- 알림 서버(notify v37)가 스토리→피드 전환 시 created_at=지금 으로 직접 넣으므로 우회 트리거는 끔
alter table public.post_photos disable trigger story_post_bump;
