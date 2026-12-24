-- 댓글(게시물·스토리)에 이모티콘: 기본이면 번호('01'), 가족이 만든 것이면 파일 경로. 이모티콘만 남기면 글은 '(이모티콘)' → 옛 버전 앱에서도 글로 보임
alter table public.post_comments add column if not exists sticker text;
alter table public.story_comments add column if not exists sticker text;
alter table public.post_comments add constraint post_comments_sticker_ok check (sticker is null or sticker ~ '^[0-9]{1,3}$' or (length(sticker) <= 300 and sticker like '%/stickers/%'));
alter table public.story_comments add constraint story_comments_sticker_ok check (sticker is null or sticker ~ '^[0-9]{1,3}$' or (length(sticker) <= 300 and sticker like '%/stickers/%'));
create index if not exists post_comments_sticker_idx on public.post_comments (sticker) where sticker is not null;
create index if not exists story_comments_sticker_idx on public.story_comments (sticker) where sticker is not null;
-- 볼 수 없는 남의 파일 경로를 댓글에 붙여 열어 보는 일을 막음 (채팅의 msg_media_guard 와 같음)
create or replace function public.cmt_sticker_guard() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null or new.sticker is null or new.sticker !~ '/' then return new; end if;
  if tg_op = 'UPDATE' and new.sticker is not distinct from old.sticker then return new; end if;
  if split_part(new.sticker, '/', 1) = auth.uid()::text or can_see_photo(new.sticker) then return new; end if;
  raise exception 'media_not_allowed' using errcode = '42501';
end $function$;
create or replace trigger cmt_sticker_guard before insert or update on public.post_comments for each row execute function public.cmt_sticker_guard();
create or replace trigger cmt_sticker_guard before insert or update on public.story_comments for each row execute function public.cmt_sticker_guard();
revoke all on function public.cmt_sticker_guard() from public, anon, authenticated;
do $do$ declare s text; t text; begin
  -- 댓글을 볼 수 있는 사람은 거기 붙은 이모티콘도 볼 수 있음
  s := pg_get_functiondef('public.can_see_photo(text)'::regprocedure);
  t := replace(s, '    or exists (select 1 from health_records h', $a$    or exists (select 1 from post_comments c where c.sticker = p_path and c.family_id = my_family() and can_see_post(c.post_id)
               and (is_god() or c.created_by = auth.uid() or is_parent()
                 or (c.max_chon >= coalesce(my_chon(), 1000) and (c.vis_side is null or my_side() = 'B' or my_side() = c.vis_side))))
    or exists (select 1 from story_comments c join stories s on s.id = c.story_id where c.sticker = p_path and s.family_id = my_family()
               and (is_god() or c.created_by = auth.uid() or is_parent()
                 or (c.max_chon >= coalesce(my_chon(), 1000) and (c.vis_side is null or my_side() = 'B' or my_side() = c.vis_side))))
    or exists (select 1 from health_records h$a$);
  if t = s then raise exception 'can_see_photo: 바꿀 곳을 못 찾음'; end if; execute t;
  -- 댓글에 쓰인 이모티콘 파일은 묶음에서 빼도 지우지 않음
  s := pg_get_functiondef('public.paths_in_use(text[])'::regprocedure);
  t := replace(s, '    or exists (select 1 from sticker_packs k where k.paths @> array[p])', $a$    or exists (select 1 from sticker_packs k where k.paths @> array[p])
    or exists (select 1 from post_comments where sticker = p) or exists (select 1 from story_comments where sticker = p)$a$);
  if t = s then raise exception 'paths_in_use: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
