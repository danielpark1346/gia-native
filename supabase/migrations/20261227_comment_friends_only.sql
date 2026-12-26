-- 댓글 '친구끼리만': min_chon(이 촌수 이상만 봄). 0 = 지금까지와 같음, 99 = 친구끼리만(엄마·아빠·쓴 사람은 늘 봄)
-- 바꾸기 전후로 모든 (사람, 가족) 쌍이 보는 댓글이 똑같은지 확인하고, 다르면 통째로 되돌림
do $mig$
declare r record; a text; b text; n int := 0; bef jsonb := '{}'::jsonb;
begin
  for r in select distinct user_id, family_id from public.members where user_id is not null loop
    perform set_config('request.jwt.claims', json_build_object('sub', r.user_id, 'role', 'authenticated')::text, true);
    perform set_config('request.headers', json_build_object('x-family-id', r.family_id)::text, true);
    execute 'set local role authenticated';
    select md5(coalesce(string_agg(id::text, ',' order by id), '')) into a from public.post_comments;
    execute 'reset role';
    bef := bef || jsonb_build_object(r.user_id::text || '|' || r.family_id::text, a);
  end loop;
  perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', '', true);

  alter table public.post_comments add column min_chon integer not null default 0;
  alter table public.post_comments add constraint post_comments_min_chon_ck check (min_chon in (0, 99));
  alter policy comments_select on public.post_comments using (
    (exists (select 1 from public.posts p where p.id = post_comments.post_id))
    and ((select public.is_god()) or (created_by = (select auth.uid())) or (select public.is_parent())
      or ((max_chon >= (select public.my_chon())) and (min_chon <= (select public.my_chon()))
        and ((vis_side is null) or ((select public.my_side()) = 'B') or ((select public.my_side()) = vis_side)))));

  for r in select distinct user_id, family_id from public.members where user_id is not null loop
    perform set_config('request.jwt.claims', json_build_object('sub', r.user_id, 'role', 'authenticated')::text, true);
    perform set_config('request.headers', json_build_object('x-family-id', r.family_id)::text, true);
    execute 'set local role authenticated';
    select md5(coalesce(string_agg(id::text, ',' order by id), '')) into b from public.post_comments;
    execute 'reset role';
    if b is distinct from (bef ->> (r.user_id::text || '|' || r.family_id::text)) then
      raise exception 'visible comments changed for %', r.user_id;
    end if;
    n := n + 1;
  end loop;
  perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', '', true);
  raise notice 'same for % pairs', n;
end
$mig$;
