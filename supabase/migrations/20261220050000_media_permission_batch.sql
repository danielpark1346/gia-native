-- 사진·영상 서버(R2) 준비: 여러 파일을 한 번에 '볼 수 있는지' 확인 (저장소 읽기 규칙 can_see_photo 그대로)
create or replace function public.can_see_photos(p_paths text[])
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(p), '{}') from unnest(p_paths[1:500]) p where auth.uid() is not null and can_see_photo(p);
$$;
revoke all on function public.can_see_photos(text[]) from public, anon;
grant execute on function public.can_see_photos(text[]) to authenticated;

-- 올리기 허락: 저장소 올리기 규칙과 같음(가족 회원 + 내 폴더)
create or replace function public.can_upload_photo(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and is_member() and split_part(p_path, '/', 1) = auth.uid()::text and p_path !~ '\.\.';
$$;
revoke all on function public.can_upload_photo(text) from public, anon;
grant execute on function public.can_upload_photo(text) to authenticated;

-- 지우기 허락: 저장소 지우기 규칙과 같음(부모 또는 내 폴더) + 아직 어딘가에서 쓰는 파일은 안 지움
create or replace function public.can_delete_photos(p_paths text[])
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(p), '{}') from unnest(p_paths[1:500]) p
  where auth.uid() is not null and (is_parent() or is_my_folder(p)) and not (p = any(paths_in_use(array[p])));
$$;
revoke all on function public.can_delete_photos(text[]) from public, anon;
grant execute on function public.can_delete_photos(text[]) to authenticated;

-- R2 이전용: 저장소 파일 이름을 순서대로 (서버 전용)
create or replace function public.media_list_objects(p_after text default '', p_n int default 50)
returns setof text language sql stable security definer set search_path = public, storage as $$
  select name from storage.objects where bucket_id = 'photos' and name > coalesce(p_after, '') order by name limit least(greatest(p_n, 1), 200);
$$;
revoke all on function public.media_list_objects(text, int) from public, anon, authenticated;
grant execute on function public.media_list_objects(text, int) to service_role;
