-- 게시물 가시성: 같은 가족으로 한정
create or replace function public.can_see_post(p_post uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select exists (select 1 from posts where id = p_post and family_id = my_family() and (
    is_god() or created_by = auth.uid()
    or (cardinality(allow_phones) > 0 and my_phone() = any(allow_phones))
    or (cardinality(allow_phones) = 0 and (
         is_parent()
         or (max_chon >= coalesce(my_chon(), 1000) and (vis_side is null or my_side() = 'B' or my_side() = vis_side))
    ))
  ));
$function$;

-- 사진 접근: 가족 경계 + 타입별 가시성(게시물/스토리/채팅/아바타/본인폴더)
create or replace function public.can_see_photo(p_path text)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select
    (is_member() and split_part(p_path, '/', 1) = auth.uid()::text)
    or (is_member() and exists (select 1 from members where avatar_path = p_path and family_id = my_family()))
    or exists (select 1 from messages m where (m.media_path = p_path or m.media_poster = p_path)
               and m.family_id = my_family() and in_room(m.room))
    or exists (select 1 from post_photos ph join posts p on p.id = ph.post_id
               where (ph.path = p_path or ph.poster = p_path) and p.family_id = my_family()
                 and (is_god() or p.created_by = auth.uid() or is_parent()
                   or (cardinality(p.allow_phones) > 0 and my_phone() = any(p.allow_phones))
                   or (cardinality(p.allow_phones) = 0
                       and p.max_chon >= coalesce(my_chon(), 1000)
                       and (p.vis_side is null or my_side() = 'B' or my_side() = p.vis_side))))
    or exists (select 1 from stories s where (s.media_path = p_path or s.media_poster = p_path)
               and s.family_id = my_family()
               and (is_god() or s.created_by = auth.uid() or is_parent()
                 or (s.max_chon >= coalesce(my_chon(), 1000)
                     and (s.vis_side is null or my_side() = 'B' or my_side() = s.vis_side))));
$function$;

-- 재가입(같은 전화번호, 새 uid) 판정도 같은 가족으로 한정
create or replace function public.is_my_uid(p_uid uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select exists (select 1 from members where user_id = p_uid and phone = my_phone() and family_id = my_family());
$function$;
