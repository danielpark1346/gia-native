-- 썸네일 없는 영상 고치기: 폰이 영상 첫 장면을 뜨는 데 성공하면 그걸 올려서 '진짜 썸네일'로 저장 → 다음부터 모두 바로 보임
-- 조건: 그 영상을 볼 수 있는 사람, 썸네일 파일은 내 폴더, 비어 있는 썸네일만 채움(이미 있으면 안 바꿈)
create or replace function public.set_video_poster(p_path text, p_poster text)
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; k int;
begin
  if auth.uid() is null or p_path is null or p_poster is null then return 0; end if;
  if split_part(p_poster, '/', 1) <> auth.uid()::text or p_poster !~ '\.jpg$' then raise exception 'bad_poster'; end if;
  if not can_see_photo(p_path) then raise exception 'forbidden'; end if;
  update post_photos set poster = p_poster where path = p_path and kind = 'video' and poster is null; get diagnostics k = row_count; n := n + k;
  update messages set media_poster = p_poster where media_path = p_path and kind = 'video' and media_poster is null; get diagnostics k = row_count; n := n + k;
  update stories set media_poster = p_poster where media_path = p_path and media_poster is null; get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke all on function public.set_video_poster(text, text) from public, anon;
grant execute on function public.set_video_poster(text, text) to authenticated;
