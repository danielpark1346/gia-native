-- 앨범 달력(날짜로 보기): 그 달의 날짜별 사진 수와 대표 사진을 서버에서.
-- (예전엔 폰에 불러온 게시물만 보고 칠해서, 안 불러온 예전 달은 비어 보였음)
-- 날짜 = 사진마다 찍은 날(taken_at, 한국 시간) → 없으면 게시물 날짜. 앨범 보기와 같은 기준.
-- security invoker(기본): 게시물·사진 권한 규칙(RLS)이 그대로 적용돼 볼 수 있는 것만 셈.
create index if not exists posts_family_taken_on on public.posts (family_id, taken_on);

create or replace function public.album_month(p_from date, p_to date)
returns table (d date, n int, path text, poster text, kind text)
language sql stable set search_path = public as $$
  with f as (select public.my_family() fid),
  ph as (
    select coalesce((x.taken_at at time zone 'Asia/Seoul')::date, p.taken_on) as d,
           x.path, x.poster, x.kind, coalesce(x.taken_at, p.created_at) as t
    from posts p join post_photos x on x.post_id = p.id, f
    where p.family_id = f.fid
      and p.taken_on between p_from - 400 and p_to + 400   -- 찍은 날과 게시물 날짜가 크게 다른 경우까지 (색인으로 범위 좁힘)
  ),
  days as (
    select d, count(*)::int as n,
           (array_agg(path order by t desc))[1] as path,
           (array_agg(poster order by t desc))[1] as poster,
           (array_agg(kind order by t desc))[1] as kind
    from ph where d between p_from and p_to group by d
  ),
  txt as (   -- 사진 없는 글 게시물만 있는 날
    select distinct p.taken_on as d from posts p, f
    where p.family_id = f.fid and p.taken_on between p_from and p_to
      and not exists (select 1 from post_photos x where x.post_id = p.id)
  )
  select d, n, path, poster, kind from days
  union all
  select t.d, 0, null, null, null from txt t where not exists (select 1 from days where days.d = t.d)
  order by 1;
$$;
revoke all on function public.album_month(date, date) from public, anon;
grant execute on function public.album_month(date, date) to authenticated;
