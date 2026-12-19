-- 게시물 종류: baby(지아) / daily(가족 일상)
alter table public.posts add column if not exists category text not null default 'baby' check (category in ('baby','daily'));
-- 미디어: 사진/동영상
alter table public.post_photos add column if not exists kind text not null default 'image' check (kind in ('image','video'));
alter table public.post_photos add column if not exists poster text;
alter table public.post_photos add column if not exists duration numeric;
create index if not exists post_photos_poster_idx on public.post_photos(poster);
create index if not exists posts_created_by_idx on public.posts(created_by);

-- 보기 규칙: 부모는 전부, 내가 올린 건 항상, 나머지는 촌수
create or replace function public.can_see_post(p_post uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_parent() or exists (select 1 from posts where id = p_post
    and (created_by = auth.uid() or max_chon >= coalesce(my_chon(), 1000)));
$$;

create or replace function public.can_see_photo(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_parent()
    or (is_member() and split_part(p_path, '/', 1) = auth.uid()::text)
    or exists (select 1 from post_photos ph join posts p on p.id = ph.post_id
               where (ph.path = p_path or ph.poster = p_path)
                 and (p.created_by = auth.uid() or p.max_chon >= coalesce(my_chon(), 1000)));
$$;
revoke execute on function public.can_see_post(uuid) from public, anon;
revoke execute on function public.can_see_photo(text) from public, anon;
grant execute on function public.can_see_post(uuid) to authenticated;
grant execute on function public.can_see_photo(text) to authenticated;

-- 게시물: 가족 누구나 올리기, 수정·삭제는 본인 또는 부모
drop policy if exists posts_select on public.posts;
drop policy if exists posts_insert on public.posts;
drop policy if exists posts_update on public.posts;
drop policy if exists posts_delete on public.posts;
create policy posts_select on public.posts for select
  using (is_member() and (is_parent() or created_by = auth.uid() or max_chon >= my_chon()));
create policy posts_insert on public.posts for insert with check (is_member() and created_by = auth.uid());
create policy posts_update on public.posts for update using (is_parent() or created_by = auth.uid());
create policy posts_delete on public.posts for delete using (is_parent() or created_by = auth.uid());

drop policy if exists photos_insert on public.post_photos;
drop policy if exists photos_delete on public.post_photos;
create policy photos_insert on public.post_photos for insert
  with check (is_parent() or exists (select 1 from posts where id = post_id and created_by = auth.uid()));
create policy photos_delete on public.post_photos for delete
  using (is_parent() or exists (select 1 from posts where id = post_id and created_by = auth.uid()));

-- 저장소: 동영상 허용(최대 50MB), 각자 자기 폴더(uid/...)에 업로드
update storage.buckets set file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm']
where id = 'photos';

drop policy if exists photos_obj_insert on storage.objects;
drop policy if exists photos_obj_delete on storage.objects;
create policy photos_obj_insert on storage.objects for insert
  with check (bucket_id = 'photos' and public.is_member() and split_part(name, '/', 1) = auth.uid()::text);
create policy photos_obj_delete on storage.objects for delete
  using (bucket_id = 'photos' and (public.is_parent() or split_part(name, '/', 1) = auth.uid()::text));
