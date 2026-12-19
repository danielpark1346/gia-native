alter table public.posts add column if not exists allow_phones text[] not null default '{}';

drop policy posts_select on public.posts;
create policy posts_select on public.posts for select to authenticated using (
  is_member() and (
    is_god() or created_by = auth.uid()
    or (cardinality(allow_phones) > 0 and my_phone() = any(allow_phones))
    or (cardinality(allow_phones) = 0 and (is_parent() or max_chon >= my_chon()))
  )
);

create or replace function public.can_see_post(p_post uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from posts where id = p_post and (
    is_god() or created_by = auth.uid()
    or (cardinality(allow_phones) > 0 and my_phone() = any(allow_phones))
    or (cardinality(allow_phones) = 0 and (is_parent() or max_chon >= coalesce(my_chon(), 1000)))
  ));
$$;

create or replace function public.can_see_photo(p_path text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select (is_parent() and p_path not like '%/chat/%')
    or (is_member() and split_part(p_path, '/', 1) = auth.uid()::text)
    or (is_member() and exists (select 1 from members where avatar_path = p_path))
    or exists (select 1 from messages m where (m.media_path = p_path or m.media_poster = p_path) and in_room(m.room))
    or exists (select 1 from post_photos ph join posts p on p.id = ph.post_id
               where (ph.path = p_path or ph.poster = p_path)
                 and (is_god() or p.created_by = auth.uid()
                   or (cardinality(p.allow_phones) > 0 and my_phone() = any(p.allow_phones))
                   or (cardinality(p.allow_phones) = 0 and (is_parent() or p.max_chon >= coalesce(my_chon(), 1000)))));
$$;
