create or replace function public.admin_overview(p_key text)
returns json
language plpgsql
security definer
set search_path to 'public','storage'
as $$
declare v_secret text := '<ADMIN_KEY>';
begin
  if p_key is distinct from v_secret then
    return json_build_object('ok', false, 'reason', 'unauthorized');
  end if;
  return json_build_object(
    'ok', true,
    'generated_at', now(),
    'totals', (select json_build_object(
       'families', (select count(*) from families),
       'members',  (select count(distinct phone) from members where phone is not null),
       'babies',   (select count(*) from babies),
       'posts',    (select count(*) from posts),
       'photos',   (select count(*) from post_photos where kind='image'),
       'videos',   (select count(*) from post_photos where kind='video'),
       'messages', (select count(*) from messages),
       'comments', (select count(*) from post_comments),
       'stories',  (select count(*) from stories),
       'storage_bytes', (select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects where bucket_id='photos'),
       'active_7d',(select count(distinct phone) from members where last_seen > now() - interval '7 days')
    )),
    'roles', (select coalesce(json_object_agg(role, c),'{}'::json) from
       (select coalesce(role,'미지정') role, count(distinct phone) c from members where phone is not null group by role) r),
    'daily', (select coalesce(json_agg(x order by x.d),'[]'::json) from (
       select to_char(dd,'MM-DD') d,
         (select count(*) from families f where date_trunc('day',f.created_at)=dd) families,
         (select count(*) from posts p where date_trunc('day',p.created_at)=dd) posts,
         (select count(*) from messages m where date_trunc('day',m.created_at)=dd) messages
       from generate_series(date_trunc('day',now()) - interval '29 days', date_trunc('day',now()), interval '1 day') dd
    ) x),
    'tenants', (select coalesce(json_agg(t order by t.storage_bytes desc nulls last),'[]'::json) from (
       select f.id,
         coalesce(nullif(f.baby_name,''), f.baby_first, f.name, '이름없음') name,
         f.baby_gender, f.created_at,
         (select count(distinct m.phone) from members m where m.family_id=f.id and m.phone is not null) members,
         (select count(*) from posts p where p.family_id=f.id) posts,
         (select count(*) from post_photos ph where ph.family_id=f.id and ph.kind='image') photos,
         (select count(*) from post_photos ph where ph.family_id=f.id and ph.kind='video') videos,
         (select count(*) from post_comments c where c.family_id=f.id) comments,
         (select count(*) from messages mg where mg.family_id=f.id) messages,
         (select count(*) from stories s where s.family_id=f.id) stories,
         (select max(m.last_seen) from members m where m.family_id=f.id) last_activity,
         coalesce((select sum((o.metadata->>'size')::bigint) from storage.objects o
            where o.bucket_id='photos' and o.name in (
              select path from post_photos where family_id=f.id and path is not null
              union select poster from post_photos where family_id=f.id and poster is not null
              union select media_path from messages where family_id=f.id and media_path is not null
              union select media_poster from messages where family_id=f.id and media_poster is not null
              union select media_path from stories where family_id=f.id and media_path is not null
            )),0) storage_bytes,
         (select json_agg(json_build_object('name', coalesce(nullif(x.real_name,''), x.nickname, '이름'),
                 'role', x.role, 'chon', x.chon, 'side', x.side, 'last_seen', x.last_seen, 'visits', x.visit_count)
                 order by (x.role='parent') desc, x.chon)
            from (select distinct on (m.phone) m.phone, m.real_name, m.nickname, m.role, m.chon, m.side, m.last_seen, m.visit_count
                  from members m where m.family_id=f.id and m.phone is not null order by m.phone, m.joined_at) x) people
       from families f
    ) t)
  );
end $$;
grant execute on function public.admin_overview(text) to anon, authenticated;
