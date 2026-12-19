create or replace function public.can_see_photo(p_path text)
returns boolean language sql stable security definer set search_path to 'public' as $function$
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
                     and (s.vis_side is null or my_side() = 'B' or my_side() = s.vis_side))))
    or exists (select 1 from health_records h
               where h.family_id = my_family()
                 and exists (select 1 from jsonb_array_elements(h.files) f where f->>'path' = p_path)
                 and (is_god() or h.created_by = auth.uid() or is_parent()
                   or (h.max_chon >= coalesce(my_chon(), 1000)
                       and (h.vis_side is null or my_side() = 'B' or my_side() = h.vis_side))));
$function$;
