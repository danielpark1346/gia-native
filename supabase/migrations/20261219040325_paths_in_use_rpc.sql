-- 파일 지우기 전 확인: 공개범위와 상관없이(내가 못 보는 글·다른 가족 포함) 아직 쓰이는 파일 경로를 돌려줌
-- (예전: 화면 권한으로 확인해서, 내가 못 보는 글이 쓰는 파일을 지워버릴 수 있었음)
create or replace function public.paths_in_use(p_paths text[])
returns text[] language sql stable security definer set search_path to 'public' as $f$
  select coalesce(array_agg(distinct p), '{}') from unnest(p_paths[1:500]) p
  where auth.uid() is not null and (
    exists (select 1 from post_photos where path = p or poster = p)
    or exists (select 1 from messages where media_path = p or media_poster = p)
    or exists (select 1 from stories where media_path = p or media_poster = p)
    or exists (select 1 from members where avatar_path = p)
    or exists (select 1 from health_records h where h.files @> jsonb_build_array(jsonb_build_object('path', p))));
$f$;
revoke all on function public.paths_in_use(text[]) from public, anon;
grant execute on function public.paths_in_use(text[]) to authenticated;
create index if not exists idx_post_photos_path on public.post_photos (path);
create index if not exists idx_post_photos_poster on public.post_photos (poster) where poster is not null;
create index if not exists idx_messages_media_poster on public.messages (media_poster) where media_poster is not null;
create index if not exists idx_stories_media on public.stories (media_path);
create index if not exists idx_stories_poster on public.stories (media_poster) where media_poster is not null;
