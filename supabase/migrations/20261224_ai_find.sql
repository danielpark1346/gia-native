-- 나모가 우리 앱 자료를 찾아보는 함수. security invoker: 묻는 사람이 원래 볼 수 있는 것만 나옴(공개 범위 규칙 그대로)
create or replace function public.ai_find(p_what text, p_from timestamptz, p_to timestamptz, p_baby uuid default null)
returns jsonb language plpgsql stable security invoker set search_path to 'public', 'pg_temp' as $function$
declare r jsonb; v_fam uuid := my_family();
begin
  if v_fam is null or auth.uid() is null then return null; end if;
  if p_what = 'photo' then
    with a as (select p.id, p.created_by, p.created_at, p.caption,
        (select count(*) from post_photos x where x.post_id = p.id and coalesce(x.kind, 'image') <> 'video') as ph, (select count(*) from post_photos x where x.post_id = p.id and x.kind = 'video') as vd
      from posts p where p.family_id = v_fam and p.created_at >= p_from and p.created_at < p_to),
    l as (select p.id, p.created_by, p.created_at, (select count(*) from post_photos x where x.post_id = p.id) as n from posts p where p.family_id = v_fam and exists (select 1 from post_photos x where x.post_id = p.id) order by p.created_at desc limit 1)
    select jsonb_build_object('posts', (select count(*) from a), 'photos', (select coalesce(sum(ph), 0) from a), 'videos', (select coalesce(sum(vd), 0) from a),
      'by', (select coalesce(jsonb_agg(jsonb_build_object('name', q.nm, 'n', q.n) order by q.n desc), '[]') from (select coalesce(m.nickname, '가족') as nm, sum(ph + vd) as n from a left join members m on m.user_id = a.created_by and m.family_id = v_fam where ph + vd > 0 group by 1 limit 6) q),
      'last', (select jsonb_build_object('id', l.id, 'at', l.created_at, 'n', l.n, 'by', coalesce(m.nickname, '가족')) from l left join members m on m.user_id = l.created_by and m.family_id = v_fam)) into r;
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
revoke all on function public.ai_find(text, timestamptz, timestamptz, uuid) from public, anon;
grant execute on function public.ai_find(text, timestamptz, timestamptz, uuid) to authenticated;

-- 아침 브리핑: 혜택과 청약을 다 합쳐 3개까지
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('private.ai_brief_run'::regproc);
  t := replace(s, '      -- 접종·검진: 이번 주에', '      if v_home is not null and coalesce(v_tip, v_gov) is not null then   -- 다 합쳐 3개: 혜택 2 + 공고 1
        v_home := jsonb_build_array(v_home -> 0);
        v_tip := (select jsonb_agg(x.i order by x.q) from jsonb_array_elements(v_tip) with ordinality x(i, q) where x.q <= 2);
        v_gov := (select jsonb_agg(x.i order by x.q) from jsonb_array_elements(v_gov) with ordinality x(i, q) where x.q <= 2);
      elsif v_home is not null then v_home := (select jsonb_agg(x.i order by x.q) from jsonb_array_elements(v_home) with ordinality x(i, q) where x.q <= 3);
      end if;
      -- 접종·검진: 이번 주에');
  if t = s then raise exception 'brief: 바꿀 곳을 못 찾음'; end if; execute t; end $do$;
