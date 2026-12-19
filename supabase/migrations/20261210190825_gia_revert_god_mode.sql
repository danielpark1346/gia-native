-- 개인 비공개 콘텐츠(나만보기 메모·1:1 DM)를 몰래 보는 우회 권한은 넣지 않음. 원래 정책으로 복구.
drop policy if exists logs_select on public.baby_logs;
create policy logs_select on public.baby_logs for select to authenticated
  using (is_member() and (is_my_uid(created_by) or (max_chon >= 0 and max_chon >= my_chon())));
drop policy if exists logs_update on public.baby_logs;
create policy logs_update on public.baby_logs for update to authenticated
  using (is_parent() and (kind <> 'note' or is_my_uid(created_by)))
  with check (is_parent() and (kind <> 'note' or is_my_uid(created_by)));
drop policy if exists logs_delete on public.baby_logs;
create policy logs_delete on public.baby_logs for delete to authenticated
  using (is_parent() and (kind <> 'note' or is_my_uid(created_by)));
drop policy if exists comments_update on public.post_comments;
create policy comments_update on public.post_comments for update to authenticated
  using (is_my_uid(created_by)) with check (is_my_uid(created_by));
drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts for update to authenticated
  using (is_parent() or is_my_uid(created_by)) with check (is_parent() or is_my_uid(created_by));
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete to authenticated
  using (is_parent() or is_my_uid(created_by));
drop function if exists public.is_god();
drop function if exists public.set_god(boolean);
drop table if exists public.dev_state;
