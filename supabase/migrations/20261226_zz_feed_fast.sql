-- 피드·활동 숫자 빠르게 (보이는 범위는 그대로)
-- 1) 글에 딸린 사진·좋아요·댓글을 읽을 때, 한 줄마다 can_see_post()를 부르던 것을 "그 글이 나에게 보이는가"를 posts의 규칙으로 바로 확인.
--    posts의 규칙은 (select …)로 묶여 있어 한 번만 계산됨. 쓰기(insert) 규칙과 can_see_post()는 그대로 둠.
alter policy photos_select on public.post_photos using ((select is_member()) and exists (select 1 from public.posts p where p.id = post_photos.post_id));
alter policy likes_select on public.post_likes using (exists (select 1 from public.posts p where p.id = post_likes.post_id));
alter policy comments_select on public.post_comments using (exists (select 1 from public.posts p where p.id = post_comments.post_id)
  and ((select is_god()) or created_by = (select auth.uid()) or (select is_parent())
    or (max_chon >= (select my_chon()) and (vis_side is null or (select my_side()) = 'B' or (select my_side()) = vis_side))));
-- 2) 피드는 "우리 가족 글을 최신순으로 30개": 가족 글을 전부 읽고 정렬하지 않도록 순서대로 된 색인
create index if not exists posts_family_created on public.posts (family_id, created_at desc);
create index if not exists posts_family_taken_created on public.posts (family_id, taken_on desc, created_at desc);
