-- 개발자모드로 볼 때는 읽음 표시와 접속 시간을 남기지 않음 (적용됨)
create or replace function private.reads_skip_god() returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $$
begin
  if auth.uid() is not null and new.user_id = auth.uid() and is_god() then return null; end if;
  return new;
end $$;
create or replace trigger chat_reads_skip_god before insert or update on public.chat_reads for each row execute function private.reads_skip_god();
create or replace function public.touch_seen() returns void language sql security definer set search_path to 'public' as $$
  update public.members set last_seen = now() where user_id = auth.uid() and not is_god();
$$;
