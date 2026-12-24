-- 나모 앨범(PDF): 그 기간에 찍은 사진을 오래된 것부터, 글(c)과 좋아요 수(l)까지. 보는 사람의 공개 범위 규칙 그대로
do $do$ declare s text; i int; begin
  s := pg_get_functiondef('public.ai_find(text,timestamptz,timestamptz,uuid)'::regprocedure); i := position('  elsif p_what = ''comment''' in s);
  if i = 0 then raise exception '바꿀 곳을 못 찾음'; end if;
  s := left(s, i - 1) || $new$  elsif p_what = 'album' then
    select jsonb_build_object('pics', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', q.path, 'w', q.width, 'h', q.height, 'd', q.d, 'c', nullif(left(q.caption, 200), ''), 'l', nullif(q.likes, 0))) order by q.at, q.sort), '[]')
      from (select z.* from (select x.path, x.width, x.height, x.sort, coalesce(x.taken_at, (p.taken_on + time '12:00') at time zone 'Asia/Seoul') as at, coalesce((x.taken_at at time zone 'Asia/Seoul')::date, p.taken_on) as d, p.caption,
          (select count(*) from post_likes k where k.post_id = p.id) as likes
        from posts p join post_photos x on x.post_id = p.id where p.family_id = v_fam and coalesce(x.kind, 'image') <> 'video') z where z.at >= p_from and z.at < p_to order by z.at desc limit 400) q)) into r;
$new$ || substr(s, i);
  execute s; end $do$;
