alter table public.post_comments add column if not exists parent_id uuid references public.post_comments(id) on delete cascade;
alter table public.post_comments add column if not exists edited_at timestamptz;
create index if not exists post_comments_parent_idx on public.post_comments(parent_id);

-- 수정: 본인(같은 번호의 다른 기기 포함)만 / 삭제: 본인 또는 엄마·아빠
drop policy if exists comments_update on public.post_comments;
drop policy if exists comments_delete on public.post_comments;
create policy comments_update on public.post_comments for update using (is_my_uid(created_by)) with check (is_my_uid(created_by));
create policy comments_delete on public.post_comments for delete using (is_my_uid(created_by) or is_parent());

-- 답글은 같은 게시물의 댓글에만
drop policy if exists comments_insert on public.post_comments;
create policy comments_insert on public.post_comments for insert with check (
  can_see_post(post_id) and created_by = auth.uid()
  and (parent_id is null or exists (select 1 from post_comments c where c.id = parent_id and c.post_id = post_comments.post_id)));
