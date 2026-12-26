-- 친구끼리 보이기: 같은 쪽 친구의 이름·사진만(전화번호는 주지 않음). 친구가 아닌 사람이 부르면 빈 목록
create or replace function public.friend_peers() returns table(user_id uuid, nickname text, avatar_path text, side text)
language sql stable security definer set search_path to 'public' as $$
  select m.user_id, m.nickname, m.avatar_path, m.side from members m
  where (select is_friend()) and m.family_id = my_family() and m.role <> 'parent' and m.chon >= 99 and m.user_id <> auth.uid()
    and ((select my_side()) = 'B' or m.side = 'B' or m.side = (select my_side()));
$$;
revoke all on function public.friend_peers() from public, anon;
grant execute on function public.friend_peers() to authenticated;
