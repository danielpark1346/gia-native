-- 게시물 날짜를 직접 바꾸면 그 날짜가 우선: 그 게시물 사진들의 '찍은 시각'을 비움 (앨범이 게시물 날짜로 보여줌)
-- 사진 빼기와 같은 권한(엄마·아빠 또는 글쓴이), 내 가족 게시물만
create or replace function public.clear_post_taken(p_post uuid)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from posts p where p.id = p_post and p.family_id = my_family()
                 and (is_parent() or is_god() or is_my_uid(p.created_by))) then raise exception 'forbidden'; end if;
  update post_photos set taken_at = null where post_id = p_post and taken_at is not null;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.clear_post_taken(uuid) from public, anon;
grant execute on function public.clear_post_taken(uuid) to authenticated;
