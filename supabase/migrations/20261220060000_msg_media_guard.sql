-- 메시지에 붙이는 파일은 "내 폴더 파일"이거나 "내가 지금 볼 수 있는 파일"만 허용
-- (전달하기가 원본 파일을 그대로 다시 쓰기 때문에, 남의 비공개 파일 경로를 끼워 넣어 보는 걸 막음)
create or replace function public.msg_media_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare p text;
begin
  if auth.uid() is null then return new; end if;            -- 서버(관리자) 작업은 통과
  foreach p in array array[new.media_path, new.media_poster] loop
    continue when p is null or p = '';
    if tg_op = 'UPDATE' and (p = old.media_path or p = old.media_poster) then continue; end if;
    if split_part(p, '/', 1) = auth.uid()::text then continue; end if;   -- 내가 올린 파일
    if can_see_photo(p) then continue; end if;                          -- 내가 볼 수 있는 파일(전달·게시물 공유·스토리 답장)
    raise exception 'media_not_allowed' using errcode = '42501';
  end loop;
  return new;
end $$;
revoke all on function public.msg_media_guard() from public, anon, authenticated;

create trigger msg_media_guard before insert or update of media_path, media_poster on public.messages
  for each row execute function public.msg_media_guard();
