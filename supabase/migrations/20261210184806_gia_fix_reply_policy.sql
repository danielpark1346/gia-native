drop policy if exists comments_insert on public.post_comments;
create policy comments_insert on public.post_comments for insert to authenticated
with check (
  can_see_post(post_id) and created_by = auth.uid()
  and (parent_id is null or exists (select 1 from public.post_comments c where c.id = post_comments.parent_id and c.post_id = post_comments.post_id))
);
