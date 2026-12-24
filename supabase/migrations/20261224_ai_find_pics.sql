-- 나모가 사진을 대화방에 바로 보여주도록: 사진 주소 목록(pics)을 함께 돌려줌. taken: '그날 찍은' 사진. 보는 사람의 공개 범위 규칙 그대로(security invoker)
create or replace function public.ai_find(p_what text, p_from timestamptz, p_to timestamptz, p_baby uuid default null)
returns jsonb language plpgsql stable security invoker set search_path to 'public', 'pg_temp' as $function$
declare r jsonb; v_fam uuid := my_family();
begin
  if v_fam is null or auth.uid() is null then return null; end if;
  if p_what in ('photo', 'taken') then
    with a as materialized (select x.path, coalesce(x.kind, 'image') = 'video' as vid, x.poster, x.width, x.height, x.taken_at, x.sort, p.id as post, p.created_by, p.created_at, p.taken_on
        from posts p join post_photos x on x.post_id = p.id where p.family_id = v_fam
          and case when p_what = 'photo' then p.created_at >= p_from and p.created_at < p_to
            else coalesce(x.taken_at, (p.taken_on + time '12:00') at time zone 'Asia/Seoul') >= p_from and coalesce(x.taken_at, (p.taken_on + time '12:00') at time zone 'Asia/Seoul') < p_to end)
    select jsonb_build_object('posts', (select count(distinct post) from a), 'photos', (select count(*) from a where not vid), 'videos', (select count(*) from a where vid),
      'by', (select coalesce(jsonb_agg(jsonb_build_object('name', q.nm, 'n', q.n) order by q.n desc), '[]') from (select coalesce(m.nickname, '가족') as nm, count(*) as n from a left join members m on m.user_id = a.created_by and m.family_id = v_fam group by 1 limit 6) q),
      'pics', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', q.path, 'v', nullif(q.vid, false), 'o', q.poster, 'w', q.width, 'h', q.height, 't', q.taken_at, 'd', q.taken_on, 'at', q.created_at, 'by', q.nm)) order by q.k desc, q.sort), '[]')
        from (select a.*, coalesce(m.nickname, '가족') as nm, case when p_what = 'photo' then a.created_at else coalesce(a.taken_at, a.created_at) end as k from a left join members m on m.user_id = a.created_by and m.family_id = v_fam order by k desc, a.sort limit 24) q),
      'last', (select jsonb_build_object('id', l.id, 'at', l.created_at, 'by', coalesce(m.nickname, '가족'), 'n', (select count(*) from post_photos x where x.post_id = l.id)) from (select p.id, p.created_by, p.created_at from posts p where p.family_id = v_fam and exists (select 1 from post_photos x where x.post_id = p.id) order by p.created_at desc limit 1) l left join members m on m.user_id = l.created_by and m.family_id = v_fam)) into r;
  elsif p_what = 'comment' then
    with a as (select c.* from post_comments c where c.family_id = v_fam and c.created_at >= p_from and c.created_at < p_to)
    select jsonb_build_object('n', (select count(*) from a),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('by', q.nm, 'body', q.b, 'at', q.created_at) order by q.created_at desc), '[]') from (select coalesce(m.nickname, '가족') as nm, left(a.body, 60) as b, a.created_at from a left join members m on m.user_id = a.created_by and m.family_id = v_fam order by a.created_at desc limit 3) q),
      'last', (select max(c.created_at) from post_comments c where c.family_id = v_fam)) into r;
  elsif p_what = 'like' then
    select jsonb_build_object('n', count(*), 'by', (select coalesce(jsonb_agg(jsonb_build_object('name', q.nm, 'n', q.n) order by q.n desc), '[]') from (select coalesce(m.nickname, '가족') as nm, count(*) as n from post_likes l left join members m on m.user_id = l.user_id and m.family_id = v_fam where l.family_id = v_fam and l.created_at >= p_from and l.created_at < p_to group by 1 order by 2 desc limit 6) q))
      into r from post_likes l where l.family_id = v_fam and l.created_at >= p_from and l.created_at < p_to;
  elsif p_what = 'event' then
    select jsonb_build_object('items', coalesce(jsonb_agg(jsonb_build_object('t', q.title, 'at', q.starts_at, 'all', q.all_day, 'done', q.done) order by q.starts_at), '[]'),
      'n', (select count(*) from baby_events e where e.family_id = v_fam and e.starts_at >= p_from and e.starts_at < p_to)) into r
      from (select title, starts_at, all_day, done from baby_events e where e.family_id = v_fam and e.starts_at >= p_from and e.starts_at < p_to order by starts_at limit 6) q;
  elsif p_what = 'growth' then
    select jsonb_build_object('w', (select jsonb_agg(jsonb_build_object('v', q.weight_kg, 'on', q.measured_on) order by q.measured_on desc) from (select weight_kg, measured_on from baby_growth g where g.family_id = v_fam and (p_baby is null or g.baby_id = p_baby) and weight_kg is not null order by measured_on desc, created_at desc limit 2) q),
      'h', (select jsonb_agg(jsonb_build_object('v', q.height_cm, 'on', q.measured_on) order by q.measured_on desc) from (select height_cm, measured_on from baby_growth g where g.family_id = v_fam and (p_baby is null or g.baby_id = p_baby) and height_cm is not null order by measured_on desc, created_at desc limit 2) q)) into r;
  elsif p_what = 'visit' then
    select jsonb_build_object('items', coalesce(jsonb_agg(jsonb_build_object('name', q.nm, 'at', q.last_seen) order by q.last_seen desc), '[]')) into r
      from (select coalesce(nickname, '가족') as nm, last_seen from members where family_id = v_fam and user_id is not null and user_id <> auth.uid() and last_seen is not null order by last_seen desc limit 12) q;
  elsif p_what = 'health' then
    select jsonb_build_object('items', coalesce(jsonb_agg(jsonb_build_object('t', q.title, 'on', q.record_date) order by q.record_date desc), '[]')) into r
      from (select title, record_date from health_records h where h.family_id = v_fam and (p_baby is null or h.baby_id = p_baby or h.baby_id is null) order by record_date desc nulls last limit 5) q;
  end if;
  return r;
end $function$;
