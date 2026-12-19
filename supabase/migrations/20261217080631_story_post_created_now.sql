create or replace function public.story_post_bump() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- 24시간 지난 스토리가 피드로 넘어올 때(사진 경로 /story/): 게시 시간을 '넘어온 지금'으로 → 피드 맨 위
  if new.path like '%/story/%' then
    update posts set created_at = now() where id = new.post_id and created_at < now() - interval '10 minutes';
  end if;
  return new;
end $$;
drop trigger if exists story_post_bump on post_photos;
create trigger story_post_bump after insert on post_photos for each row execute function story_post_bump();
update posts set created_at = '2026-12-17 08:00:00+00' where id = '91ee8490-80f9-4827-b771-30cb7a4a516f';
