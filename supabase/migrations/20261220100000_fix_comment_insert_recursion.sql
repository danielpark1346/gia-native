-- 댓글 작성 실패 고침: "infinite recursion detected in policy for relation post_comments"
-- 12/18 성능 정리 때 comments_insert 규칙이 post_comments를 직접 다시 읽게 바뀌어서(자기 자신 규칙을 또 거침) 모든 새 댓글이 실패했음.
-- 답글의 부모 댓글 확인을 security definer 함수로 옮김(규칙을 다시 타지 않음). 확인 내용은 같음: 부모가 같은 게시물의 댓글이어야 함
create or replace function public.comment_parent_ok(p_parent uuid, p_post uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_parent is null or exists (select 1 from post_comments c where c.id = p_parent and c.post_id = p_post);
$$;
revoke all on function public.comment_parent_ok(uuid, uuid) from public, anon;
grant execute on function public.comment_parent_ok(uuid, uuid) to authenticated;

alter policy comments_insert on public.post_comments
  with check (can_see_post(post_id) and created_by = (select auth.uid()) and comment_parent_ok(parent_id, post_id));
