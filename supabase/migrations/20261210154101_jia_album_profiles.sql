alter table public.members add column if not exists avatar_path text;
alter table public.members add column if not exists bio text;

-- 프로필 사진·소개 변경 (같은 전화번호의 모든 기기에 반영)
create or replace function public.set_profile(p_avatar_path text, p_bio text)
returns void language plpgsql security definer set search_path = public as $$
declare v_phone text;
begin
  select phone into v_phone from members where user_id = auth.uid();
  if v_phone is null then raise exception 'not_member'; end if;
  if p_avatar_path is not null and split_part(p_avatar_path, '/', 1) <> auth.uid()::text then raise exception 'bad_path'; end if;
  update members set avatar_path = coalesce(p_avatar_path, avatar_path),
                     bio = case when p_bio is null then bio else left(trim(p_bio), 150) end
   where phone = v_phone;
end $$;
revoke execute on function public.set_profile(text, text) from public, anon;
grant execute on function public.set_profile(text, text) to authenticated;

-- 프로필 사진은 가족 모두 볼 수 있게
create or replace function public.can_see_photo(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_parent()
    or (is_member() and split_part(p_path, '/', 1) = auth.uid()::text)
    or (is_member() and exists (select 1 from members where avatar_path = p_path))
    or exists (select 1 from post_photos ph join posts p on p.id = ph.post_id
               where (ph.path = p_path or ph.poster = p_path)
                 and (p.created_by = auth.uid() or p.max_chon >= coalesce(my_chon(), 1000)));
$$;
