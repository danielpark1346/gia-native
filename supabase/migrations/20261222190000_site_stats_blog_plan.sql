-- 홈페이지·블로그 방문 수 세기 + 블로그 예약 목록 + 운영 대시보드용 조회 함수
-- 개인 정보는 저장하지 않음: 날짜·화면 이름·횟수만 남김

create table if not exists public.site_stats (
  day date not null,
  page text not null,            -- 'home' | 'blog' | 'blog/<slug>' | 'site'(사이트 전체 방문자)
  views integer not null default 0,
  visitors integer not null default 0,
  primary key (day, page)
);
alter table public.site_stats enable row level security;
revoke all on public.site_stats from anon, authenticated;

create table if not exists public.blog_plan (
  id bigint generated always as identity primary key,
  planned_for date not null,
  topic text not null,
  keywords text not null default '',
  status text not null default 'planned' check (status in ('planned', 'done', 'skipped')),
  slug text,
  note text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
alter table public.blog_plan enable row level security;
revoke all on public.blog_plan from anon, authenticated;

-- 화면이 열릴 때 한 번 부름. 정해진 화면 이름만 받음
create or replace function public.site_hit(p_page text, p_new boolean default false, p_first boolean default false)
returns void language plpgsql security definer set search_path to 'public' as $$
declare d date := (now() at time zone 'Asia/Seoul')::date; pg text := lower(coalesce(p_page, ''));
begin
  if pg not in ('home', 'blog') then
    if pg !~ '^blog/[a-z0-9-]{3,81}$' then return; end if;
    if not exists (select 1 from blog_posts where slug = substr(pg, 6) and not hidden and published_at <= now()) then return; end if;
  end if;
  insert into site_stats (day, page, views, visitors) values (d, pg, 1, case when p_new then 1 else 0 end)
    on conflict (day, page) do update set views = site_stats.views + 1, visitors = site_stats.visitors + excluded.visitors;
  if p_first then
    insert into site_stats (day, page, views, visitors) values (d, 'site', 0, 1)
      on conflict (day, page) do update set visitors = site_stats.visitors + 1;
  end if;
end $$;
revoke all on function public.site_hit(text, boolean, boolean) from public;
grant execute on function public.site_hit(text, boolean, boolean) to anon, authenticated;

-- 운영 대시보드 '마케팅 · 블로그' 칸
create or replace function public.admin_blog(p_days integer default 30)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare r json; d date := (now() at time zone 'Asia/Seoul')::date; n integer := greatest(least(coalesce(p_days, 30), 365), 1);
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  select json_build_object(
    'today', d,
    'since', (select min(day) from site_stats),
    'plan', (select coalesce(json_agg(json_build_object('id', p.id, 'planned_for', p.planned_for, 'topic', p.topic, 'keywords', p.keywords,
        'status', p.status, 'slug', p.slug, 'note', p.note, 'done_at', p.done_at) order by p.planned_for, p.id), '[]'::json)
      from (select * from blog_plan where status = 'planned' or planned_for >= d - 30 order by planned_for limit 80) p),
    'posts', (select coalesce(json_agg(json_build_object('slug', b.slug, 'title', b.title, 'emoji', b.emoji, 'tags', b.tags, 'hidden', b.hidden,
        'published_at', b.published_at, 'auto', exists (select 1 from blog_plan p where p.slug = b.slug),
        'views', coalesce(v.total, 0), 'views7', coalesce(v.d7, 0), 'views_today', coalesce(v.today, 0), 'visitors', coalesce(v.vis, 0))
        order by b.published_at desc), '[]'::json)
      from blog_posts b left join lateral (
        select sum(s.views) total, sum(s.views) filter (where s.day > d - 7) d7, sum(s.views) filter (where s.day = d) today, sum(s.visitors) vis
        from site_stats s where s.page = 'blog/' || b.slug) v on true),
    'daily', (select coalesce(json_agg(json_build_object('day', g.day,
        'home_views', (select coalesce(sum(views), 0) from site_stats s where s.day = g.day and s.page = 'home'),
        'home_visitors', (select coalesce(sum(visitors), 0) from site_stats s where s.day = g.day and s.page = 'home'),
        'site_visitors', (select coalesce(sum(visitors), 0) from site_stats s where s.day = g.day and s.page = 'site'),
        'blog_views', (select coalesce(sum(views), 0) from site_stats s where s.day = g.day and s.page like 'blog%')) order by g.day), '[]'::json)
      from (select generate_series(d - (n - 1), d, interval '1 day')::date as day) g),
    'totals', (select json_build_object(
        'home_visitors_today', coalesce(sum(visitors) filter (where page = 'home' and day = d), 0),
        'home_visitors_7', coalesce(sum(visitors) filter (where page = 'home' and day > d - 7), 0),
        'home_visitors_30', coalesce(sum(visitors) filter (where page = 'home' and day > d - 30), 0),
        'home_visitors_all', coalesce(sum(visitors) filter (where page = 'home'), 0),
        'home_views_today', coalesce(sum(views) filter (where page = 'home' and day = d), 0),
        'home_views_all', coalesce(sum(views) filter (where page = 'home'), 0),
        'site_visitors_today', coalesce(sum(visitors) filter (where page = 'site' and day = d), 0),
        'site_visitors_30', coalesce(sum(visitors) filter (where page = 'site' and day > d - 30), 0),
        'blog_views_today', coalesce(sum(views) filter (where page like 'blog%' and day = d), 0),
        'blog_views_7', coalesce(sum(views) filter (where page like 'blog%' and day > d - 7), 0),
        'blog_views_all', coalesce(sum(views) filter (where page like 'blog%'), 0),
        'blog_list_views_all', coalesce(sum(views) filter (where page = 'blog'), 0)) from site_stats)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_blog(integer) from public, anon;
grant execute on function public.admin_blog(integer) to authenticated;
