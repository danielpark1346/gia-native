-- 게시물 수정·삭제: 엄마·아빠 또는 글쓴이 본인(같은 번호의 다른 기기 포함)
drop policy if exists posts_update on public.posts;
drop policy if exists posts_delete on public.posts;
create policy posts_update on public.posts for update using (is_parent() or is_my_uid(created_by)) with check (is_parent() or is_my_uid(created_by));
create policy posts_delete on public.posts for delete using (is_parent() or is_my_uid(created_by));

drop policy if exists photos_insert on public.post_photos;
drop policy if exists photos_delete on public.post_photos;
create policy photos_insert on public.post_photos for insert
  with check (is_parent() or exists (select 1 from posts where id = post_id and is_my_uid(created_by)));
create policy photos_delete on public.post_photos for delete
  using (is_parent() or exists (select 1 from posts where id = post_id and is_my_uid(created_by)));

-- 게시물 사진 파일 삭제도 글쓴이 본인(다른 기기 포함)이면 허용
drop policy if exists photos_obj_delete on storage.objects;
create policy photos_obj_delete on storage.objects for delete using (
  bucket_id = 'photos' and (public.is_parent()
    or split_part(name, '/', 1) = auth.uid()::text
    or public.is_my_uid(nullif(split_part(name, '/', 1), '')::uuid)));
