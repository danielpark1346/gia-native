create or replace function public.users_unread(p_uids uuid[])
returns table(uid uuid, cnt int)
language sql stable security definer set search_path to 'public' as $$
  select me.user_id as uid, coalesce(sum(
    (select count(*) from messages m
      where m.family_id = me.family_id
        and m.created_by <> me.user_id
        and m.id > coalesce((select last_read_id from chat_reads r
                              where r.user_id = me.user_id and r.room = m.room and r.family_id = m.family_id), 0)
        and ( m.room = 'family'
           or (m.room = 'paternal' and me.side = 'P')
           or (m.room = 'maternal' and me.side = 'M')
           or (m.room like '%' || me.phone || '%') )
    )), 0)::int as cnt
  from members me
  where me.user_id = any(p_uids)
  group by me.user_id;
$$;
